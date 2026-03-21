const express = require('express');
const router = express.Router();
const { getDb, collections } = require('../firebase');
const { authenticateToken, requireClinicAccess, requireRole } = require('../middleware/auth');
const { getAuditLogs } = require('../middleware/auditLog');

// Get dashboard overview
router.get('/:clinicId/dashboard', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();
    const today = new Date().toISOString().split('T')[0];

    // Today's appointments
    const todayAppointments = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', today)
      .get();

    let todayStats = { total: 0, completed: 0, noshow: 0, pending: 0 };
    todayAppointments.forEach(doc => {
      const apt = doc.data();
      todayStats.total++;
      if (apt.status === 'completed') todayStats.completed++;
      else if (apt.status === 'noshow') todayStats.noshow++;
      else if (['booked', 'confirmed', 'checked-in'].includes(apt.status)) todayStats.pending++;
    });

    // Today's revenue
    const todayPayments = await db.collection(collections.payments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', today)
      .get();

    let todayRevenue = 0;
    todayPayments.forEach(doc => {
      todayRevenue += doc.data().amount || 0;
    });

    // Pending payments
    const pendingInvoices = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('paymentStatus', 'in', ['pending', 'partial'])
      .get();

    let pendingAmount = 0;
    pendingInvoices.forEach(doc => {
      pendingAmount += doc.data().balance || 0;
    });

    // Total patients (approximate count)
    const patientCount = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .count()
      .get();

    res.json({
      success: true,
      dashboard: {
        date: today,
        appointments: todayStats,
        revenue: {
          today: todayRevenue,
          pending: pendingAmount
        },
        patients: {
          total: patientCount.data().count
        }
      }
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch dashboard data' });
  }
});

// Get revenue analytics
router.get('/:clinicId/revenue', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate, groupBy = 'day' } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];

    const paymentsSnapshot = await db.collection(collections.payments)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', start)
      .where('date', '<=', end)
      .orderBy('date')
      .get();

    const revenueByDate = {};
    const revenueByMethod = {};
    let totalRevenue = 0;

    paymentsSnapshot.forEach(doc => {
      const payment = doc.data();
      const dateKey = groupBy === 'month' ? payment.date.substring(0, 7) : payment.date;

      revenueByDate[dateKey] = (revenueByDate[dateKey] || 0) + payment.amount;
      revenueByMethod[payment.method] = (revenueByMethod[payment.method] || 0) + payment.amount;
      totalRevenue += payment.amount;
    });

    // Get invoices for billed amount
    const invoicesSnapshot = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', start)
      .where('date', '<=', end)
      .get();

    let totalBilled = 0;
    invoicesSnapshot.forEach(doc => {
      totalBilled += doc.data().total || 0;
    });

    res.json({
      success: true,
      analytics: {
        period: { start, end },
        totalRevenue,
        totalBilled,
        collectionRate: totalBilled > 0 ? ((totalRevenue / totalBilled) * 100).toFixed(1) : 0,
        byDate: Object.entries(revenueByDate).map(([date, amount]) => ({ date, amount })),
        byMethod: Object.entries(revenueByMethod).map(([method, amount]) => ({ method, amount })),
        transactionCount: paymentsSnapshot.size
      }
    });
  } catch (error) {
    console.error('Get revenue analytics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch revenue analytics' });
  }
});

// Get appointment analytics
router.get('/:clinicId/appointments', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];

    const appointmentsSnapshot = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', start)
      .where('date', '<=', end)
      .get();

    const stats = {
      total: 0,
      completed: 0,
      noshow: 0,
      cancelled: 0,
      byType: {},
      byDoctor: {},
      byDate: {}
    };

    appointmentsSnapshot.forEach(doc => {
      const apt = doc.data();
      stats.total++;

      if (apt.status === 'completed') stats.completed++;
      else if (apt.status === 'noshow') stats.noshow++;
      else if (apt.status === 'cancelled') stats.cancelled++;

      stats.byType[apt.type] = (stats.byType[apt.type] || 0) + 1;
      stats.byDoctor[apt.doctorName || 'Unassigned'] = (stats.byDoctor[apt.doctorName || 'Unassigned'] || 0) + 1;
      stats.byDate[apt.date] = (stats.byDate[apt.date] || 0) + 1;
    });

    const noshowRate = stats.total > 0 ? ((stats.noshow / stats.total) * 100).toFixed(1) : 0;
    const completionRate = stats.total > 0 ? ((stats.completed / stats.total) * 100).toFixed(1) : 0;

    res.json({
      success: true,
      analytics: {
        period: { start, end },
        ...stats,
        noshowRate: parseFloat(noshowRate),
        completionRate: parseFloat(completionRate),
        averagePerDay: (stats.total / Math.max(1, Object.keys(stats.byDate).length)).toFixed(1)
      }
    });
  } catch (error) {
    console.error('Get appointment analytics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch appointment analytics' });
  }
});

// Get patient analytics
router.get('/:clinicId/patients', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // New patients in period
    const newPatientsSnapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .orderBy('createdAt', 'desc')
      .get();

    let newPatients = 0;
    let totalPatients = 0;
    const patientsByGender = {};

    newPatientsSnapshot.forEach(doc => {
      const patient = doc.data();
      totalPatients++;

      const createdDate = patient.createdAt?.toDate?.()?.toISOString()?.split('T')[0];
      if (createdDate && createdDate >= start) {
        newPatients++;
      }

      patientsByGender[patient.gender || 'unknown'] = (patientsByGender[patient.gender || 'unknown'] || 0) + 1;
    });

    // Top patients by revenue
    const topPatientsSnapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .orderBy('totalRevenue', 'desc')
      .limit(10)
      .get();

    const topPatients = [];
    topPatientsSnapshot.forEach(doc => {
      const p = doc.data();
      topPatients.push({
        id: p.id,
        name: p.name,
        totalRevenue: p.totalRevenue || 0,
        lastVisit: p.lastVisit
      });
    });

    res.json({
      success: true,
      analytics: {
        totalPatients,
        newPatients,
        byGender: patientsByGender,
        topPatients
      }
    });
  } catch (error) {
    console.error('Get patient analytics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch patient analytics' });
  }
});

// Get treatment analytics
router.get('/:clinicId/treatments', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const plansSnapshot = await db.collection(collections.treatmentPlans)
      .where('clinicId', '==', clinicId)
      .get();

    const stats = {
      totalPlans: 0,
      accepted: 0,
      inProgress: 0,
      completed: 0,
      totalValue: 0,
      collectedValue: 0,
      treatmentCounts: {}
    };

    plansSnapshot.forEach(doc => {
      const plan = doc.data();
      stats.totalPlans++;
      stats.totalValue += plan.finalAmount || 0;
      stats.collectedValue += plan.paidAmount || 0;

      if (plan.status === 'accepted' || plan.status === 'in-progress') stats.inProgress++;
      else if (plan.status === 'completed') stats.completed++;
      if (plan.acceptedAt) stats.accepted++;

      plan.treatments?.forEach(t => {
        stats.treatmentCounts[t.name] = (stats.treatmentCounts[t.name] || 0) + 1;
      });
    });

    // Sort treatments by count
    const topTreatments = Object.entries(stats.treatmentCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));

    res.json({
      success: true,
      analytics: {
        ...stats,
        acceptanceRate: stats.totalPlans > 0 ? ((stats.accepted / stats.totalPlans) * 100).toFixed(1) : 0,
        completionRate: stats.accepted > 0 ? ((stats.completed / stats.accepted) * 100).toFixed(1) : 0,
        collectionRate: stats.totalValue > 0 ? ((stats.collectedValue / stats.totalValue) * 100).toFixed(1) : 0,
        topTreatments
      }
    });
  } catch (error) {
    console.error('Get treatment analytics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch treatment analytics' });
  }
});

// Get doctor performance
router.get('/:clinicId/doctors', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];

    // Get doctors
    const doctorsSnapshot = await db.collection(collections.doctors)
      .where('clinicId', '==', clinicId)
      .where('isActive', '==', true)
      .get();

    const doctorStats = {};

    doctorsSnapshot.forEach(doc => {
      const doctor = doc.data();
      doctorStats[doctor.id] = {
        id: doctor.id,
        name: doctor.name,
        appointments: 0,
        completed: 0,
        revenue: 0
      };
    });

    // Get appointments
    const appointmentsSnapshot = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', start)
      .where('date', '<=', end)
      .get();

    appointmentsSnapshot.forEach(doc => {
      const apt = doc.data();
      if (apt.doctorId && doctorStats[apt.doctorId]) {
        doctorStats[apt.doctorId].appointments++;
        if (apt.status === 'completed') {
          doctorStats[apt.doctorId].completed++;
        }
      }
    });

    const doctors = Object.values(doctorStats).map(d => ({
      ...d,
      completionRate: d.appointments > 0 ? ((d.completed / d.appointments) * 100).toFixed(1) : 0
    }));

    res.json({
      success: true,
      analytics: {
        period: { start, end },
        doctors: doctors.sort((a, b) => b.appointments - a.appointments)
      }
    });
  } catch (error) {
    console.error('Get doctor analytics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch doctor analytics' });
  }
});

// Get combined analytics report (used by frontend analytics page)
router.get('/:clinicId/reports', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];

    // Calculate previous period for growth comparison
    const startMs = new Date(start).getTime();
    const endMs = new Date(end).getTime();
    const periodLength = endMs - startMs;
    const prevStart = new Date(startMs - periodLength).toISOString().split('T')[0];
    const prevEnd = new Date(startMs - 1).toISOString().split('T')[0];

    // Run all queries in parallel
    const [
      paymentsSnap,
      prevPaymentsSnap,
      invoicesSnap,
      appointmentsSnap,
      prevAppointmentsSnap,
      patientsSnap,
      treatmentPlansSnap
    ] = await Promise.all([
      db.collection(collections.payments).where('clinicId', '==', clinicId).where('date', '>=', start).where('date', '<=', end).orderBy('date').get(),
      db.collection(collections.payments).where('clinicId', '==', clinicId).where('date', '>=', prevStart).where('date', '<=', prevEnd).orderBy('date').get(),
      db.collection(collections.invoices).where('clinicId', '==', clinicId).get(),
      db.collection(collections.appointments).where('clinicId', '==', clinicId).where('date', '>=', start).where('date', '<=', end).get(),
      db.collection(collections.appointments).where('clinicId', '==', clinicId).where('date', '>=', prevStart).where('date', '<=', prevEnd).get(),
      db.collection(collections.patients).where('clinicId', '==', clinicId).get(),
      db.collection(collections.treatmentPlans).where('clinicId', '==', clinicId).get()
    ]);

    // --- Revenue ---
    let totalRevenue = 0;
    const revenueByDay = {};
    paymentsSnap.forEach(doc => {
      const p = doc.data();
      totalRevenue += p.amount || 0;
      revenueByDay[p.date] = (revenueByDay[p.date] || 0) + (p.amount || 0);
    });

    let prevRevenue = 0;
    prevPaymentsSnap.forEach(doc => { prevRevenue += doc.data().amount || 0; });

    let pendingAmount = 0;
    invoicesSnap.forEach(doc => {
      const inv = doc.data();
      if (inv.paymentStatus === 'pending' || inv.paymentStatus === 'partial') {
        pendingAmount += (inv.total || 0) - (inv.paidAmount || 0);
      }
    });

    const revenueGrowth = prevRevenue > 0 ? parseFloat((((totalRevenue - prevRevenue) / prevRevenue) * 100).toFixed(1)) : 0;

    // --- Appointments ---
    const appointmentsByStatus = {};
    let aptTotal = 0, aptCompleted = 0, aptNoshow = 0, aptCancelled = 0;
    appointmentsSnap.forEach(doc => {
      const apt = doc.data();
      aptTotal++;
      const status = apt.status || 'booked';
      appointmentsByStatus[status] = (appointmentsByStatus[status] || 0) + 1;
      if (status === 'completed') aptCompleted++;
      else if (status === 'noshow') aptNoshow++;
      else if (status === 'cancelled') aptCancelled++;
    });

    const prevAptTotal = prevAppointmentsSnap.size;
    const aptGrowth = prevAptTotal > 0 ? parseFloat((((aptTotal - prevAptTotal) / prevAptTotal) * 100).toFixed(1)) : 0;

    // --- Patients ---
    let totalPatients = 0;
    let newPatients = 0;
    let returningPatients = 0;
    const patientsByDay = {};
    patientsSnap.forEach(doc => {
      const patient = doc.data();
      totalPatients++;
      const createdDate = patient.createdAt?.toDate?.()?.toISOString?.()?.split('T')[0]
        || (typeof patient.createdAt === 'string' ? patient.createdAt.split('T')[0] : null);
      if (createdDate && createdDate >= start && createdDate <= end) {
        newPatients++;
        patientsByDay[createdDate] = (patientsByDay[createdDate] || 0) + 1;
      }
    });
    returningPatients = aptTotal > newPatients ? aptTotal - newPatients : 0;

    // Estimate previous period new patients for growth
    let prevNewPatients = 0;
    patientsSnap.forEach(doc => {
      const patient = doc.data();
      const createdDate = patient.createdAt?.toDate?.()?.toISOString?.()?.split('T')[0]
        || (typeof patient.createdAt === 'string' ? patient.createdAt.split('T')[0] : null);
      if (createdDate && createdDate >= prevStart && createdDate <= prevEnd) {
        prevNewPatients++;
      }
    });
    const patientGrowth = prevNewPatients > 0 ? parseFloat((((newPatients - prevNewPatients) / prevNewPatients) * 100).toFixed(1)) : 0;

    // --- Treatments ---
    let treatTotal = 0, treatCompleted = 0, treatInProgress = 0;
    treatmentPlansSnap.forEach(doc => {
      const plan = doc.data();
      treatTotal++;
      if (plan.status === 'completed') treatCompleted++;
      else if (plan.status === 'in-progress' || plan.status === 'accepted') treatInProgress++;
    });

    res.json({
      success: true,
      analytics: {
        revenue: {
          total: totalRevenue,
          collected: totalRevenue,
          pending: pendingAmount,
          growth: revenueGrowth
        },
        appointments: {
          total: aptTotal,
          completed: aptCompleted,
          noshow: aptNoshow,
          cancelled: aptCancelled,
          growth: aptGrowth
        },
        patients: {
          total: totalPatients,
          new: newPatients,
          returning: returningPatients,
          growth: patientGrowth
        },
        treatments: {
          total: treatTotal,
          completed: treatCompleted,
          inProgress: treatInProgress
        },
        revenueByDay,
        appointmentsByStatus,
        patientsByDay
      }
    });
  } catch (error) {
    console.error('Get analytics reports error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch analytics report' });
  }
});

// Export report as CSV
router.get('/:clinicId/export', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { type = 'revenue', startDate, endDate } = req.query;
    const db = getDb();

    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];

    let csv = '';

    if (type === 'revenue') {
      const paymentsSnap = await db.collection(collections.payments)
        .where('clinicId', '==', clinicId)
        .where('date', '>=', start)
        .where('date', '<=', end)
        .orderBy('date')
        .get();

      csv = 'Date,Amount,Method,Patient,Notes\n';
      paymentsSnap.forEach(doc => {
        const p = doc.data();
        csv += `${p.date},${p.amount || 0},${p.method || ''},${(p.patientName || '').replace(/,/g, ' ')},${(p.notes || '').replace(/,/g, ' ')}\n`;
      });
    } else if (type === 'appointments') {
      const aptSnap = await db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('date', '>=', start)
        .where('date', '<=', end)
        .orderBy('date')
        .get();

      csv = 'Date,Time,Patient,Doctor,Type,Status\n';
      aptSnap.forEach(doc => {
        const a = doc.data();
        csv += `${a.date},${a.time || ''},${(a.patientName || '').replace(/,/g, ' ')},${(a.doctorName || '').replace(/,/g, ' ')},${a.type || ''},${a.status || ''}\n`;
      });
    } else if (type === 'patients') {
      const patSnap = await db.collection(collections.patients)
        .where('clinicId', '==', clinicId)
        .orderBy('name')
        .get();

      csv = 'Name,Phone,Gender,DOB,Blood Group,Total Revenue,Last Visit\n';
      patSnap.forEach(doc => {
        const p = doc.data();
        const createdDate = p.createdAt?.toDate?.()?.toISOString?.()?.split('T')[0] || '';
        csv += `${(p.name || '').replace(/,/g, ' ')},${p.phone || ''},${p.gender || ''},${p.dob || ''},${p.bloodGroup || ''},${p.totalRevenue || 0},${p.lastVisit || ''}\n`;
      });
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-report-${start}-to-${end}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ success: false, error: 'Export failed' });
  }
});

// AI Predictions
router.get('/:clinicId/predictions', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();
    const OpenAI = require('openai');
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    // Gather 6 months of aggregated data
    const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const today = new Date().toISOString().split('T')[0];

    const [paymentsSnap, appointmentsSnap, patientsSnap] = await Promise.all([
      db.collection(collections.payments).where('clinicId', '==', clinicId).where('date', '>=', sixMonthsAgo).orderBy('date').get(),
      db.collection(collections.appointments).where('clinicId', '==', clinicId).where('date', '>=', sixMonthsAgo).orderBy('date').get(),
      db.collection(collections.patients).where('clinicId', '==', clinicId).get(),
    ]);

    // Monthly revenue
    const revenueByMonth = {};
    paymentsSnap.forEach(doc => {
      const p = doc.data();
      const month = p.date?.substring(0, 7);
      if (month) revenueByMonth[month] = (revenueByMonth[month] || 0) + (p.amount || 0);
    });

    // Monthly appointments
    const aptByMonth = {};
    const noshowByMonth = {};
    appointmentsSnap.forEach(doc => {
      const a = doc.data();
      const month = a.date?.substring(0, 7);
      if (month) {
        aptByMonth[month] = (aptByMonth[month] || 0) + 1;
        if (a.status === 'noshow') noshowByMonth[month] = (noshowByMonth[month] || 0) + 1;
      }
    });

    // Patient churn (no visit in 90+ days)
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    let atRiskPatients = 0;
    let totalPatients = 0;
    patientsSnap.forEach(doc => {
      const p = doc.data();
      totalPatients++;
      if (p.lastVisit && p.lastVisit < ninetyDaysAgo) atRiskPatients++;
    });

    const dataContext = `
Revenue by month: ${JSON.stringify(revenueByMonth)}
Appointments by month: ${JSON.stringify(aptByMonth)}
No-shows by month: ${JSON.stringify(noshowByMonth)}
Total patients: ${totalPatients}
At-risk patients (no visit 90+ days): ${atRiskPatients}
Today: ${today}`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a healthcare business analytics AI. Analyze clinic data and predict trends.

Return JSON:
{
  "revenueNextMonth": { "predicted": 150000, "confidence": "medium", "trend": "up|down|stable", "percentChange": 5.2 },
  "appointmentVolumeNextWeek": { "predicted": 45, "confidence": "high", "trend": "up|down|stable" },
  "patientChurnRisk": { "atRiskCount": 12, "churnRate": 8.5, "severity": "low|medium|high" },
  "noShowForecast": { "predictedRate": 10.2, "trend": "improving|worsening|stable" },
  "topInsights": [
    { "title": "Revenue Growing", "description": "Monthly revenue has increased 12% over last 3 months", "type": "positive|negative|neutral", "priority": "high|medium|low" }
  ],
  "recommendations": [
    { "action": "Increase follow-up reminders", "impact": "Could reduce no-show rate by 3%", "priority": "high|medium|low" }
  ]
}`,
        },
        { role: 'user', content: dataContext },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 1500,
    });

    let predictions;
    try {
      predictions = JSON.parse(response.choices[0].message.content);
    } catch {
      predictions = { error: 'Failed to parse predictions' };
    }

    res.json({ success: true, predictions });
  } catch (error) {
    console.error('Predictions error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate predictions' });
  }
});

// Scheduling AI - analyze patterns
router.get('/:clinicId/scheduling/patterns', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    // Get 90 days of appointments
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const snapshot = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', ninetyDaysAgo)
      .get();

    const appointmentsData = [];
    snapshot.forEach(doc => appointmentsData.push(doc.data()));

    const schedulingAIService = require('../services/clinicai/SchedulingAIService');
    const analysis = await schedulingAIService.analyzePatterns({ clinicId, appointmentsData });

    res.json({ success: true, analysis });
  } catch (error) {
    console.error('Scheduling patterns error:', error);
    res.status(500).json({ success: false, error: 'Failed to analyze scheduling patterns' });
  }
});

// Scheduling AI - predict no-show for an appointment
router.post('/:clinicId/scheduling/predict-noshow', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { appointmentId } = req.body;
    const db = getDb();

    const aptDoc = await db.collection(collections.appointments).doc(appointmentId).get();
    if (!aptDoc.exists) return res.status(404).json({ success: false, error: 'Appointment not found' });
    const appointment = aptDoc.data();

    // Get patient history
    let patientHistory = [];
    if (appointment.patientId) {
      const historySnap = await db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', appointment.patientId)
        .orderBy('date', 'desc')
        .limit(20)
        .get();
      historySnap.forEach(doc => patientHistory.push(doc.data()));
    }

    const schedulingAIService = require('../services/clinicai/SchedulingAIService');
    const prediction = await schedulingAIService.predictNoShow({ appointment, patientHistory });

    res.json({ success: true, prediction });
  } catch (error) {
    console.error('No-show prediction error:', error);
    res.status(500).json({ success: false, error: 'Failed to predict no-show' });
  }
});

// Get audit logs (owner/admin only)
router.get('/:clinicId/audit-logs', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { limit, action, userId, startDate, endDate } = req.query;
    const logs = await getAuditLogs(clinicId, { limit, action, userId, startDate, endDate });
    res.json({ success: true, logs });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch audit logs' });
  }
});

module.exports = router;
