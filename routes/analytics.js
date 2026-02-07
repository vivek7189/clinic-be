const express = require('express');
const router = express.Router();
const { getDb, collections } = require('../firebase');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');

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

// Export report
router.get('/:clinicId/export', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { type, startDate, endDate, format = 'json' } = req.query;

    // For now, just return JSON data
    // In production, implement CSV/PDF export

    res.json({
      success: true,
      message: 'Export functionality - use specific analytics endpoints for now',
      availableReports: ['dashboard', 'revenue', 'appointments', 'patients', 'treatments', 'doctors']
    });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ success: false, error: 'Export failed' });
  }
});

module.exports = router;
