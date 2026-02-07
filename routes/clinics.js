const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess, requireRole } = require('../middleware/auth');

// Get user's clinics
router.get('/', authenticateToken, async (req, res) => {
  try {
    const db = getDb();
    const clinics = [];

    if (req.user.clinics && req.user.clinics.length > 0) {
      // Owner with multiple clinics
      for (const clinicId of req.user.clinics) {
        const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
        if (clinicDoc.exists) {
          clinics.push(clinicDoc.data());
        }
      }
    } else if (req.user.clinicId) {
      // Staff member
      const clinicDoc = await db.collection(collections.clinics).doc(req.user.clinicId).get();
      if (clinicDoc.exists) {
        clinics.push(clinicDoc.data());
      }
    }

    res.json({
      success: true,
      clinics
    });
  } catch (error) {
    console.error('Get clinics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch clinics' });
  }
});

// Get single clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();

    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

    res.json({
      success: true,
      clinic: clinicDoc.data()
    });
  } catch (error) {
    console.error('Get clinic error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch clinic' });
  }
});

// Create new clinic (for multi-clinic support)
router.post('/', authenticateToken, requireRole('owner'), async (req, res) => {
  try {
    const { name, type, phone, email, address } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'Clinic name required'
      });
    }

    const db = getDb();
    const clinicId = uuidv4();

    const clinic = {
      id: clinicId,
      ownerId: req.user.uid,
      name,
      type: type || 'general',
      phone: phone || '',
      email: email || '',
      address: address || {},
      businessHours: {
        monday: { open: '09:00', close: '18:00', isOpen: true },
        tuesday: { open: '09:00', close: '18:00', isOpen: true },
        wednesday: { open: '09:00', close: '18:00', isOpen: true },
        thursday: { open: '09:00', close: '18:00', isOpen: true },
        friday: { open: '09:00', close: '18:00', isOpen: true },
        saturday: { open: '09:00', close: '14:00', isOpen: true },
        sunday: { open: '00:00', close: '00:00', isOpen: false }
      },
      specializations: [],
      subscription: 'trial',
      settings: {
        language: 'en',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        appointmentDuration: 30,
        reminderHours: 24
      },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await db.collection(collections.clinics).doc(clinicId).set(clinic);

    // Add clinic to user's clinics array
    await db.collection(collections.users).doc(req.user.uid).update({
      clinics: FieldValue.arrayUnion(clinicId),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.status(201).json({
      success: true,
      clinic: {
        ...clinic,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create clinic error:', error);
    res.status(500).json({ success: false, error: 'Failed to create clinic' });
  }
});

// Update clinic
router.patch('/:clinicId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const updates = req.body;
    const db = getDb();

    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();

    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();

    delete updates.id;
    delete updates.ownerId;
    delete updates.createdAt;

    await clinicDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Clinic updated'
    });
  } catch (error) {
    console.error('Update clinic error:', error);
    res.status(500).json({ success: false, error: 'Failed to update clinic' });
  }
});

// Update clinic settings
router.patch('/:clinicId/settings', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const settings = req.body;
    const db = getDb();

    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();

    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

    const currentSettings = clinicDoc.data().settings || {};

    await clinicDoc.ref.update({
      settings: { ...currentSettings, ...settings },
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Settings updated'
    });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
});

// Update business hours
router.patch('/:clinicId/hours', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { businessHours } = req.body;
    const db = getDb();

    await db.collection(collections.clinics).doc(clinicId).update({
      businessHours,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Business hours updated'
    });
  } catch (error) {
    console.error('Update hours error:', error);
    res.status(500).json({ success: false, error: 'Failed to update business hours' });
  }
});

// Get doctors for a clinic
router.get('/:clinicId/doctors', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.doctors)
      .where('clinicId', '==', clinicId)
      .where('isActive', '==', true)
      .get();

    const doctors = [];
    snapshot.forEach(doc => {
      doctors.push(doc.data());
    });

    res.json({
      success: true,
      doctors
    });
  } catch (error) {
    console.error('Get doctors error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch doctors' });
  }
});

// Add doctor to clinic
router.post('/:clinicId/doctors', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { name, email, phone, specialization, qualification, registrationNo, schedule } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'Doctor name required'
      });
    }

    const db = getDb();
    const doctorId = uuidv4();

    const doctor = {
      id: doctorId,
      clinicId,
      name,
      email: email || null,
      phone: phone || null,
      specialization: specialization || '',
      qualification: qualification || '',
      registrationNo: registrationNo || '',
      schedule: schedule || {},
      isActive: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await db.collection(collections.doctors).doc(doctorId).set(doctor);

    res.status(201).json({
      success: true,
      doctor: {
        ...doctor,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Add doctor error:', error);
    res.status(500).json({ success: false, error: 'Failed to add doctor' });
  }
});

// Update doctor
router.patch('/:clinicId/doctors/:doctorId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const updates = req.body;
    const db = getDb();

    const doctorDoc = await db.collection(collections.doctors).doc(doctorId).get();

    if (!doctorDoc.exists) {
      return res.status(404).json({ success: false, error: 'Doctor not found' });
    }

    if (doctorDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await doctorDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Doctor updated'
    });
  } catch (error) {
    console.error('Update doctor error:', error);
    res.status(500).json({ success: false, error: 'Failed to update doctor' });
  }
});

// Set default clinic for user
router.post('/default/:clinicId', authenticateToken, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    // Verify user has access to this clinic
    const hasAccess = req.user.clinics?.includes(clinicId) || req.user.clinicId === clinicId;

    if (!hasAccess) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await db.collection(collections.users).doc(req.user.uid).update({
      defaultClinic: clinicId,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Default clinic updated'
    });
  } catch (error) {
    console.error('Set default clinic error:', error);
    res.status(500).json({ success: false, error: 'Failed to set default clinic' });
  }
});

module.exports = router;
