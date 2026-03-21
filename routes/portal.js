const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { getDb, collections } = require('../firebase');

// Patient JWT auth middleware
const authenticatePatient = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err || decoded.role !== 'patient') {
      return res.status(403).json({ success: false, error: 'Invalid or expired token' });
    }
    req.patient = decoded;
    next();
  });
};

// Verify patient param matches token
const requirePatientMatch = (req, res, next) => {
  if (req.params.patientId && req.params.patientId !== req.patient.patientId) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }
  next();
};

// Request OTP for patient login
router.post('/auth/request-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: 'Phone number required' });
    }

    const db = getDb();

    // Find patient by phone (across all clinics)
    const patientSnapshot = await db.collection(collections.patients)
      .where('phone', '==', phone)
      .limit(1)
      .get();

    if (patientSnapshot.empty) {
      return res.status(404).json({ success: false, error: 'No patient found with this phone number' });
    }

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await db.collection(collections.otpVerifications).doc(phone).set({
      phone,
      otp,
      type: 'patient_portal',
      expiresAt: expiresAt.toISOString(),
      attempts: 0,
      createdAt: new Date().toISOString(),
    });

    // In production, send OTP via SMS/WhatsApp
    // For now, log it (in dev) or send via WhatsApp service
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[PORTAL OTP] Phone: ${phone}, OTP: ${otp}`);
    }

    res.json({
      success: true,
      message: 'OTP sent successfully',
      // Only include in dev for testing
      ...(process.env.NODE_ENV !== 'production' && { otp }),
    });
  } catch (error) {
    console.error('Portal OTP request error:', error);
    res.status(500).json({ success: false, error: 'Failed to send OTP' });
  }
});

// Verify OTP and return patient JWT
router.post('/auth/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) {
      return res.status(400).json({ success: false, error: 'Phone and OTP required' });
    }

    const db = getDb();
    const otpDoc = await db.collection(collections.otpVerifications).doc(phone).get();

    if (!otpDoc.exists) {
      return res.status(400).json({ success: false, error: 'OTP not found. Please request a new one.' });
    }

    const otpData = otpDoc.data();

    if (new Date(otpData.expiresAt) < new Date()) {
      return res.status(400).json({ success: false, error: 'OTP expired. Please request a new one.' });
    }

    if (otpData.attempts >= 5) {
      return res.status(429).json({ success: false, error: 'Too many attempts. Please request a new OTP.' });
    }

    if (otpData.otp !== otp) {
      await otpDoc.ref.update({ attempts: (otpData.attempts || 0) + 1 });
      return res.status(400).json({ success: false, error: 'Invalid OTP' });
    }

    // OTP verified — find patient(s)
    const patientSnapshot = await db.collection(collections.patients)
      .where('phone', '==', phone)
      .get();

    const patients = [];
    patientSnapshot.forEach(doc => {
      const p = doc.data();
      patients.push({
        id: p.id,
        name: p.name,
        clinicId: p.clinicId,
        phone: p.phone,
      });
    });

    if (patients.length === 0) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    // Use first patient (or client can choose if multiple clinics)
    const patient = patients[0];
    const token = jwt.sign(
      { patientId: patient.id, phone, clinicId: patient.clinicId, role: 'patient' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Clean up OTP
    await otpDoc.ref.delete();

    res.json({
      success: true,
      token,
      patient: { id: patient.id, name: patient.name, phone },
      patients, // All clinic records for this phone
    });
  } catch (error) {
    console.error('Portal OTP verify error:', error);
    res.status(500).json({ success: false, error: 'Verification failed' });
  }
});

// Get patient records
router.get('/:patientId/records', authenticatePatient, requirePatientMatch, async (req, res) => {
  try {
    const { patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.clinicalRecords)
      .where('patientId', '==', patientId)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const records = [];
    snapshot.forEach(doc => {
      const r = doc.data();
      records.push({
        id: r.id,
        date: r.date,
        chiefComplaint: r.chiefComplaint,
        diagnosis: r.diagnosis,
        notes: r.notes,
        doctorName: r.doctorName,
        createdAt: r.createdAt,
      });
    });

    res.json({ success: true, records });
  } catch (error) {
    console.error('Get patient records error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch records' });
  }
});

// Get patient prescriptions
router.get('/:patientId/prescriptions', authenticatePatient, requirePatientMatch, async (req, res) => {
  try {
    const { patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.prescriptions)
      .where('patientId', '==', patientId)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const prescriptions = [];
    snapshot.forEach(doc => {
      const p = doc.data();
      prescriptions.push({
        id: p.id,
        date: p.date,
        doctorName: p.doctorName,
        medicines: p.medicines,
        advice: p.advice,
        diagnosis: p.diagnosis,
        followUpDate: p.followUpDate,
      });
    });

    res.json({ success: true, prescriptions });
  } catch (error) {
    console.error('Get patient prescriptions error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch prescriptions' });
  }
});

// Get patient appointments
router.get('/:patientId/appointments', authenticatePatient, requirePatientMatch, async (req, res) => {
  try {
    const { patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.appointments)
      .where('patientId', '==', patientId)
      .orderBy('date', 'desc')
      .limit(50)
      .get();

    const appointments = [];
    snapshot.forEach(doc => {
      const a = doc.data();
      appointments.push({
        id: a.id,
        date: a.date,
        time: a.time,
        type: a.type,
        status: a.status,
        doctorName: a.doctorName,
        notes: a.notes,
      });
    });

    res.json({ success: true, appointments });
  } catch (error) {
    console.error('Get patient appointments error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch appointments' });
  }
});

// Get patient invoices
router.get('/:patientId/invoices', authenticatePatient, requirePatientMatch, async (req, res) => {
  try {
    const { patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.invoices)
      .where('patientId', '==', patientId)
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();

    const invoices = [];
    snapshot.forEach(doc => {
      const inv = doc.data();
      invoices.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        date: inv.date,
        items: inv.items,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        status: inv.status,
      });
    });

    res.json({ success: true, invoices });
  } catch (error) {
    console.error('Get patient invoices error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch invoices' });
  }
});

module.exports = router;
