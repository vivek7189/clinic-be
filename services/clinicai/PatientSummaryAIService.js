const OpenAI = require('openai');

class PatientSummaryAIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  }

  getPromptForType(type, patientContext, clinicInfo, doctorInfo, additionalNotes) {
    const patient = patientContext.patient;
    const age = patient.dob ? this.calculateAge(patient.dob) : 'Unknown';
    const allergies = (patient.allergies || []).join(', ') || 'None';
    const medicalHistory = (patient.medicalHistory || []).join(', ') || 'None';

    const recentVisits = (patientContext.clinicalRecords || []).slice(0, 10).map(r => {
      return `- ${r.date}: CC: ${r.chiefComplaint || 'N/A'} | Dx: ${(r.diagnosis || []).join(', ') || 'N/A'} | Vitals: BP ${r.vitals?.bloodPressure || 'N/A'}, Pulse ${r.vitals?.pulse || 'N/A'}${r.notes ? ` | Notes: ${r.notes.substring(0, 200)}` : ''}`;
    }).join('\n');

    const recentRx = (patientContext.prescriptions || []).slice(0, 5).map(rx => {
      const meds = (rx.medicines || []).map(m => `${m.name} ${m.dosage} ${m.frequency} ${m.duration}`).join('; ');
      return `- ${rx.date}: ${meds}`;
    }).join('\n');

    const treatments = (patientContext.treatmentPlans || []).map(t =>
      `- ${t.name || t.treatmentType || 'Treatment'}: Status ${t.status}, Cost ${t.finalCost || t.totalCost || 0}`
    ).join('\n');

    const labResults = (patientContext.labWork || []).map(l =>
      `- ${l.date || 'N/A'}: ${l.testName || l.type || 'Test'} - ${l.status}${l.results ? ` (${l.results})` : ''}`
    ).join('\n');

    const patientBlock = `PATIENT INFORMATION:
- Name: ${patient.name}
- Age: ${age} | Gender: ${patient.gender || 'N/A'} | Blood Group: ${patient.bloodGroup || 'N/A'}
- Phone: ${patient.phone || 'N/A'}
- Allergies: ${allergies}
- Medical History: ${medicalHistory}

VISIT HISTORY:
${recentVisits || 'No visits recorded'}

PRESCRIPTIONS:
${recentRx || 'None'}

TREATMENT PLANS:
${treatments || 'None'}

LAB RESULTS:
${labResults || 'None'}`;

    const clinicBlock = `CLINIC: ${clinicInfo?.name || 'Clinic'}${clinicInfo?.address ? `, ${clinicInfo.address}` : ''}
DOCTOR: Dr. ${doctorInfo?.name || 'Doctor'}${doctorInfo?.qualification ? ` (${doctorInfo.qualification})` : ''}${doctorInfo?.registrationNumber ? `, Reg: ${doctorInfo.registrationNumber}` : ''}`;

    const prompts = {
      referral_letter: {
        system: `You are a medical documentation AI. Generate a professional referral letter from one doctor to another.

${clinicBlock}

${patientBlock}

${additionalNotes ? `ADDITIONAL NOTES FROM DOCTOR: ${additionalNotes}` : ''}

Generate a formal referral letter in standard medical format:
1. Date and addressing
2. Patient demographics
3. Brief clinical summary
4. Reason for referral
5. Current medications
6. Relevant investigation results
7. Specific questions/requests for the specialist

Use professional medical language. Indian English. Include all relevant clinical details.`,
        user: 'Generate a referral letter for this patient based on their clinical history.'
      },

      discharge_summary: {
        system: `You are a medical documentation AI. Generate a comprehensive discharge summary.

${clinicBlock}

${patientBlock}

${additionalNotes ? `ADDITIONAL NOTES FROM DOCTOR: ${additionalNotes}` : ''}

Generate a discharge summary with:
1. Patient demographics
2. Date of admission/consultation and discharge
3. Diagnosis (primary and secondary)
4. Brief history of presenting illness
5. Key examination findings
6. Investigations done and results
7. Treatment given during stay
8. Condition at discharge
9. Discharge medications with dosage/frequency/duration
10. Follow-up advice
11. Diet and lifestyle instructions
12. Warning signs to watch for

Use professional medical language. Indian English.`,
        user: 'Generate a discharge summary for this patient.'
      },

      treatment_summary: {
        system: `You are a medical documentation AI. Generate a comprehensive treatment summary.

${clinicBlock}

${patientBlock}

${additionalNotes ? `ADDITIONAL NOTES FROM DOCTOR: ${additionalNotes}` : ''}

Generate a treatment summary covering:
1. Patient demographics
2. Primary diagnosis
3. Complete treatment timeline (all visits, procedures, interventions)
4. Medications prescribed (past and current)
5. Lab investigations and results
6. Treatment outcomes and progress
7. Current status
8. Ongoing medications
9. Future plan/recommendations
10. Prognosis

Use professional medical language. Indian English. This should give any doctor a complete picture of the patient's treatment journey.`,
        user: 'Generate a comprehensive treatment summary for this patient.'
      }
    };

    return prompts[type] || prompts.treatment_summary;
  }

  async generateSummary({ type, patientContext, clinicInfo, doctorInfo, additionalNotes }) {
    const prompt = this.getPromptForType(type, patientContext, clinicInfo, doctorInfo, additionalNotes);

    const response = await this.openai.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user }
      ],
      max_tokens: 3000,
      temperature: 0.3
    });

    const summary = response.choices[0].message.content;

    const typeLabels = {
      referral_letter: 'Referral Letter',
      discharge_summary: 'Discharge Summary',
      treatment_summary: 'Treatment Summary'
    };

    return {
      summary,
      type,
      title: typeLabels[type] || 'Patient Summary',
      generatedAt: new Date().toISOString()
    };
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

module.exports = new PatientSummaryAIService();
