const OpenAI = require('openai');
const { getDb, collections } = require('../firebase');
const { v4: uuidv4 } = require('uuid');
const { FieldValue } = require('firebase-admin/firestore');

class RecallService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  }

  async getOverduePatients(clinicId, daysThreshold = 90) {
    const db = getDb();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysThreshold);
    const cutoffStr = cutoffDate.toISOString().split('T')[0];

    const snapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('lastVisit', '<=', cutoffStr)
      .orderBy('lastVisit', 'asc')
      .limit(50)
      .get();

    const patients = [];
    snapshot.forEach(doc => {
      const p = doc.data();
      const lastVisitDate = new Date(p.lastVisit);
      const daysSince = Math.floor((Date.now() - lastVisitDate.getTime()) / (1000 * 60 * 60 * 24));
      patients.push({
        id: p.id,
        name: p.name,
        phone: p.phone,
        lastVisit: p.lastVisit,
        daysSinceVisit: daysSince,
        totalRevenue: p.totalRevenue || 0
      });
    });

    return patients;
  }

  async generateRecallMessage(patient, clinicName) {
    const response = await this.openai.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'system',
          content: `You are a friendly clinic assistant for ${clinicName}. Generate a brief, warm recall message for a patient who hasn't visited in a while. Keep it under 160 characters (SMS-friendly). Use Indian English. Be professional but caring. Do NOT include any medical advice. Include the clinic name.`
        },
        {
          role: 'user',
          content: `Patient ${patient.name} last visited ${patient.daysSinceVisit} days ago. Generate a recall message.`
        }
      ],
      max_tokens: 100,
      temperature: 0.7
    });

    return response.choices[0].message.content.trim();
  }

  async getRecallOpportunities(clinicId) {
    const overduePatients = await this.getOverduePatients(clinicId);

    // Also check for patients with incomplete treatments
    const db = getDb();
    const treatmentSnap = await db.collection(collections.treatmentPlans)
      .where('clinicId', '==', clinicId)
      .where('status', 'in', ['accepted', 'in-progress'])
      .get();

    const incompleteTreatmentPatients = new Map();
    treatmentSnap.forEach(doc => {
      const plan = doc.data();
      if (!incompleteTreatmentPatients.has(plan.patientId)) {
        incompleteTreatmentPatients.set(plan.patientId, {
          patientId: plan.patientId,
          patientName: plan.patientName,
          treatmentName: plan.name || plan.treatments?.[0]?.name || 'Treatment',
          status: plan.status
        });
      }
    });

    return {
      overduePatients: overduePatients.slice(0, 20),
      incompleteTreatments: Array.from(incompleteTreatmentPatients.values()).slice(0, 10),
      totalOverdue: overduePatients.length,
      totalIncomplete: incompleteTreatmentPatients.size
    };
  }

  async queueRecallMessages(clinicId, clinicName) {
    const db = getDb();
    const overduePatients = await this.getOverduePatients(clinicId, 90);
    const queued = [];

    for (const patient of overduePatients.slice(0, 10)) {
      // Check if already queued recently
      const existingSnap = await db.collection('recallQueue')
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', patient.id)
        .where('status', '==', 'pending')
        .limit(1)
        .get();

      if (!existingSnap.empty) continue;

      try {
        const message = await this.generateRecallMessage(patient, clinicName);
        const recallId = uuidv4();
        await db.collection('recallQueue').doc(recallId).set({
          id: recallId,
          clinicId,
          patientId: patient.id,
          patientName: patient.name,
          phone: patient.phone,
          message,
          daysSinceVisit: patient.daysSinceVisit,
          status: 'pending',
          type: 'recall',
          createdAt: FieldValue.serverTimestamp()
        });
        queued.push({ patientId: patient.id, name: patient.name });
      } catch (err) {
        console.error(`Failed to generate recall for ${patient.name}:`, err.message);
      }
    }

    return queued;
  }
}

module.exports = new RecallService();
