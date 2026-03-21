const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const consentFormService = require('../services/clinicai/ConsentFormService');

// Generate consent form for a treatment plan
router.post('/:clinicId/treatments/:treatmentId/consent', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, treatmentId } = req.params;
    const { language = 'en' } = req.body;
    const db = getDb();

    // Fetch treatment plan
    const planDoc = await db.collection(collections.treatmentPlans).doc(treatmentId).get();
    if (!planDoc.exists) {
      return res.status(404).json({ success: false, error: 'Treatment plan not found' });
    }
    const plan = planDoc.data();

    // Fetch patient
    let patient = null;
    if (plan.patientId) {
      const patientDoc = await db.collection(collections.patients).doc(plan.patientId).get();
      if (patientDoc.exists) patient = patientDoc.data();
    }

    // Fetch clinic
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    // Generate consent form
    const consentForm = await consentFormService.generateConsentForm({
      treatmentPlan: plan,
      patient,
      language,
      clinic,
    });

    // Save to Firestore
    const consentId = uuidv4();
    await db.collection('consents').doc(consentId).set({
      id: consentId,
      clinicId,
      treatmentId,
      patientId: plan.patientId || null,
      patientName: patient?.name || plan.patientName || null,
      language,
      consentForm,
      status: 'generated',
      signedAt: null,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid,
    });

    res.json({
      success: true,
      consentId,
      consentForm,
    });
  } catch (error) {
    console.error('Generate consent error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate consent form' });
  }
});

// Get consents for a patient
router.get('/:clinicId/patients/:patientId/consents', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection('consents')
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const consents = [];
    snapshot.forEach(doc => consents.push(doc.data()));

    res.json({ success: true, consents });
  } catch (error) {
    console.error('Get consents error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch consents' });
  }
});

// Get available languages
router.get('/:clinicId/languages', authenticateToken, requireClinicAccess, (req, res) => {
  res.json({
    success: true,
    languages: [
      { code: 'en', name: 'English' },
      { code: 'hi', name: 'Hindi' },
      { code: 'mr', name: 'Marathi' },
      { code: 'ta', name: 'Tamil' },
      { code: 'te', name: 'Telugu' },
      { code: 'kn', name: 'Kannada' },
      { code: 'gu', name: 'Gujarati' },
      { code: 'bn', name: 'Bengali' },
    ],
  });
});

module.exports = router;
