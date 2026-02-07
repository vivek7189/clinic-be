const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { notifyLabWorkUpdated } = require('../services/pusherService');

// Get lab work orders
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { status, patientId, labId, limit = 50 } = req.query;
    const db = getDb();

    let query = db.collection(collections.labWork)
      .where('clinicId', '==', clinicId);

    if (status) {
      query = query.where('status', '==', status);
    }

    if (patientId) {
      query = query.where('patientId', '==', patientId);
    }

    if (labId) {
      query = query.where('labId', '==', labId);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const labWork = [];
    snapshot.forEach(doc => {
      labWork.push(doc.data());
    });

    res.json({
      success: true,
      labWork
    });
  } catch (error) {
    console.error('Get lab work error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch lab work' });
  }
});

// Get single lab work order
router.get('/:clinicId/:labWorkId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, labWorkId } = req.params;
    const db = getDb();

    const labWorkDoc = await db.collection(collections.labWork).doc(labWorkId).get();

    if (!labWorkDoc.exists) {
      return res.status(404).json({ success: false, error: 'Lab work not found' });
    }

    const labWork = labWorkDoc.data();

    if (labWork.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get patient details
    const patientDoc = await db.collection(collections.patients).doc(labWork.patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    res.json({
      success: true,
      labWork: {
        ...labWork,
        patient: patient ? { name: patient.name, phone: patient.phone } : null
      }
    });
  } catch (error) {
    console.error('Get lab work error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch lab work' });
  }
});

// Create lab work order
router.post('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientId, labId, labName, type, teeth, shade,
      notes, cost, expectedDate, priority
    } = req.body;

    if (!patientId || !type) {
      return res.status(400).json({
        success: false,
        error: 'Patient ID and work type required'
      });
    }

    const db = getDb();
    const labWorkId = uuidv4();

    // Get patient info
    const patientDoc = await db.collection(collections.patients).doc(patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    const labWork = {
      id: labWorkId,
      clinicId,
      patientId,
      patientName: patient?.name || '',
      labId: labId || null,
      labName: labName || '',
      type,
      teeth: teeth || [],
      shade: shade || '',
      notes: notes || '',
      status: 'pending',
      cost: cost || 0,
      sentDate: null,
      expectedDate: expectedDate || null,
      receivedDate: null,
      priority: priority || 'normal',
      files: [],
      history: [{
        status: 'pending',
        date: new Date().toISOString(),
        by: req.user.uid,
        note: 'Order created'
      }],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.labWork).doc(labWorkId).set(labWork);

    res.status(201).json({
      success: true,
      labWork: {
        ...labWork,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create lab work error:', error);
    res.status(500).json({ success: false, error: 'Failed to create lab work' });
  }
});

// Update lab work status
router.patch('/:clinicId/:labWorkId/status', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, labWorkId } = req.params;
    const { status, note } = req.body;
    const db = getDb();

    const validStatuses = ['pending', 'sent', 'in-progress', 'ready', 'received', 'delivered', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status'
      });
    }

    const labWorkDoc = await db.collection(collections.labWork).doc(labWorkId).get();

    if (!labWorkDoc.exists) {
      return res.status(404).json({ success: false, error: 'Lab work not found' });
    }

    const labWork = labWorkDoc.data();

    if (labWork.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const historyEntry = {
      status,
      date: new Date().toISOString(),
      by: req.user.uid,
      note: note || ''
    };

    const updateData = {
      status,
      history: FieldValue.arrayUnion(historyEntry),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: req.user.uid
    };

    if (status === 'sent') {
      updateData.sentDate = new Date().toISOString();
    } else if (status === 'received') {
      updateData.receivedDate = new Date().toISOString();
    }

    await labWorkDoc.ref.update(updateData);

    // Notify
    notifyLabWorkUpdated(clinicId, {
      id: labWorkId,
      patientId: labWork.patientId,
      status,
      type: labWork.type
    });

    res.json({
      success: true,
      message: `Status updated to ${status}`
    });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ success: false, error: 'Failed to update status' });
  }
});

// Update lab work details
router.patch('/:clinicId/:labWorkId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, labWorkId } = req.params;
    const updates = req.body;
    const db = getDb();

    const labWorkDoc = await db.collection(collections.labWork).doc(labWorkId).get();

    if (!labWorkDoc.exists) {
      return res.status(404).json({ success: false, error: 'Lab work not found' });
    }

    if (labWorkDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;
    delete updates.history;

    await labWorkDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Lab work updated'
    });
  } catch (error) {
    console.error('Update lab work error:', error);
    res.status(500).json({ success: false, error: 'Failed to update lab work' });
  }
});

// Add file to lab work
router.post('/:clinicId/:labWorkId/files', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, labWorkId } = req.params;
    const { fileUrl, fileName, fileType } = req.body;
    const db = getDb();

    const labWorkDoc = await db.collection(collections.labWork).doc(labWorkId).get();

    if (!labWorkDoc.exists) {
      return res.status(404).json({ success: false, error: 'Lab work not found' });
    }

    if (labWorkDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const file = {
      id: uuidv4(),
      url: fileUrl,
      name: fileName || 'file',
      type: fileType || 'other',
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.user.uid
    };

    await labWorkDoc.ref.update({
      files: FieldValue.arrayUnion(file),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      file
    });
  } catch (error) {
    console.error('Add file error:', error);
    res.status(500).json({ success: false, error: 'Failed to add file' });
  }
});

// Get lab work summary
router.get('/:clinicId/summary/status', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.labWork)
      .where('clinicId', '==', clinicId)
      .get();

    const summary = {
      pending: 0,
      sent: 0,
      inProgress: 0,
      ready: 0,
      received: 0,
      total: 0
    };

    snapshot.forEach(doc => {
      const status = doc.data().status;
      summary.total++;
      if (status === 'pending') summary.pending++;
      else if (status === 'sent') summary.sent++;
      else if (status === 'in-progress') summary.inProgress++;
      else if (status === 'ready') summary.ready++;
      else if (status === 'received') summary.received++;
    });

    res.json({
      success: true,
      summary
    });
  } catch (error) {
    console.error('Get summary error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch summary' });
  }
});

// Get lab work types
router.get('/:clinicId/types/list', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const labWorkTypes = [
      { id: 'crown', name: 'Crown', category: 'prosthetics' },
      { id: 'bridge', name: 'Bridge', category: 'prosthetics' },
      { id: 'denture-complete', name: 'Complete Denture', category: 'prosthetics' },
      { id: 'denture-partial', name: 'Partial Denture', category: 'prosthetics' },
      { id: 'implant-crown', name: 'Implant Crown', category: 'implants' },
      { id: 'implant-abutment', name: 'Custom Abutment', category: 'implants' },
      { id: 'veneer', name: 'Veneer', category: 'cosmetic' },
      { id: 'inlay-onlay', name: 'Inlay/Onlay', category: 'restorations' },
      { id: 'night-guard', name: 'Night Guard', category: 'appliances' },
      { id: 'retainer', name: 'Retainer', category: 'orthodontics' },
      { id: 'aligner', name: 'Clear Aligner', category: 'orthodontics' },
      { id: 'surgical-guide', name: 'Surgical Guide', category: 'implants' },
      { id: 'model', name: 'Study Model', category: 'diagnostic' },
      { id: 'other', name: 'Other', category: 'other' }
    ];

    res.json({
      success: true,
      types: labWorkTypes
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch types' });
  }
});

module.exports = router;
