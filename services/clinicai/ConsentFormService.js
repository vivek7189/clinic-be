const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  gu: 'Gujarati',
  bn: 'Bengali',
};

class ConsentFormService {
  /**
   * Generate a multi-language consent form for a treatment
   */
  async generateConsentForm({ treatmentPlan, patient, language = 'en', clinic }) {
    const langName = LANGUAGE_NAMES[language] || 'English';

    const systemPrompt = `You are a medical legal document specialist. Generate a patient consent form in ${langName}.

Return JSON:
{
  "title": "Consent form title",
  "language": "${language}",
  "languageName": "${langName}",
  "sections": [
    {
      "heading": "Section heading",
      "content": "Section body text"
    }
  ],
  "patientDeclaration": "I, [patient name], hereby consent to...",
  "risks": ["Risk 1", "Risk 2"],
  "alternatives": ["Alternative 1"],
  "signatureFields": [
    { "label": "Patient Signature", "type": "patient" },
    { "label": "Doctor Signature", "type": "doctor" },
    { "label": "Witness Signature", "type": "witness" }
  ]
}

Requirements:
- Write ALL content in ${langName} (except JSON keys which stay in English)
- Include: procedure description, risks, benefits, alternatives, patient rights, declaration
- Use simple language patients can understand
- Be medically accurate
- Include standard Indian medical consent clauses
- Mention the specific treatment/procedure details provided`;

    const context = `
Clinic: ${clinic?.name || 'Medical Clinic'}
Patient: ${patient?.name || 'Patient'}
Age: ${patient?.age || 'N/A'}
Gender: ${patient?.gender || 'N/A'}

Treatment/Procedure: ${treatmentPlan?.name || treatmentPlan?.treatments?.map(t => t.name).join(', ') || 'Medical procedure'}
${treatmentPlan?.notes ? `Notes: ${treatmentPlan.notes}` : ''}
${treatmentPlan?.treatments ? `Treatments: ${JSON.stringify(treatmentPlan.treatments.map(t => ({ name: t.name, tooth: t.tooth })))}` : ''}

Generate a comprehensive consent form for this procedure.`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: context },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 2000,
    });

    try {
      const consent = JSON.parse(response.choices[0].message.content);
      consent.generatedAt = new Date().toISOString();
      consent.clinicName = clinic?.name;
      consent.patientName = patient?.name;
      return consent;
    } catch {
      return {
        title: 'Consent Form',
        language,
        sections: [{ heading: 'Error', content: 'Failed to generate consent form. Please use a standard template.' }],
        risks: [],
        alternatives: [],
        signatureFields: [],
      };
    }
  }
}

module.exports = new ConsentFormService();
