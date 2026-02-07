const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { notifyTreatmentCompleted } = require('../services/pusherService');

// Get treatment plans for a clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { status, patientId, limit = 50 } = req.query;
    const db = getDb();

    let query = db.collection(collections.treatmentPlans)
      .where('clinicId', '==', clinicId);

    if (status) {
      query = query.where('status', '==', status);
    }

    if (patientId) {
      query = query.where('patientId', '==', patientId);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const plans = [];
    snapshot.forEach(doc => {
      plans.push(doc.data());
    });

    res.json({
      success: true,
      treatmentPlans: plans
    });
  } catch (error) {
    console.error('Get treatment plans error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch treatment plans' });
  }
});

// Get single treatment plan
router.get('/:clinicId/:planId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, planId } = req.params;
    const db = getDb();

    const planDoc = await db.collection(collections.treatmentPlans).doc(planId).get();

    if (!planDoc.exists) {
      return res.status(404).json({ success: false, error: 'Treatment plan not found' });
    }

    const plan = planDoc.data();

    if (plan.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get patient details
    const patientDoc = await db.collection(collections.patients).doc(plan.patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    res.json({
      success: true,
      treatmentPlan: {
        ...plan,
        patient: patient ? { name: patient.name, phone: patient.phone } : null
      }
    });
  } catch (error) {
    console.error('Get treatment plan error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch treatment plan' });
  }
});

// Create treatment plan
router.post('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientId, treatments, discount, validity, notes
    } = req.body;

    if (!patientId || !treatments || !Array.isArray(treatments) || treatments.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Patient ID and treatments array required'
      });
    }

    const db = getDb();
    const planId = uuidv4();

    // Calculate totals
    const totalCost = treatments.reduce((sum, t) => sum + (t.cost || 0), 0);
    const discountAmount = discount || 0;
    const finalAmount = totalCost - discountAmount;

    // Format treatments
    const formattedTreatments = treatments.map((t, index) => ({
      id: uuidv4(),
      index,
      name: t.name,
      tooth: t.tooth || null,
      cost: t.cost || 0,
      status: 'pending',
      sessions: t.sessions || 1,
      completedSessions: 0,
      notes: t.notes || ''
    }));

    const treatmentPlan = {
      id: planId,
      clinicId,
      patientId,
      doctorId: req.user.uid,
      treatments: formattedTreatments,
      totalCost,
      discount: discountAmount,
      finalAmount,
      paidAmount: 0,
      balance: finalAmount,
      status: 'proposed',
      validity: validity || null,
      acceptedAt: null,
      notes: notes || '',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.treatmentPlans).doc(planId).set(treatmentPlan);

    // Update patient's treatment plans
    await db.collection(collections.patients).doc(patientId).update({
      treatmentPlans: FieldValue.arrayUnion(planId),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.status(201).json({
      success: true,
      treatmentPlan: {
        ...treatmentPlan,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create treatment plan error:', error);
    res.status(500).json({ success: false, error: 'Failed to create treatment plan' });
  }
});

// Update treatment plan
router.patch('/:clinicId/:planId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, planId } = req.params;
    const updates = req.body;
    const db = getDb();

    const planDoc = await db.collection(collections.treatmentPlans).doc(planId).get();

    if (!planDoc.exists) {
      return res.status(404).json({ success: false, error: 'Treatment plan not found' });
    }

    if (planDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Recalculate totals if treatments updated
    if (updates.treatments) {
      updates.totalCost = updates.treatments.reduce((sum, t) => sum + (t.cost || 0), 0);
      updates.finalAmount = updates.totalCost - (updates.discount || planDoc.data().discount || 0);
      updates.balance = updates.finalAmount - (planDoc.data().paidAmount || 0);
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await planDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Treatment plan updated'
    });
  } catch (error) {
    console.error('Update treatment plan error:', error);
    res.status(500).json({ success: false, error: 'Failed to update treatment plan' });
  }
});

// Accept treatment plan
router.post('/:clinicId/:planId/accept', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, planId } = req.params;
    const db = getDb();

    const planDoc = await db.collection(collections.treatmentPlans).doc(planId).get();

    if (!planDoc.exists) {
      return res.status(404).json({ success: false, error: 'Treatment plan not found' });
    }

    if (planDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await planDoc.ref.update({
      status: 'accepted',
      acceptedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Treatment plan accepted'
    });
  } catch (error) {
    console.error('Accept treatment plan error:', error);
    res.status(500).json({ success: false, error: 'Failed to accept treatment plan' });
  }
});

// Update treatment status within a plan
router.patch('/:clinicId/:planId/treatment/:treatmentId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, planId, treatmentId } = req.params;
    const { status, completedSessions, notes } = req.body;
    const db = getDb();

    const planDoc = await db.collection(collections.treatmentPlans).doc(planId).get();

    if (!planDoc.exists) {
      return res.status(404).json({ success: false, error: 'Treatment plan not found' });
    }

    const plan = planDoc.data();

    if (plan.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Find and update the specific treatment
    const treatments = plan.treatments.map(t => {
      if (t.id === treatmentId) {
        return {
          ...t,
          status: status || t.status,
          completedSessions: completedSessions !== undefined ? completedSessions : t.completedSessions,
          notes: notes !== undefined ? notes : t.notes,
          completedAt: status === 'completed' ? new Date().toISOString() : t.completedAt
        };
      }
      return t;
    });

    // Check if all treatments are completed
    const allCompleted = treatments.every(t => t.status === 'completed');
    const planStatus = allCompleted ? 'completed' : (plan.status === 'proposed' ? 'proposed' : 'in-progress');

    await planDoc.ref.update({
      treatments,
      status: planStatus,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: req.user.uid
    });

    // Notify if treatment completed
    if (status === 'completed') {
      const treatment = treatments.find(t => t.id === treatmentId);
      notifyTreatmentCompleted(clinicId, {
        treatmentPlanId: planId,
        patientId: plan.patientId,
        name: treatment?.name
      });
    }

    res.json({
      success: true,
      message: 'Treatment updated'
    });
  } catch (error) {
    console.error('Update treatment error:', error);
    res.status(500).json({ success: false, error: 'Failed to update treatment' });
  }
});

// Record payment for treatment plan
router.post('/:clinicId/:planId/payment', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, planId } = req.params;
    const { amount, method, notes } = req.body;
    const db = getDb();

    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid amount required'
      });
    }

    const planDoc = await db.collection(collections.treatmentPlans).doc(planId).get();

    if (!planDoc.exists) {
      return res.status(404).json({ success: false, error: 'Treatment plan not found' });
    }

    const plan = planDoc.data();

    if (plan.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const newPaidAmount = (plan.paidAmount || 0) + amount;
    const newBalance = plan.finalAmount - newPaidAmount;

    await planDoc.ref.update({
      paidAmount: newPaidAmount,
      balance: newBalance,
      updatedAt: FieldValue.serverTimestamp()
    });

    // Create payment record
    const paymentId = uuidv4();
    await db.collection(collections.payments).doc(paymentId).set({
      id: paymentId,
      clinicId,
      patientId: plan.patientId,
      treatmentPlanId: planId,
      amount,
      method: method || 'cash',
      notes: notes || '',
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    });

    // Update patient's total revenue
    await db.collection(collections.patients).doc(plan.patientId).update({
      totalRevenue: FieldValue.increment(amount),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Payment recorded',
      paidAmount: newPaidAmount,
      balance: newBalance
    });
  } catch (error) {
    console.error('Record payment error:', error);
    res.status(500).json({ success: false, error: 'Failed to record payment' });
  }
});

// Get incomplete treatment plans (for follow-up)
router.get('/:clinicId/incomplete/list', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { limit = 50 } = req.query;
    const db = getDb();

    const snapshot = await db.collection(collections.treatmentPlans)
      .where('clinicId', '==', clinicId)
      .where('status', 'in', ['accepted', 'in-progress'])
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const plans = [];
    const patientIds = new Set();

    snapshot.forEach(doc => {
      const plan = doc.data();
      plans.push(plan);
      patientIds.add(plan.patientId);
    });

    // Get patient details
    const patientMap = {};
    if (patientIds.size > 0) {
      for (const id of patientIds) {
        const patientDoc = await db.collection(collections.patients).doc(id).get();
        if (patientDoc.exists) {
          const p = patientDoc.data();
          patientMap[id] = { name: p.name, phone: p.phone };
        }
      }
    }

    const enrichedPlans = plans.map(plan => ({
      ...plan,
      patient: patientMap[plan.patientId] || null,
      pendingTreatments: plan.treatments.filter(t => t.status !== 'completed').length,
      completedTreatments: plan.treatments.filter(t => t.status === 'completed').length
    }));

    res.json({
      success: true,
      incompletePlans: enrichedPlans
    });
  } catch (error) {
    console.error('Get incomplete plans error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch incomplete plans' });
  }
});

module.exports = router;
