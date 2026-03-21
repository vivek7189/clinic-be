const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

class SchedulingAIService {
  /**
   * Analyze 90 days of appointment data for patterns and optimization
   */
  async analyzePatterns({ clinicId, appointmentsData }) {
    // Aggregate the data
    const hourCounts = {};
    const dayOfWeekCounts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    const noShowData = { total: 0, noShows: 0, byHour: {}, byDay: {} };
    const typeCounts = {};
    const doctorLoad = {};

    for (const apt of appointmentsData) {
      // Hour distribution
      const hour = apt.time?.split(':')[0] || '09';
      hourCounts[hour] = (hourCounts[hour] || 0) + 1;

      // Day of week
      if (apt.date) {
        const day = new Date(apt.date).getDay();
        dayOfWeekCounts[day] = (dayOfWeekCounts[day] || 0) + 1;
      }

      // No-show tracking
      noShowData.total++;
      if (apt.status === 'noshow') {
        noShowData.noShows++;
        noShowData.byHour[hour] = (noShowData.byHour[hour] || 0) + 1;
        if (apt.date) {
          const day = new Date(apt.date).getDay();
          noShowData.byDay[day] = (noShowData.byDay[day] || 0) + 1;
        }
      }

      // Type distribution
      typeCounts[apt.type || 'consultation'] = (typeCounts[apt.type || 'consultation'] || 0) + 1;

      // Doctor load
      if (apt.doctorName) {
        doctorLoad[apt.doctorName] = (doctorLoad[apt.doctorName] || 0) + 1;
      }
    }

    const systemPrompt = `You are a healthcare scheduling optimization expert. Analyze the appointment data and provide actionable insights.

Return JSON:
{
  "peakHours": [{ "hour": "10:00", "label": "10 AM - 11 AM", "appointmentCount": 45, "intensity": "high|medium|low" }],
  "peakDays": [{ "day": "Monday", "appointmentCount": 30, "intensity": "high|medium|low" }],
  "noShowAnalysis": {
    "overallRate": 12.5,
    "highRiskHours": ["16:00", "17:00"],
    "highRiskDays": ["Saturday"],
    "factors": ["Late afternoon slots", "Weekend slots"]
  },
  "recommendations": [
    {
      "priority": "high|medium|low",
      "title": "Reduce lunch hour gap",
      "description": "Consider scheduling follow-ups during 12:30-13:30 to reduce wait times",
      "impact": "Could increase daily capacity by 10%"
    }
  ],
  "capacityInsights": {
    "averageDailyAppointments": 15,
    "utilizationRate": 75,
    "suggestedDailyCapacity": 20,
    "bottleneckHours": ["10:00", "11:00"]
  },
  "heatmapData": [
    { "day": 0, "hour": 9, "value": 5 }
  ]
}`;

    const dataContext = `
Appointment data summary (last 90 days, ${appointmentsData.length} total appointments):

Hourly distribution: ${JSON.stringify(hourCounts)}
Day of week distribution (0=Sun): ${JSON.stringify(dayOfWeekCounts)}
No-show data: ${noShowData.noShows} out of ${noShowData.total} (${((noShowData.noShows / Math.max(noShowData.total, 1)) * 100).toFixed(1)}%)
No-shows by hour: ${JSON.stringify(noShowData.byHour)}
No-shows by day: ${JSON.stringify(noShowData.byDay)}
Appointment types: ${JSON.stringify(typeCounts)}
Doctor load: ${JSON.stringify(doctorLoad)}`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: dataContext },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 2000,
    });

    try {
      return JSON.parse(response.choices[0].message.content);
    } catch {
      return { error: 'Failed to parse analysis', recommendations: [] };
    }
  }

  /**
   * Predict no-show probability for a specific appointment
   */
  async predictNoShow({ appointment, patientHistory }) {
    const pastAppointments = patientHistory?.length || 0;
    const pastNoShows = (patientHistory || []).filter(a => a.status === 'noshow').length;
    const noShowRate = pastAppointments > 0 ? (pastNoShows / pastAppointments * 100) : 0;

    // Simple heuristic (no AI call needed for basic prediction)
    let probability = 10; // Base 10%
    const factors = [];

    if (noShowRate > 30) {
      probability += 30;
      factors.push('High historical no-show rate');
    } else if (noShowRate > 15) {
      probability += 15;
      factors.push('Moderate no-show history');
    }

    const hour = parseInt(appointment.time?.split(':')[0] || '10');
    if (hour >= 16) {
      probability += 10;
      factors.push('Late afternoon slot');
    }

    const dayOfWeek = new Date(appointment.date).getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      probability += 8;
      factors.push('Weekend appointment');
    }

    if (pastAppointments === 0) {
      probability += 12;
      factors.push('New patient (no history)');
    }

    if (pastAppointments > 5 && noShowRate < 10) {
      probability -= 10;
      factors.push('Regular patient with good attendance');
    }

    probability = Math.max(0, Math.min(100, probability));

    return {
      probability: Math.round(probability),
      risk: probability > 40 ? 'high' : probability > 20 ? 'medium' : 'low',
      factors,
      suggestion: probability > 40 ? 'Send extra reminder or confirm by phone' : 'Standard reminder sufficient',
    };
  }
}

module.exports = new SchedulingAIService();
