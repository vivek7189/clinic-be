const OpenAI = require('openai');

class TreatmentPlanAIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  }

  async generatePlan({ condition, patientContext, clinicType, doctorInfo, additionalNotes }) {
    const patient = patientContext.patient;
    const age = patient.dob ? this.calculateAge(patient.dob) : 'Unknown';

    const allergies = (patient.allergies || []).join(', ') || 'None';
    const medicalHistory = (patient.medicalHistory || []).join(', ') || 'None';

    const recentDiagnoses = (patientContext.clinicalRecords || []).slice(0, 3)
      .map(r => (r.diagnosis || []).join(', ')).filter(Boolean).join('; ');

    const systemPrompt = `You are an AI clinical assistant helping Dr. ${doctorInfo?.name || 'Doctor'} generate a comprehensive treatment plan.

PATIENT:
- Name: ${patient.name}, Age: ${age}, Gender: ${patient.gender || 'N/A'}
- Allergies: ${allergies}
- Medical History: ${medicalHistory}
- Recent Diagnoses: ${recentDiagnoses || 'None'}

CLINIC TYPE: ${clinicType || 'general'}

Generate a detailed, evidence-based treatment plan for the given condition. Use Indian medical context (INR currency, Indian brand medicines, Indian clinical guidelines).

${clinicType === 'dental' ? `DENTAL CONTEXT: Use FDI tooth notation. Include CDT codes where applicable. Consider dental-specific procedures, materials, and follow-up protocols.` : ''}

RESPOND WITH VALID JSON:
{
  "planName": "string - descriptive plan name",
  "condition": "string - primary condition/diagnosis",
  "icd10Code": "string - ICD-10 code if applicable",
  "severity": "mild|moderate|severe",
  "phases": [
    {
      "phaseNumber": 1,
      "phaseName": "string",
      "duration": "string (e.g. '1 week', '2 months')",
      "steps": [
        {
          "procedure": "string",
          "notes": "string",
          "estimatedCost": 0
        }
      ]
    }
  ],
  "medicines": [
    {
      "name": "string",
      "dosage": "string",
      "frequency": "string",
      "duration": "string",
      "instructions": "string"
    }
  ],
  "investigations": ["string - lab tests or imaging needed"],
  "followUpSchedule": [
    {
      "timing": "string (e.g. 'After 1 week')",
      "purpose": "string"
    }
  ],
  "dietaryAdvice": ["string"],
  "lifestyleModifications": ["string"],
  "totalEstimatedCost": 0,
  "prognosis": "string",
  "precautions": ["string"],
  "redFlags": ["string - symptoms that need immediate attention"]
}

RULES:
- Be evidence-based and conservative
- Check for allergy conflicts with recommended medicines
- Use realistic Indian pricing
- Include all necessary phases from diagnosis through follow-up
- Prioritize patient safety`;

    const userMessage = `Generate a treatment plan for: ${condition}${additionalNotes ? `\n\nAdditional notes from doctor: ${additionalNotes}` : ''}`;

    const response = await this.openai.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ],
      response_format: { type: 'json_object' },
      max_tokens: 2500,
      temperature: 0.3
    });

    const content = response.choices[0].message.content;
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      throw new Error('Failed to parse AI response');
    }

    return parsed;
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
}

module.exports = new TreatmentPlanAIService();
