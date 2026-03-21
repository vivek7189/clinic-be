const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { notifyNewPatient } = require('../services/pusherService');
const { auditLog } = require('../middleware/auditLog');

// Get all patients for a clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { search, limit = 50, offset = 0, sortBy = 'name', order = 'asc' } = req.query;
    const db = getDb();

    let query = db.collection(collections.patients)
      .where('clinicId', '==', clinicId);

    if (search) {
      // Search by name or phone - basic implementation
      // For production, consider using Algolia or Elasticsearch
      const searchUpper = search.toUpperCase();
      query = query.where('searchName', '>=', searchUpper)
        .where('searchName', '<=', searchUpper + '\uf8ff');
    }

    const snapshot = await query
      .orderBy(sortBy === 'name' ? 'searchName' : sortBy, order)
      .limit(parseInt(limit))
      .offset(parseInt(offset))
      .get();

    const patients = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      patients.push({
        id: data.id,
        name: data.name,
        phone: data.phone,
        email: data.email,
        gender: data.gender,
        dob: data.dob,
        lastVisit: data.lastVisit,
        nextAppointment: data.nextAppointment,
        totalRevenue: data.totalRevenue || 0,
        tags: data.tags || []
      });
    });

    // Get total count
    const countSnapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .count()
      .get();

    res.json({
      success: true,
      patients,
      total: countSnapshot.data().count,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    console.error('Get patients error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch patients' });
  }
});

// Get single patient
router.get('/:clinicId/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const patientDoc = await db.collection(collections.patients).doc(patientId).get();

    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    const patient = patientDoc.data();

    if (patient.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get visit history
    const visitsSnapshot = await db.collection(collections.clinicalRecords)
      .where('patientId', '==', patientId)
      .orderBy('date', 'desc')
      .limit(10)
      .get();

    const visitHistory = [];
    visitsSnapshot.forEach(doc => {
      visitHistory.push(doc.data());
    });

    // Get treatment plans
    const treatmentsSnapshot = await db.collection(collections.treatmentPlans)
      .where('patientId', '==', patientId)
      .orderBy('createdAt', 'desc')
      .limit(5)
      .get();

    const treatmentPlans = [];
    treatmentsSnapshot.forEach(doc => {
      treatmentPlans.push(doc.data());
    });

    res.json({
      success: true,
      patient: {
        ...patient,
        visitHistory,
        treatmentPlans
      }
    });
  } catch (error) {
    console.error('Get patient error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch patient' });
  }
});

// Create patient
router.post('/:clinicId', authenticateToken, requireClinicAccess, auditLog('patient_create'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      name, phone, email, dob, gender, address,
      bloodGroup, allergies, medicalHistory, emergencyContact,
      tags, notes
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({
        success: false,
        error: 'Name and phone are required'
      });
    }

    const db = getDb();
    const patientId = uuidv4();

    // Check for duplicate phone in same clinic
    const existingPatient = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('phone', '==', phone)
      .limit(1)
      .get();

    if (!existingPatient.empty) {
      return res.status(400).json({
        success: false,
        error: 'Patient with this phone already exists',
        existingPatient: existingPatient.docs[0].data()
      });
    }

    const patient = {
      id: patientId,
      clinicId,
      name,
      searchName: name.toUpperCase(),
      phone,
      email: email || null,
      dob: dob || null,
      gender: gender || null,
      address: address || {},
      bloodGroup: bloodGroup || null,
      allergies: allergies || [],
      medicalHistory: medicalHistory || [],
      emergencyContact: emergencyContact || {},
      visitHistory: [],
      treatmentPlans: [],
      totalRevenue: 0,
      lastVisit: null,
      nextAppointment: null,
      tags: tags || [],
      notes: notes || '',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.patients).doc(patientId).set(patient);

    // Notify via Pusher
    notifyNewPatient(clinicId, patient);

    res.status(201).json({
      success: true,
      patient: {
        ...patient,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create patient error:', error);
    res.status(500).json({ success: false, error: 'Failed to create patient' });
  }
});

// Update patient
router.patch('/:clinicId/:patientId', authenticateToken, requireClinicAccess, auditLog('patient_update'), async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const updates = req.body;
    const db = getDb();

    const patientDoc = await db.collection(collections.patients).doc(patientId).get();

    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    if (patientDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // If name is updated, update searchName
    if (updates.name) {
      updates.searchName = updates.name.toUpperCase();
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    // Remove fields that shouldn't be updated
    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await patientDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Patient updated successfully'
    });
  } catch (error) {
    console.error('Update patient error:', error);
    res.status(500).json({ success: false, error: 'Failed to update patient' });
  }
});

// Delete patient (soft delete)
router.delete('/:clinicId/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const patientDoc = await db.collection(collections.patients).doc(patientId).get();

    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    if (patientDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await patientDoc.ref.update({
      isDeleted: true,
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Patient deleted successfully'
    });
  } catch (error) {
    console.error('Delete patient error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete patient' });
  }
});

// Search patients (for autocomplete)
router.get('/:clinicId/search/:query', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, query } = req.params;
    const db = getDb();

    const searchUpper = query.toUpperCase();

    // Search by name
    const nameSearch = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('searchName', '>=', searchUpper)
      .where('searchName', '<=', searchUpper + '\uf8ff')
      .limit(10)
      .get();

    // Search by phone
    const phoneSearch = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('phone', '>=', query)
      .where('phone', '<=', query + '\uf8ff')
      .limit(10)
      .get();

    const results = new Map();

    nameSearch.forEach(doc => {
      results.set(doc.id, doc.data());
    });

    phoneSearch.forEach(doc => {
      results.set(doc.id, doc.data());
    });

    const patients = Array.from(results.values()).slice(0, 10).map(p => ({
      id: p.id,
      name: p.name,
      phone: p.phone,
      gender: p.gender,
      lastVisit: p.lastVisit
    }));

    res.json({
      success: true,
      patients
    });
  } catch (error) {
    console.error('Search patients error:', error);
    res.status(500).json({ success: false, error: 'Search failed' });
  }
});

// Bulk import patients
router.post('/:clinicId/bulk-import', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patients } = req.body;

    if (!Array.isArray(patients) || patients.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Patients array required'
      });
    }

    const db = getDb();
    const batch = db.batch();
    const imported = [];
    const skipped = [];

    for (const patientData of patients) {
      if (!patientData.name || !patientData.phone) {
        skipped.push({ ...patientData, reason: 'Missing name or phone' });
        continue;
      }

      // Check for duplicate
      const existing = await db.collection(collections.patients)
        .where('clinicId', '==', clinicId)
        .where('phone', '==', patientData.phone)
        .limit(1)
        .get();

      if (!existing.empty) {
        skipped.push({ ...patientData, reason: 'Phone already exists' });
        continue;
      }

      const patientId = uuidv4();
      const patient = {
        id: patientId,
        clinicId,
        name: patientData.name,
        searchName: patientData.name.toUpperCase(),
        phone: patientData.phone,
        email: patientData.email || null,
        dob: patientData.dob || null,
        gender: patientData.gender || null,
        address: patientData.address || {},
        bloodGroup: patientData.bloodGroup || null,
        allergies: patientData.allergies || [],
        medicalHistory: patientData.medicalHistory || [],
        emergencyContact: {},
        visitHistory: [],
        treatmentPlans: [],
        totalRevenue: 0,
        lastVisit: null,
        nextAppointment: null,
        tags: patientData.tags || [],
        notes: patientData.notes || '',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid,
        importedAt: FieldValue.serverTimestamp()
      };

      batch.set(db.collection(collections.patients).doc(patientId), patient);
      imported.push({ id: patientId, name: patient.name, phone: patient.phone });
    }

    await batch.commit();

    res.json({
      success: true,
      imported: imported.length,
      skipped: skipped.length,
      details: {
        imported,
        skipped
      }
    });
  } catch (error) {
    console.error('Bulk import error:', error);
    res.status(500).json({ success: false, error: 'Bulk import failed' });
  }
});

// Export patients as CSV
router.get('/:clinicId/export', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .orderBy('name')
      .get();

    const rows = [['Name', 'Phone', 'Email', 'Gender', 'DOB', 'Blood Group', 'Last Visit', 'Total Revenue']];
    snapshot.forEach(doc => {
      const p = doc.data();
      rows.push([
        `"${(p.name || '').replace(/"/g, '""')}"`,
        p.phone || '',
        p.email || '',
        p.gender || '',
        p.dob || '',
        p.bloodGroup || '',
        p.lastVisit || '',
        p.totalRevenue || 0,
      ]);
    });

    const csv = rows.map(r => r.join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="patients-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('Export patients error:', error);
    res.status(500).json({ success: false, error: 'Failed to export patients' });
  }
});

module.exports = router;
