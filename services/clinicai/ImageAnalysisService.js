const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

class ImageAnalysisService {
  /**
   * Analyze a medical image (X-ray, clinical photo, etc.)
   * Uses gpt-4o (vision-capable model, NOT mini)
   */
  async analyzeImage({ imageUrl, patientContext, analysisType }) {
    const typePrompts = {
      xray: 'You are a radiology assistant. Analyze this X-ray image.',
      dental_xray: 'You are a dental radiology assistant. Analyze this dental X-ray (OPG/IOPA/bitewing).',
      clinical_photo: 'You are a clinical image analysis assistant. Analyze this clinical photograph.',
      skin_lesion: 'You are a dermatology assistant. Analyze this skin lesion photograph.',
      wound: 'You are a wound care specialist. Analyze this wound photograph.',
      general: 'You are a medical image analysis assistant. Analyze this medical image.',
    };

    const systemPrompt = `${typePrompts[analysisType] || typePrompts.general}

${patientContext ? `Patient context: ${patientContext}` : ''}

Provide your analysis in JSON format:
{
  "findings": [
    {
      "area": "Region or structure name",
      "observation": "What you observe",
      "severity": "normal|mild|moderate|severe",
      "confidence": "high|medium|low"
    }
  ],
  "impressions": "Overall clinical impression (2-3 sentences)",
  "recommendations": [
    "Suggested follow-up or next steps"
  ],
  "differentialDiagnosis": ["Possible condition 1", "Possible condition 2"],
  "urgency": "routine|soon|urgent",
  "disclaimer": "This is an AI-assisted analysis for reference only. Clinical correlation and professional interpretation required."
}

IMPORTANT:
- Always include the disclaimer
- Be specific about findings and their locations
- Note image quality limitations if applicable
- Flag any urgent findings prominently
- Use standard medical terminology
- State confidence levels honestly`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o', // Vision-capable model (NOT mini)
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: `Please analyze this ${analysisType || 'medical'} image.` },
            { type: 'image_url', image_url: { url: imageUrl, detail: 'high' } },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 2000,
    });

    try {
      return JSON.parse(response.choices[0].message.content);
    } catch {
      return {
        findings: [],
        impressions: 'Unable to parse analysis results.',
        recommendations: ['Please consult with a specialist.'],
        disclaimer: 'AI analysis failed. Please rely on professional interpretation.',
      };
    }
  }
}

module.exports = new ImageAnalysisService();
