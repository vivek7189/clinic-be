const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');

// Get clinical records for a patient
router.get('/:clinicId/patient/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { limit = 20 } = req.query;
    const db = getDb();

    const snapshot = await db.collection(collections.clinicalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .orderBy('date', 'desc')
      .limit(parseInt(limit))
      .get();

    const records = [];
    snapshot.forEach(doc => {
      records.push(doc.data());
    });

    res.json({
      success: true,
      records
    });
  } catch (error) {
    console.error('Get clinical records error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch records' });
  }
});

// Get single clinical record
router.get('/:clinicId/:recordId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, recordId } = req.params;
    const db = getDb();

    const recordDoc = await db.collection(collections.clinicalRecords).doc(recordId).get();

    if (!recordDoc.exists) {
      return res.status(404).json({ success: false, error: 'Record not found' });
    }

    const record = recordDoc.data();

    if (record.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    res.json({
      success: true,
      record
    });
  } catch (error) {
    console.error('Get clinical record error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch record' });
  }
});

// Create clinical record
router.post('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientId, appointmentId, date,
      chiefComplaint, symptoms, vitals, examination,
      diagnosis, dentalChart, images, notes, prescriptionId
    } = req.body;

    if (!patientId) {
      return res.status(400).json({
        success: false,
        error: 'Patient ID required'
      });
    }

    const db = getDb();
    const recordId = uuidv4();

    const record = {
      id: recordId,
      clinicId,
      patientId,
      doctorId: req.user.uid,
      appointmentId: appointmentId || null,
      date: date || new Date().toISOString().split('T')[0],
      chiefComplaint: chiefComplaint || '',
      symptoms: symptoms || [],
      vitals: vitals || {
        bloodPressure: '',
        pulse: '',
        temperature: '',
        weight: '',
        height: '',
        spo2: ''
      },
      examination: examination || '',
      diagnosis: diagnosis || [],
      dentalChart: dentalChart || null,
      images: images || [],
      notes: notes || '',
      prescriptionId: prescriptionId || null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.clinicalRecords).doc(recordId).set(record);

    // Update patient's last visit
    await db.collection(collections.patients).doc(patientId).update({
      lastVisit: record.date,
      updatedAt: FieldValue.serverTimestamp()
    });

    // Update appointment if provided
    if (appointmentId) {
      await db.collection(collections.appointments).doc(appointmentId).update({
        clinicalRecordId: recordId,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    res.status(201).json({
      success: true,
      record: {
        ...record,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create clinical record error:', error);
    res.status(500).json({ success: false, error: 'Failed to create record' });
  }
});

// Update clinical record
router.patch('/:clinicId/:recordId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, recordId } = req.params;
    const updates = req.body;
    const db = getDb();

    const recordDoc = await db.collection(collections.clinicalRecords).doc(recordId).get();

    if (!recordDoc.exists) {
      return res.status(404).json({ success: false, error: 'Record not found' });
    }

    if (recordDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await recordDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Record updated successfully'
    });
  } catch (error) {
    console.error('Update clinical record error:', error);
    res.status(500).json({ success: false, error: 'Failed to update record' });
  }
});

// Save dental chart
router.post('/:clinicId/dental-chart/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { dentalChart, recordId } = req.body;
    const db = getDb();

    if (recordId) {
      // Update existing record
      await db.collection(collections.clinicalRecords).doc(recordId).update({
        dentalChart,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: req.user.uid
      });
    } else {
      // Create new record with dental chart
      const newRecordId = uuidv4();
      await db.collection(collections.clinicalRecords).doc(newRecordId).set({
        id: newRecordId,
        clinicId,
        patientId,
        doctorId: req.user.uid,
        date: new Date().toISOString().split('T')[0],
        chiefComplaint: 'Dental examination',
        symptoms: [],
        vitals: {},
        examination: '',
        diagnosis: [],
        dentalChart,
        images: [],
        notes: '',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid
      });
    }

    res.json({
      success: true,
      message: 'Dental chart saved'
    });
  } catch (error) {
    console.error('Save dental chart error:', error);
    res.status(500).json({ success: false, error: 'Failed to save dental chart' });
  }
});

// Get latest dental chart for patient
router.get('/:clinicId/dental-chart/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.clinicalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('dentalChart', '!=', null)
      .orderBy('dentalChart')
      .orderBy('date', 'desc')
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.json({
        success: true,
        dentalChart: null
      });
    }

    const record = snapshot.docs[0].data();

    res.json({
      success: true,
      dentalChart: record.dentalChart,
      recordId: record.id,
      date: record.date
    });
  } catch (error) {
    console.error('Get dental chart error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch dental chart' });
  }
});

// Add diagnosis codes (ICD)
router.post('/:clinicId/:recordId/diagnosis', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, recordId } = req.params;
    const { diagnosis } = req.body;
    const db = getDb();

    const recordDoc = await db.collection(collections.clinicalRecords).doc(recordId).get();

    if (!recordDoc.exists) {
      return res.status(404).json({ success: false, error: 'Record not found' });
    }

    if (recordDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await recordDoc.ref.update({
      diagnosis: FieldValue.arrayUnion(...(Array.isArray(diagnosis) ? diagnosis : [diagnosis])),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Diagnosis added'
    });
  } catch (error) {
    console.error('Add diagnosis error:', error);
    res.status(500).json({ success: false, error: 'Failed to add diagnosis' });
  }
});

// Upload image to record
router.post('/:clinicId/:recordId/images', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, recordId } = req.params;
    const { imageUrl, imageType, description } = req.body;
    const db = getDb();

    const recordDoc = await db.collection(collections.clinicalRecords).doc(recordId).get();

    if (!recordDoc.exists) {
      return res.status(404).json({ success: false, error: 'Record not found' });
    }

    if (recordDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const image = {
      id: uuidv4(),
      url: imageUrl,
      type: imageType || 'general',
      description: description || '',
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.user.uid
    };

    await recordDoc.ref.update({
      images: FieldValue.arrayUnion(image),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      image
    });
  } catch (error) {
    console.error('Upload image error:', error);
    res.status(500).json({ success: false, error: 'Failed to upload image' });
  }
});

module.exports = router;
