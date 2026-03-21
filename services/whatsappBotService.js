const OpenAI = require('openai');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { v4: uuidv4 } = require('uuid');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

class WhatsAppBotService {
  /**
   * Process an incoming WhatsApp message for a clinic
   */
  async processIncomingMessage({ clinicId, from, body }) {
    const db = getDb();

    // 1. Fetch clinic info
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    if (!clinicDoc.exists) throw new Error('Clinic not found');
    const clinic = clinicDoc.data();

    // 2. Identify patient by phone
    let patient = null;
    const patientSnapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('phone', '==', from)
      .limit(1)
      .get();

    if (!patientSnapshot.empty) {
      patient = patientSnapshot.docs[0].data();
    }

    // 3. Get available slots for today and tomorrow
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

    const [todayAppts, tomorrowAppts] = await Promise.all([
      this._getBookedSlots(db, clinicId, today),
      this._getBookedSlots(db, clinicId, tomorrow),
    ]);

    // 4. Build context for AI
    const clinicHours = clinic.businessHours || {};
    const doctorsSnapshot = await db.collection(collections.doctors)
      .where('clinicId', '==', clinicId)
      .where('isActive', '!=', false)
      .limit(10)
      .get();

    const doctors = [];
    doctorsSnapshot.forEach(doc => {
      const d = doc.data();
      doctors.push({ id: d.id, name: d.name, specialization: d.specialization });
    });

    const systemPrompt = `You are a helpful, warm AI receptionist for ${clinic.name || 'a medical clinic'}.
${clinic.address ? `Clinic Address: ${clinic.address}` : ''}
${clinic.phone ? `Clinic Phone: ${clinic.phone}` : ''}

Business Hours: ${JSON.stringify(clinicHours)}
Doctors: ${doctors.map(d => `Dr. ${d.name} (${d.specialization || 'General'})`).join(', ') || 'Available on request'}

${patient ? `Patient: ${patient.name} (known patient, ID: ${patient.id})` : `Unknown caller: ${from}`}

Today (${today}) booked slots: ${todayAppts.join(', ') || 'None'}
Tomorrow (${tomorrow}) booked slots: ${tomorrowAppts.join(', ') || 'None'}

Standard appointment slots: 09:00, 09:30, 10:00, 10:30, 11:00, 11:30, 12:00, 14:00, 14:30, 15:00, 15:30, 16:00, 16:30, 17:00, 17:30

You must respond in JSON format:
{
  "reply": "Your friendly message to the patient",
  "intent": "book_appointment|reschedule|cancel|query|info|handoff",
  "action": null or {
    "type": "book_appointment",
    "date": "YYYY-MM-DD",
    "time": "HH:MM",
    "doctorId": "id or null",
    "patientName": "name if new patient",
    "reason": "visit reason"
  }
}

Guidelines:
- Be warm, professional, and helpful in Indian English
- If patient wants to book, suggest available slots (not in booked list)
- If intent is unclear, ask a clarifying question
- For emergencies, set intent to "handoff" and advise calling the clinic
- For complex queries (billing, reports), set intent to "handoff"
- Keep replies concise (WhatsApp-friendly, under 300 chars)
- Use ₹ for currency
- If the patient hasn't provided enough info to book (date, time), ask for it`;

    // 5. Call OpenAI
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: body },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.5,
      max_tokens: 500,
    });

    let result;
    try {
      result = JSON.parse(response.choices[0].message.content);
    } catch {
      result = { reply: 'Sorry, I could not process your request. Please call us directly.', intent: 'handoff', action: null };
    }

    // 6. Execute action if booking
    if (result.action?.type === 'book_appointment' && result.action.date && result.action.time) {
      try {
        const appointmentId = uuidv4();
        const appointment = {
          id: appointmentId,
          clinicId,
          patientId: patient?.id || null,
          patientName: patient?.name || result.action.patientName || 'WhatsApp Patient',
          patientPhone: from,
          doctorId: result.action.doctorId || null,
          doctorName: null,
          date: result.action.date,
          time: result.action.time,
          duration: 30,
          type: 'consultation',
          status: 'booked',
          notes: result.action.reason || 'Booked via WhatsApp',
          source: 'whatsapp_bot',
          reminderSent: false,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          createdBy: 'whatsapp_bot',
        };

        await db.collection(collections.appointments).doc(appointmentId).set(appointment);
        result.appointmentId = appointmentId;
      } catch (err) {
        console.error('Bot auto-book failed:', err);
        result.reply += '\n\nNote: I tried to book but encountered an issue. Please call us to confirm.';
      }
    }

    // 7. Log the conversation
    await db.collection('whatsappBotLogs').add({
      clinicId,
      from,
      patientId: patient?.id || null,
      incomingMessage: body,
      response: result,
      intent: result.intent,
      timestamp: FieldValue.serverTimestamp(),
    }).catch(() => {});

    return result;
  }

  async _getBookedSlots(db, clinicId, date) {
    const snapshot = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', date)
      .where('status', 'in', ['booked', 'confirmed'])
      .get();

    const slots = [];
    snapshot.forEach(doc => slots.push(doc.data().time));
    return slots.sort();
  }
}

module.exports = new WhatsAppBotService();
