const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { searchMedicines, checkInteractions, MEDICINE_CATEGORIES } = require('../data/medicines');
const { auditLog } = require('../middleware/auditLog');

// Get prescriptions for a clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, limit = 50 } = req.query;
    const db = getDb();

    let query = db.collection(collections.prescriptions)
      .where('clinicId', '==', clinicId);

    if (patientId) {
      query = query.where('patientId', '==', patientId);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const prescriptions = [];
    snapshot.forEach(doc => {
      prescriptions.push(doc.data());
    });

    res.json({
      success: true,
      prescriptions
    });
  } catch (error) {
    console.error('Get prescriptions error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch prescriptions' });
  }
});

// Get single prescription
router.get('/:clinicId/:prescriptionId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, prescriptionId } = req.params;
    const db = getDb();

    const prescriptionDoc = await db.collection(collections.prescriptions).doc(prescriptionId).get();

    if (!prescriptionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Prescription not found' });
    }

    const prescription = prescriptionDoc.data();

    if (prescription.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get patient and doctor details
    const patientDoc = await db.collection(collections.patients).doc(prescription.patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    const doctorDoc = await db.collection(collections.doctors).doc(prescription.doctorId).get();
    const doctor = doctorDoc.exists ? doctorDoc.data() : null;

    res.json({
      success: true,
      prescription: {
        ...prescription,
        patient: patient ? { name: patient.name, phone: patient.phone, dob: patient.dob, gender: patient.gender } : null,
        doctor: doctor ? { name: doctor.name, qualification: doctor.qualification, registrationNo: doctor.registrationNo } : null
      }
    });
  } catch (error) {
    console.error('Get prescription error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch prescription' });
  }
});

// Create prescription
router.post('/:clinicId', authenticateToken, requireClinicAccess, auditLog('prescription_create'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientId, appointmentId, medicines, advice, followUpDate, templateId, diagnosis
    } = req.body;

    if (!patientId || !medicines || !Array.isArray(medicines) || medicines.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Patient ID and medicines array required'
      });
    }

    const db = getDb();
    const prescriptionId = uuidv4();

    // Format medicines
    const formattedMedicines = medicines.map((m, index) => ({
      id: uuidv4(),
      index,
      name: m.name,
      dosage: m.dosage || '',
      frequency: m.frequency || '',
      duration: m.duration || '',
      instructions: m.instructions || '',
      beforeAfterFood: m.beforeAfterFood || 'after'
    }));

    // Get doctor info
    const doctorDoc = await db.collection(collections.doctors)
      .where('userId', '==', req.user.uid)
      .limit(1)
      .get();

    let doctorId = req.user.uid;
    let doctorName = '';
    if (!doctorDoc.empty) {
      const doctor = doctorDoc.docs[0].data();
      doctorId = doctor.id;
      doctorName = doctor.name;
    }

    // Get patient info
    const patientDoc = await db.collection(collections.patients).doc(patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    const prescription = {
      id: prescriptionId,
      clinicId,
      patientId,
      patientName: patient?.name || '',
      doctorId,
      doctorName,
      appointmentId: appointmentId || null,
      date: new Date().toISOString().split('T')[0],
      medicines: formattedMedicines,
      diagnosis: diagnosis || [],
      advice: advice || '',
      followUpDate: followUpDate || null,
      templateId: templateId || null,
      printedAt: null,
      sharedAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.prescriptions).doc(prescriptionId).set(prescription);

    // Update clinical record if appointment provided
    if (appointmentId) {
      const recordSnapshot = await db.collection(collections.clinicalRecords)
        .where('appointmentId', '==', appointmentId)
        .limit(1)
        .get();

      if (!recordSnapshot.empty) {
        await recordSnapshot.docs[0].ref.update({
          prescriptionId,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }

    res.status(201).json({
      success: true,
      prescription: {
        ...prescription,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create prescription error:', error);
    res.status(500).json({ success: false, error: 'Failed to create prescription' });
  }
});

// Update prescription
router.patch('/:clinicId/:prescriptionId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, prescriptionId } = req.params;
    const updates = req.body;
    const db = getDb();

    const prescriptionDoc = await db.collection(collections.prescriptions).doc(prescriptionId).get();

    if (!prescriptionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Prescription not found' });
    }

    if (prescriptionDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await prescriptionDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Prescription updated'
    });
  } catch (error) {
    console.error('Update prescription error:', error);
    res.status(500).json({ success: false, error: 'Failed to update prescription' });
  }
});

// Mark prescription as printed
router.post('/:clinicId/:prescriptionId/print', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, prescriptionId } = req.params;
    const db = getDb();

    const prescriptionDoc = await db.collection(collections.prescriptions).doc(prescriptionId).get();

    if (!prescriptionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Prescription not found' });
    }

    if (prescriptionDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await prescriptionDoc.ref.update({
      printedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Marked as printed'
    });
  } catch (error) {
    console.error('Mark printed error:', error);
    res.status(500).json({ success: false, error: 'Failed to update' });
  }
});

// Mark prescription as shared (WhatsApp)
router.post('/:clinicId/:prescriptionId/share', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, prescriptionId } = req.params;
    const { method } = req.body;
    const db = getDb();

    const prescriptionDoc = await db.collection(collections.prescriptions).doc(prescriptionId).get();

    if (!prescriptionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Prescription not found' });
    }

    if (prescriptionDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await prescriptionDoc.ref.update({
      sharedAt: FieldValue.serverTimestamp(),
      sharedVia: method || 'whatsapp',
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Marked as shared'
    });
  } catch (error) {
    console.error('Mark shared error:', error);
    res.status(500).json({ success: false, error: 'Failed to update' });
  }
});

// Get prescription templates
router.get('/:clinicId/templates/list', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.templates)
      .where('clinicId', '==', clinicId)
      .where('type', '==', 'prescription')
      .orderBy('name')
      .get();

    const templates = [];
    snapshot.forEach(doc => {
      templates.push(doc.data());
    });

    res.json({
      success: true,
      templates
    });
  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch templates' });
  }
});

// Create prescription template
router.post('/:clinicId/templates', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { name, medicines, advice, diagnosis } = req.body;

    if (!name || !medicines) {
      return res.status(400).json({
        success: false,
        error: 'Template name and medicines required'
      });
    }

    const db = getDb();
    const templateId = uuidv4();

    const template = {
      id: templateId,
      clinicId,
      type: 'prescription',
      name,
      medicines,
      advice: advice || '',
      diagnosis: diagnosis || [],
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.templates).doc(templateId).set(template);

    res.status(201).json({
      success: true,
      template
    });
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ success: false, error: 'Failed to create template' });
  }
});

// Medicine database search (368+ medicines)
router.get('/:clinicId/medicines/search', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { query, category } = req.query;
    const results = searchMedicines(query, category);

    res.json({
      success: true,
      medicines: results
    });
  } catch (error) {
    console.error('Search medicines error:', error);
    res.status(500).json({ success: false, error: 'Search failed' });
  }
});

// Medicine categories
router.get('/:clinicId/medicines/categories', authenticateToken, requireClinicAccess, async (req, res) => {
  res.json({ success: true, categories: MEDICINE_CATEGORIES });
});

// Drug interaction check
router.post('/:clinicId/medicines/interactions', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { medicines } = req.body;
    if (!Array.isArray(medicines) || medicines.length < 2) {
      return res.json({ success: true, interactions: [] });
    }
    const interactions = checkInteractions(medicines);
    res.json({ success: true, interactions });
  } catch (error) {
    console.error('Check interactions error:', error);
    res.status(500).json({ success: false, error: 'Interaction check failed' });
  }
});

module.exports = router;
