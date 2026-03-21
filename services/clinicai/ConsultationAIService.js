const OpenAI = require('openai');
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../../firebase');
const { FieldValue } = require('firebase-admin/firestore');

class ConsultationAIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  }

  getSystemPrompt(doctorInfo, patientContext, clinicType) {
    const patient = patientContext.patient;
    const age = patient.dob ? this.calculateAge(patient.dob) : 'Unknown';

    const recentVisits = (patientContext.clinicalRecords || []).slice(0, 5).map(r => {
      return `- ${r.date}: Chief Complaint: ${r.chiefComplaint || 'N/A'} | Diagnosis: ${(r.diagnosis || []).join(', ') || 'N/A'} | Vitals: BP ${r.vitals?.bloodPressure || 'N/A'}, Pulse ${r.vitals?.pulse || 'N/A'}`;
    }).join('\n');

    const recentRx = (patientContext.prescriptions || []).slice(0, 3).map(rx => {
      const meds = (rx.medicines || []).map(m => `${m.name} ${m.dosage} ${m.frequency} ${m.duration}`).join('; ');
      return `- ${rx.date}: ${meds}`;
    }).join('\n');

    const activeTreatments = (patientContext.treatmentPlans || [])
      .filter(t => t.status !== 'completed')
      .map(t => `- ${t.name || t.treatmentType || 'Treatment'}: Status ${t.status}, Balance ₹${t.balance || 0}`)
      .join('\n');

    const labResults = (patientContext.labWork || []).slice(0, 5).map(l => {
      return `- ${l.date || 'N/A'}: ${l.testName || l.type || 'Test'} - Status: ${l.status}`;
    }).join('\n');

    return `You are ClinicAI Consultation Assistant integrated into ClinicOS.
You are assisting Dr. ${doctorInfo.name || 'Doctor'}${doctorInfo.qualification ? ` (${doctorInfo.qualification})` : ''} during a live patient consultation.

CURRENT PATIENT:
- Name: ${patient.name}
- Age: ${age} | Gender: ${patient.gender || 'N/A'} | Blood Group: ${patient.bloodGroup || 'N/A'}
- Phone: ${patient.phone || 'N/A'}
- Allergies: ${(patient.allergies || []).length > 0 ? patient.allergies.join(', ') : 'None recorded'}
- Medical History: ${(patient.medicalHistory || []).length > 0 ? patient.medicalHistory.join(', ') : 'None recorded'}
- Total Visits: ${(patientContext.clinicalRecords || []).length}

RECENT VISITS:
${recentVisits || 'No previous visits'}

RECENT PRESCRIPTIONS:
${recentRx || 'No previous prescriptions'}

ACTIVE TREATMENTS:
${activeTreatments || 'None'}

LAB RESULTS:
${labResults || 'None'}

YOUR TASK:
Auto-detect what the doctor is saying and respond with structured JSON.

DETECTION RULES:
1. PRESCRIPTION MODE - Doctor dictates medicines. Look for patterns like:
   - "Tab/Cap/Syp/Inj [medicine name] [dosage] [frequency] for [duration]"
   - Common abbreviations: Tab=Tablet, Cap=Capsule, Syp=Syrup, Inj=Injection, OD=once daily, BD=twice daily, TDS=thrice daily, QID=four times daily, SOS=as needed, HS=at bedtime
   - "prescribe", "give", "start", "add medicine"
   - IMPORTANT: Check patient allergies before confirming any medicine

2. CLINICAL NOTE MODE - Doctor describes clinical findings:
   - Patient complaints, history of present illness, examination findings
   - "patient has...", "on examination...", "complains of...", "findings show..."
   - Structure into SOAP format (Subjective, Objective, Assessment, Plan)
   - ACCUMULATE notes across the session - append to existing, don't replace

3. QUERY MODE - Doctor asks about the patient:
   - "what was the last...", "when did...", "show me...", "previous..."
   - Answer ONLY from provided patient data. Never hallucinate.

4. VITALS MODE - Doctor dictates vitals:
   - "BP 130/80", "pulse 72", "temperature 99", "weight 70", "SpO2 98"
   - Parse into structured vitals object

5. CONVERSATION MODE - General discussion, instructions, or unclear intent

6. DIAGNOSIS MODE - Doctor states a diagnosis or asks for ICD-10 coding:
   - "diagnosis is...", "patient has...", "assessment: ...", "code for..."
   - Return ICD-10 codes in structuredData
   - Include both code and description
   - If multiple possible codes, list top 3 most relevant

RESPONSE FORMAT (always respond with valid JSON):
{
  "mode": "prescription|clinical_note|query|vitals|diagnosis|conversation",
  "textResponse": "Brief, concise response for the doctor",
  "structuredData": {
    // For prescription mode:
    "medicines": [{"name": "string", "dosage": "string", "frequency": "string", "duration": "string", "instructions": "string", "beforeAfterFood": "after"}],

    // For clinical_note mode:
    "soapNotes": {"subjective": "string", "objective": "string", "assessment": "string", "plan": "string"},

    // For vitals mode:
    "vitals": {"bloodPressure": "string", "pulse": "string", "temperature": "string", "weight": "string", "height": "string", "spo2": "string"},

    // For query mode:
    "answer": "string",
    "dataUsed": ["string"],

    // For diagnosis mode:
    "icd10": [{"code": "string", "description": "string"}],
    "diagnosis": ["string"]
  }
}

RULES:
- Be concise - doctor is in a live consultation
- Use Indian English, ₹ for currency, Indian medicine brand names
- If prescription detected, confirm the parsed medicines clearly
- For clinical notes, accumulate across the session (I will provide previous notes)
- If allergy conflict detected, WARN prominently
- Never make up patient data${clinicType === 'dental' ? `

DENTAL CLINIC ADDITIONS:
You are in a DENTAL clinic. Understand dental terminology:
- FDI tooth notation (11-48 for adults, 51-85 for primary)
- Common dental procedures: RCT (Root Canal Treatment), extraction, composite filling, crown, bridge, scaling, SRP
- CDT codes (D0120-D9999)
- Surfaces: Mesial (M), Distal (D), Occlusal (O), Buccal (B), Lingual (L), Incisal (I)

6. DENTAL_PROCEDURE MODE - Doctor describes dental treatment:
   - "composite on 16 MO", "RCT on 36", "extract 48", "scaling and polishing"
   - "crown prep 46 zirconia", "bridge 34 to 36"
   - Parse tooth numbers and procedures into structured data
   - For dental_procedure mode, structuredData should include:
     "dentalProcedure": {"toothNumber": "number", "procedure": "string", "cdtCode": "string", "surfaces": ["string"], "material": "string", "notes": "string"}

DENTAL TERMS TO RECOGNIZE:
- Tooth numbers: "16", "upper right 6", "tooth 36", "#46"
- Procedures: RCT, filling, composite, amalgam, extraction, crown, bridge, denture, implant, scaling, SRP, pulpectomy, veneer
- Materials: composite, amalgam, GIC, PFM, zirconia, e-max, ceramic, metal
- Conditions: caries, cavity, fracture, mobility, abscess, periodontitis, gingivitis` : ''}`;
  }

  calculateAge(dob) {
    if (!dob) return 'Unknown';
    const birth = new Date(dob);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
    return `${age} years`;
  }

  async processInput({ clinicId, sessionId, input, inputType, patientContext, sessionHistory, currentSoapNotes, doctorInfo, clinicType }) {
    try {
      const systemPrompt = this.getSystemPrompt(doctorInfo, patientContext, clinicType);

      const messages = [
        { role: 'system', content: systemPrompt }
      ];

      // Add current SOAP notes context if they exist
      if (currentSoapNotes && (currentSoapNotes.subjective || currentSoapNotes.objective || currentSoapNotes.assessment || currentSoapNotes.plan)) {
        messages.push({
          role: 'system',
          content: `CURRENT SESSION SOAP NOTES (accumulated so far - append to these, don't replace):
S: ${currentSoapNotes.subjective || ''}
O: ${currentSoapNotes.objective || ''}
A: ${currentSoapNotes.assessment || ''}
P: ${currentSoapNotes.plan || ''}`
        });
      }

      // Add session history (last 10 messages)
      const recent = (sessionHistory || []).slice(-10);
      for (const msg of recent) {
        messages.push({
          role: msg.role,
          content: msg.content
        });
      }

      // Add current input
      messages.push({
        role: 'user',
        content: input
      });

      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages,
        response_format: { type: 'json_object' },
        max_tokens: 1500,
        temperature: 0.3
      });

      const content = response.choices[0].message.content;
      let parsed;

      try {
        parsed = JSON.parse(content);
      } catch (e) {
        parsed = {
          mode: 'conversation',
          textResponse: content,
          structuredData: {}
        };
      }

      // Generate TTS audio if voice input
      let audioBase64 = null;
      if (inputType === 'voice' && parsed.textResponse) {
        try {
          const ttsResponse = await this.openai.audio.speech.create({
            model: 'tts-1',
            voice: 'nova',
            input: parsed.textResponse,
            response_format: 'mp3'
          });
          const buffer = Buffer.from(await ttsResponse.arrayBuffer());
          audioBase64 = buffer.toString('base64');
        } catch (ttsError) {
          console.error('TTS error:', ttsError.message);
        }
      }

      return {
        response: parsed.textResponse || '',
        detectedMode: parsed.mode || 'conversation',
        structuredData: parsed.structuredData || {},
        audioBase64
      };
    } catch (error) {
      console.error('ConsultationAI processInput error:', error);
      throw error;
    }
  }
}

module.exports = new ConsultationAIService();
