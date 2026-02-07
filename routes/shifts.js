const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess, requireRole } = require('../middleware/auth');

// Shift status types
const SHIFT_STATUS = {
  OPEN: 'open',           // Unassigned, available for pickup
  ASSIGNED: 'assigned',   // Assigned to staff
  CONFIRMED: 'confirmed', // Staff confirmed
  COMPLETED: 'completed', // Shift finished
  CANCELLED: 'cancelled'
};

// Time-off status
const TIMEOFF_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  DENIED: 'denied'
};

// ==================== SHIFTS ====================

// Get shifts for a week
router.get('/:clinicId/week', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate, staffId, department } = req.query;
    const db = getDb();

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'Start and end date required'
      });
    }

    let query = db.collection(collections.shifts || 'shifts')
      .where('clinicId', '==', clinicId)
      .where('date', '>=', startDate)
      .where('date', '<=', endDate);

    const snapshot = await query.orderBy('date').orderBy('startTime').get();

    let shifts = [];
    snapshot.forEach(doc => {
      shifts.push({ id: doc.id, ...doc.data() });
    });

    // Apply additional filters
    if (staffId) {
      shifts = shifts.filter(s => s.staffId === staffId || s.status === SHIFT_STATUS.OPEN);
    }

    if (department) {
      shifts = shifts.filter(s => s.department === department);
    }

    res.json({ success: true, shifts });
  } catch (error) {
    console.error('Get shifts error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch shifts' });
  }
});

// Get single shift
router.get('/:clinicId/shift/:shiftId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const db = getDb();

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    const shift = { id: shiftDoc.id, ...shiftDoc.data() };

    if (shift.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    res.json({ success: true, shift });
  } catch (error) {
    console.error('Get shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch shift' });
  }
});

// Create shift
router.post('/:clinicId/shift', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      staffId,
      staffName,
      date,
      startTime,
      endTime,
      department,
      role,
      notes,
      color,
      isRecurring,
      recurringPattern
    } = req.body;
    const db = getDb();

    if (!date || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        error: 'Date, start time, and end time required'
      });
    }

    const shiftId = uuidv4();

    // Calculate duration in hours
    const start = new Date(`${date}T${startTime}`);
    const end = new Date(`${date}T${endTime}`);
    const durationHours = (end - start) / (1000 * 60 * 60);

    const shift = {
      id: shiftId,
      clinicId,
      staffId: staffId || null,
      staffName: staffName || null,
      date,
      startTime,
      endTime,
      durationHours,
      department: department || 'general',
      role: role || null,
      notes: notes || '',
      color: color || '#3b82f6',
      status: staffId ? SHIFT_STATUS.ASSIGNED : SHIFT_STATUS.OPEN,
      isRecurring: isRecurring || false,
      recurringPattern: recurringPattern || null,
      confirmedAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.shifts || 'shifts').doc(shiftId).set(shift);

    // If recurring, create future shifts
    if (isRecurring && recurringPattern) {
      await createRecurringShifts(db, shift, recurringPattern, clinicId, req.user.uid);
    }

    res.status(201).json({ success: true, shift });
  } catch (error) {
    console.error('Create shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to create shift' });
  }
});

// Bulk create shifts (for templates)
router.post('/:clinicId/shifts/bulk', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { shifts } = req.body;
    const db = getDb();

    if (!shifts || !Array.isArray(shifts) || shifts.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Shifts array required'
      });
    }

    const batch = db.batch();
    const createdShifts = [];

    for (const shiftData of shifts) {
      const shiftId = uuidv4();
      const start = new Date(`${shiftData.date}T${shiftData.startTime}`);
      const end = new Date(`${shiftData.date}T${shiftData.endTime}`);
      const durationHours = (end - start) / (1000 * 60 * 60);

      const shift = {
        id: shiftId,
        clinicId,
        staffId: shiftData.staffId || null,
        staffName: shiftData.staffName || null,
        date: shiftData.date,
        startTime: shiftData.startTime,
        endTime: shiftData.endTime,
        durationHours,
        department: shiftData.department || 'general',
        role: shiftData.role || null,
        notes: shiftData.notes || '',
        color: shiftData.color || '#3b82f6',
        status: shiftData.staffId ? SHIFT_STATUS.ASSIGNED : SHIFT_STATUS.OPEN,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid
      };

      batch.set(db.collection(collections.shifts || 'shifts').doc(shiftId), shift);
      createdShifts.push(shift);
    }

    await batch.commit();

    res.status(201).json({ success: true, shifts: createdShifts, count: createdShifts.length });
  } catch (error) {
    console.error('Bulk create shifts error:', error);
    res.status(500).json({ success: false, error: 'Failed to create shifts' });
  }
});

// Update shift
router.patch('/:clinicId/shift/:shiftId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const updates = req.body;
    const db = getDb();

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    if (shiftDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Recalculate duration if times changed
    if (updates.startTime || updates.endTime || updates.date) {
      const currentData = shiftDoc.data();
      const date = updates.date || currentData.date;
      const startTime = updates.startTime || currentData.startTime;
      const endTime = updates.endTime || currentData.endTime;

      const start = new Date(`${date}T${startTime}`);
      const end = new Date(`${date}T${endTime}`);
      updates.durationHours = (end - start) / (1000 * 60 * 60);
    }

    // Update status if staff assigned/unassigned
    if (updates.staffId !== undefined) {
      updates.status = updates.staffId ? SHIFT_STATUS.ASSIGNED : SHIFT_STATUS.OPEN;
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await shiftDoc.ref.update(updates);

    res.json({ success: true, message: 'Shift updated' });
  } catch (error) {
    console.error('Update shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to update shift' });
  }
});

// Delete shift
router.delete('/:clinicId/shift/:shiftId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const db = getDb();

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    if (shiftDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await shiftDoc.ref.delete();

    res.json({ success: true, message: 'Shift deleted' });
  } catch (error) {
    console.error('Delete shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete shift' });
  }
});

// Assign shift to staff
router.post('/:clinicId/shift/:shiftId/assign', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const { staffId, staffName } = req.body;
    const db = getDb();

    if (!staffId) {
      return res.status(400).json({ success: false, error: 'Staff ID required' });
    }

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    if (shiftDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await shiftDoc.ref.update({
      staffId,
      staffName: staffName || null,
      status: SHIFT_STATUS.ASSIGNED,
      assignedAt: FieldValue.serverTimestamp(),
      assignedBy: req.user.uid,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: 'Shift assigned' });
  } catch (error) {
    console.error('Assign shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to assign shift' });
  }
});

// Unassign shift
router.post('/:clinicId/shift/:shiftId/unassign', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const db = getDb();

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    if (shiftDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await shiftDoc.ref.update({
      staffId: null,
      staffName: null,
      status: SHIFT_STATUS.OPEN,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: 'Shift unassigned' });
  } catch (error) {
    console.error('Unassign shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to unassign shift' });
  }
});

// Staff confirms shift
router.post('/:clinicId/shift/:shiftId/confirm', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const db = getDb();

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    const shiftData = shiftDoc.data();

    if (shiftData.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    if (shiftData.staffId !== req.user.uid) {
      return res.status(403).json({ success: false, error: 'Not your shift' });
    }

    await shiftDoc.ref.update({
      status: SHIFT_STATUS.CONFIRMED,
      confirmedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: 'Shift confirmed' });
  } catch (error) {
    console.error('Confirm shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to confirm shift' });
  }
});

// Staff picks up open shift
router.post('/:clinicId/shift/:shiftId/pickup', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, shiftId } = req.params;
    const db = getDb();

    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();

    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    const shiftData = shiftDoc.data();

    if (shiftData.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    if (shiftData.status !== SHIFT_STATUS.OPEN) {
      return res.status(400).json({ success: false, error: 'Shift not available' });
    }

    // Get staff info
    const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();
    const staffName = staffDoc.exists ? staffDoc.data().name : null;

    await shiftDoc.ref.update({
      staffId: req.user.uid,
      staffName,
      status: SHIFT_STATUS.ASSIGNED,
      pickedUpAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: 'Shift picked up' });
  } catch (error) {
    console.error('Pickup shift error:', error);
    res.status(500).json({ success: false, error: 'Failed to pick up shift' });
  }
});

// ==================== SHIFT TEMPLATES ====================

// Get shift templates
router.get('/:clinicId/templates', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.shiftTemplates || 'shiftTemplates')
      .where('clinicId', '==', clinicId)
      .orderBy('name')
      .get();

    const templates = [];
    snapshot.forEach(doc => {
      templates.push({ id: doc.id, ...doc.data() });
    });

    res.json({ success: true, templates });
  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch templates' });
  }
});

// Create shift template
router.post('/:clinicId/template', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { name, description, shifts } = req.body;
    const db = getDb();

    if (!name || !shifts || !Array.isArray(shifts)) {
      return res.status(400).json({
        success: false,
        error: 'Name and shifts array required'
      });
    }

    const templateId = uuidv4();

    const template = {
      id: templateId,
      clinicId,
      name,
      description: description || '',
      shifts, // Array of { dayOfWeek (0-6), startTime, endTime, role, department }
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.shiftTemplates || 'shiftTemplates').doc(templateId).set(template);

    res.status(201).json({ success: true, template });
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ success: false, error: 'Failed to create template' });
  }
});

// Apply template to week
router.post('/:clinicId/template/:templateId/apply', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, templateId } = req.params;
    const { weekStartDate, staffAssignments } = req.body;
    const db = getDb();

    if (!weekStartDate) {
      return res.status(400).json({ success: false, error: 'Week start date required' });
    }

    const templateDoc = await db.collection(collections.shiftTemplates || 'shiftTemplates').doc(templateId).get();

    if (!templateDoc.exists) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    const template = templateDoc.data();
    const batch = db.batch();
    const createdShifts = [];

    // Create shifts for each day based on template
    for (const templateShift of template.shifts) {
      const shiftDate = new Date(weekStartDate);
      shiftDate.setDate(shiftDate.getDate() + templateShift.dayOfWeek);
      const dateStr = shiftDate.toISOString().split('T')[0];

      // Check if staff assigned for this template shift
      const assignment = staffAssignments?.[`${templateShift.dayOfWeek}-${templateShift.startTime}`];

      const shiftId = uuidv4();
      const start = new Date(`${dateStr}T${templateShift.startTime}`);
      const end = new Date(`${dateStr}T${templateShift.endTime}`);
      const durationHours = (end - start) / (1000 * 60 * 60);

      const shift = {
        id: shiftId,
        clinicId,
        staffId: assignment?.staffId || null,
        staffName: assignment?.staffName || null,
        date: dateStr,
        startTime: templateShift.startTime,
        endTime: templateShift.endTime,
        durationHours,
        department: templateShift.department || 'general',
        role: templateShift.role || null,
        notes: '',
        color: templateShift.color || '#3b82f6',
        status: assignment?.staffId ? SHIFT_STATUS.ASSIGNED : SHIFT_STATUS.OPEN,
        templateId,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid
      };

      batch.set(db.collection(collections.shifts || 'shifts').doc(shiftId), shift);
      createdShifts.push(shift);
    }

    await batch.commit();

    res.json({ success: true, shifts: createdShifts, count: createdShifts.length });
  } catch (error) {
    console.error('Apply template error:', error);
    res.status(500).json({ success: false, error: 'Failed to apply template' });
  }
});

// Delete template
router.delete('/:clinicId/template/:templateId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, templateId } = req.params;
    const db = getDb();

    const templateDoc = await db.collection(collections.shiftTemplates || 'shiftTemplates').doc(templateId).get();

    if (!templateDoc.exists) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    if (templateDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await templateDoc.ref.delete();

    res.json({ success: true, message: 'Template deleted' });
  } catch (error) {
    console.error('Delete template error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete template' });
  }
});

// ==================== STAFF AVAILABILITY ====================

// Get staff availability
router.get('/:clinicId/availability', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { staffId, weekStartDate } = req.query;
    const db = getDb();

    let query = db.collection(collections.staffAvailability || 'staffAvailability')
      .where('clinicId', '==', clinicId);

    if (staffId) {
      query = query.where('staffId', '==', staffId);
    }

    const snapshot = await query.get();

    const availability = [];
    snapshot.forEach(doc => {
      availability.push({ id: doc.id, ...doc.data() });
    });

    res.json({ success: true, availability });
  } catch (error) {
    console.error('Get availability error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch availability' });
  }
});

// Set staff availability (recurring weekly)
router.post('/:clinicId/availability', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { staffId, weeklyAvailability } = req.body;
    const db = getDb();

    // weeklyAvailability: { 0: [{start: '09:00', end: '17:00'}], 1: [...], ... }
    if (!staffId || !weeklyAvailability) {
      return res.status(400).json({
        success: false,
        error: 'Staff ID and weekly availability required'
      });
    }

    // Check if availability already exists
    const existingSnap = await db.collection(collections.staffAvailability || 'staffAvailability')
      .where('clinicId', '==', clinicId)
      .where('staffId', '==', staffId)
      .where('type', '==', 'recurring')
      .limit(1)
      .get();

    if (!existingSnap.empty) {
      // Update existing
      await existingSnap.docs[0].ref.update({
        weeklyAvailability,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: req.user.uid
      });
    } else {
      // Create new
      const availId = uuidv4();
      await db.collection(collections.staffAvailability || 'staffAvailability').doc(availId).set({
        id: availId,
        clinicId,
        staffId,
        type: 'recurring',
        weeklyAvailability,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid
      });
    }

    res.json({ success: true, message: 'Availability saved' });
  } catch (error) {
    console.error('Set availability error:', error);
    res.status(500).json({ success: false, error: 'Failed to set availability' });
  }
});

// ==================== TIME-OFF REQUESTS ====================

// Get time-off requests
router.get('/:clinicId/timeoff', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { staffId, status, startDate, endDate } = req.query;
    const db = getDb();

    let query = db.collection(collections.timeOffRequests || 'timeOffRequests')
      .where('clinicId', '==', clinicId);

    if (staffId) {
      query = query.where('staffId', '==', staffId);
    }

    if (status) {
      query = query.where('status', '==', status);
    }

    const snapshot = await query.orderBy('startDate', 'desc').get();

    let requests = [];
    snapshot.forEach(doc => {
      requests.push({ id: doc.id, ...doc.data() });
    });

    // Filter by date range if provided
    if (startDate && endDate) {
      requests = requests.filter(r =>
        r.startDate <= endDate && r.endDate >= startDate
      );
    }

    res.json({ success: true, requests });
  } catch (error) {
    console.error('Get time-off error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch time-off requests' });
  }
});

// Create time-off request
router.post('/:clinicId/timeoff', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate, reason, type } = req.body;
    const db = getDb();

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'Start and end date required'
      });
    }

    // Get staff info
    const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();
    const staffName = staffDoc.exists ? staffDoc.data().name : null;

    const requestId = uuidv4();

    const timeOffRequest = {
      id: requestId,
      clinicId,
      staffId: req.user.uid,
      staffName,
      startDate,
      endDate,
      reason: reason || '',
      type: type || 'personal', // personal, sick, vacation
      status: TIMEOFF_STATUS.PENDING,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await db.collection(collections.timeOffRequests || 'timeOffRequests').doc(requestId).set(timeOffRequest);

    res.status(201).json({ success: true, request: timeOffRequest });
  } catch (error) {
    console.error('Create time-off error:', error);
    res.status(500).json({ success: false, error: 'Failed to create time-off request' });
  }
});

// Approve/deny time-off request
router.patch('/:clinicId/timeoff/:requestId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, requestId } = req.params;
    const { status, managerNotes } = req.body;
    const db = getDb();

    if (!status || ![TIMEOFF_STATUS.APPROVED, TIMEOFF_STATUS.DENIED].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Valid status required (approved/denied)'
      });
    }

    const requestDoc = await db.collection(collections.timeOffRequests || 'timeOffRequests').doc(requestId).get();

    if (!requestDoc.exists) {
      return res.status(404).json({ success: false, error: 'Request not found' });
    }

    if (requestDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await requestDoc.ref.update({
      status,
      managerNotes: managerNotes || null,
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedBy: req.user.uid,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: `Time-off ${status}` });
  } catch (error) {
    console.error('Update time-off error:', error);
    res.status(500).json({ success: false, error: 'Failed to update time-off request' });
  }
});

// Delete time-off request (only pending, by requester)
router.delete('/:clinicId/timeoff/:requestId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, requestId } = req.params;
    const db = getDb();

    const requestDoc = await db.collection(collections.timeOffRequests || 'timeOffRequests').doc(requestId).get();

    if (!requestDoc.exists) {
      return res.status(404).json({ success: false, error: 'Request not found' });
    }

    const requestData = requestDoc.data();

    if (requestData.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Only requester can delete, and only if pending
    if (requestData.staffId !== req.user.uid) {
      return res.status(403).json({ success: false, error: 'Not your request' });
    }

    if (requestData.status !== TIMEOFF_STATUS.PENDING) {
      return res.status(400).json({ success: false, error: 'Can only delete pending requests' });
    }

    await requestDoc.ref.delete();

    res.json({ success: true, message: 'Request deleted' });
  } catch (error) {
    console.error('Delete time-off error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete time-off request' });
  }
});

// ==================== SHIFT SWAP REQUESTS ====================

// Get shift swap requests
router.get('/:clinicId/swaps', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { staffId, status } = req.query;
    const db = getDb();

    let query = db.collection(collections.shiftSwaps || 'shiftSwaps')
      .where('clinicId', '==', clinicId);

    if (status) {
      query = query.where('status', '==', status);
    }

    const snapshot = await query.orderBy('createdAt', 'desc').get();

    let swaps = [];
    snapshot.forEach(doc => {
      swaps.push({ id: doc.id, ...doc.data() });
    });

    // Filter by staff involvement
    if (staffId) {
      swaps = swaps.filter(s =>
        s.requesterId === staffId || s.targetStaffId === staffId
      );
    }

    res.json({ success: true, swaps });
  } catch (error) {
    console.error('Get swaps error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch swap requests' });
  }
});

// Create shift swap request
router.post('/:clinicId/swap', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { shiftId, targetStaffId, targetShiftId, reason } = req.body;
    const db = getDb();

    if (!shiftId) {
      return res.status(400).json({
        success: false,
        error: 'Shift ID required'
      });
    }

    // Get requester's shift
    const shiftDoc = await db.collection(collections.shifts || 'shifts').doc(shiftId).get();
    if (!shiftDoc.exists) {
      return res.status(404).json({ success: false, error: 'Shift not found' });
    }

    const shift = shiftDoc.data();
    if (shift.staffId !== req.user.uid) {
      return res.status(403).json({ success: false, error: 'Not your shift' });
    }

    // Get staff info
    const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();
    const requesterName = staffDoc.exists ? staffDoc.data().name : null;

    // Get target staff name if provided
    let targetStaffName = null;
    if (targetStaffId) {
      const targetDoc = await db.collection(collections.staff).doc(targetStaffId).get();
      targetStaffName = targetDoc.exists ? targetDoc.data().name : null;
    }

    const swapId = uuidv4();

    const swapRequest = {
      id: swapId,
      clinicId,
      shiftId,
      shiftDate: shift.date,
      shiftTime: `${shift.startTime} - ${shift.endTime}`,
      requesterId: req.user.uid,
      requesterName,
      targetStaffId: targetStaffId || null,
      targetStaffName,
      targetShiftId: targetShiftId || null,
      reason: reason || '',
      status: 'pending', // pending, accepted, declined, approved, cancelled
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await db.collection(collections.shiftSwaps || 'shiftSwaps').doc(swapId).set(swapRequest);

    res.status(201).json({ success: true, swap: swapRequest });
  } catch (error) {
    console.error('Create swap error:', error);
    res.status(500).json({ success: false, error: 'Failed to create swap request' });
  }
});

// Respond to swap request (accept/decline by target staff)
router.post('/:clinicId/swap/:swapId/respond', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, swapId } = req.params;
    const { response } = req.body; // 'accept' or 'decline'
    const db = getDb();

    if (!['accept', 'decline'].includes(response)) {
      return res.status(400).json({
        success: false,
        error: 'Response must be accept or decline'
      });
    }

    const swapDoc = await db.collection(collections.shiftSwaps || 'shiftSwaps').doc(swapId).get();

    if (!swapDoc.exists) {
      return res.status(404).json({ success: false, error: 'Swap request not found' });
    }

    const swapData = swapDoc.data();

    if (swapData.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Must be target staff or open for anyone
    if (swapData.targetStaffId && swapData.targetStaffId !== req.user.uid) {
      return res.status(403).json({ success: false, error: 'Not the target staff' });
    }

    // Get responder info if accepting
    let responderName = null;
    if (response === 'accept') {
      const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();
      responderName = staffDoc.exists ? staffDoc.data().name : null;
    }

    await swapDoc.ref.update({
      status: response === 'accept' ? 'accepted' : 'declined',
      responderId: req.user.uid,
      responderName,
      respondedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: `Swap ${response}ed` });
  } catch (error) {
    console.error('Respond swap error:', error);
    res.status(500).json({ success: false, error: 'Failed to respond to swap' });
  }
});

// Approve swap (by manager) - executes the swap
router.post('/:clinicId/swap/:swapId/approve', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, swapId } = req.params;
    const db = getDb();

    const swapDoc = await db.collection(collections.shiftSwaps || 'shiftSwaps').doc(swapId).get();

    if (!swapDoc.exists) {
      return res.status(404).json({ success: false, error: 'Swap request not found' });
    }

    const swapData = swapDoc.data();

    if (swapData.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    if (swapData.status !== 'accepted') {
      return res.status(400).json({ success: false, error: 'Swap must be accepted first' });
    }

    const batch = db.batch();

    // Swap the shifts
    const shiftRef = db.collection(collections.shifts || 'shifts').doc(swapData.shiftId);
    batch.update(shiftRef, {
      staffId: swapData.responderId,
      staffName: swapData.responderName,
      updatedAt: FieldValue.serverTimestamp()
    });

    // If trading shifts, update the other shift too
    if (swapData.targetShiftId) {
      const targetShiftRef = db.collection(collections.shifts || 'shifts').doc(swapData.targetShiftId);
      batch.update(targetShiftRef, {
        staffId: swapData.requesterId,
        staffName: swapData.requesterName,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    // Update swap status
    batch.update(swapDoc.ref, {
      status: 'approved',
      approvedAt: FieldValue.serverTimestamp(),
      approvedBy: req.user.uid,
      updatedAt: FieldValue.serverTimestamp()
    });

    await batch.commit();

    res.json({ success: true, message: 'Swap approved and executed' });
  } catch (error) {
    console.error('Approve swap error:', error);
    res.status(500).json({ success: false, error: 'Failed to approve swap' });
  }
});

// ==================== SCHEDULE STATS ====================

// Get schedule statistics
router.get('/:clinicId/stats', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    // Get shifts for period
    let shiftQuery = db.collection(collections.shifts || 'shifts')
      .where('clinicId', '==', clinicId);

    if (startDate && endDate) {
      shiftQuery = shiftQuery.where('date', '>=', startDate).where('date', '<=', endDate);
    }

    const shiftSnapshot = await shiftQuery.get();

    let totalShifts = 0;
    let openShifts = 0;
    let totalHours = 0;
    const staffHours = {};
    const departmentHours = {};

    shiftSnapshot.forEach(doc => {
      const shift = doc.data();
      totalShifts++;

      if (shift.status === SHIFT_STATUS.OPEN) {
        openShifts++;
      }

      totalHours += shift.durationHours || 0;

      if (shift.staffId) {
        staffHours[shift.staffId] = (staffHours[shift.staffId] || 0) + (shift.durationHours || 0);
      }

      if (shift.department) {
        departmentHours[shift.department] = (departmentHours[shift.department] || 0) + (shift.durationHours || 0);
      }
    });

    // Get pending time-off requests
    const timeOffSnapshot = await db.collection(collections.timeOffRequests || 'timeOffRequests')
      .where('clinicId', '==', clinicId)
      .where('status', '==', TIMEOFF_STATUS.PENDING)
      .get();

    // Get pending swap requests
    const swapSnapshot = await db.collection(collections.shiftSwaps || 'shiftSwaps')
      .where('clinicId', '==', clinicId)
      .where('status', '==', 'pending')
      .get();

    res.json({
      success: true,
      stats: {
        totalShifts,
        openShifts,
        assignedShifts: totalShifts - openShifts,
        totalHours: Math.round(totalHours * 10) / 10,
        pendingTimeOffRequests: timeOffSnapshot.size,
        pendingSwapRequests: swapSnapshot.size,
        staffHours,
        departmentHours
      }
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch stats' });
  }
});

// Copy week schedule
router.post('/:clinicId/copy-week', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { sourceStartDate, targetStartDate } = req.body;
    const db = getDb();

    if (!sourceStartDate || !targetStartDate) {
      return res.status(400).json({
        success: false,
        error: 'Source and target start dates required'
      });
    }

    // Calculate end date (7 days)
    const sourceEnd = new Date(sourceStartDate);
    sourceEnd.setDate(sourceEnd.getDate() + 6);
    const sourceEndDate = sourceEnd.toISOString().split('T')[0];

    // Get source week shifts
    const snapshot = await db.collection(collections.shifts || 'shifts')
      .where('clinicId', '==', clinicId)
      .where('date', '>=', sourceStartDate)
      .where('date', '<=', sourceEndDate)
      .get();

    if (snapshot.empty) {
      return res.status(400).json({
        success: false,
        error: 'No shifts found in source week'
      });
    }

    const batch = db.batch();
    const createdShifts = [];

    snapshot.forEach(doc => {
      const sourceShift = doc.data();

      // Calculate new date
      const sourceDate = new Date(sourceShift.date);
      const sourceWeekStart = new Date(sourceStartDate);
      const dayOffset = Math.round((sourceDate - sourceWeekStart) / (1000 * 60 * 60 * 24));

      const newDate = new Date(targetStartDate);
      newDate.setDate(newDate.getDate() + dayOffset);
      const newDateStr = newDate.toISOString().split('T')[0];

      const shiftId = uuidv4();
      const newShift = {
        id: shiftId,
        clinicId,
        staffId: sourceShift.staffId,
        staffName: sourceShift.staffName,
        date: newDateStr,
        startTime: sourceShift.startTime,
        endTime: sourceShift.endTime,
        durationHours: sourceShift.durationHours,
        department: sourceShift.department,
        role: sourceShift.role,
        notes: '',
        color: sourceShift.color,
        status: sourceShift.staffId ? SHIFT_STATUS.ASSIGNED : SHIFT_STATUS.OPEN,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid,
        copiedFrom: doc.id
      };

      batch.set(db.collection(collections.shifts || 'shifts').doc(shiftId), newShift);
      createdShifts.push(newShift);
    });

    await batch.commit();

    res.json({
      success: true,
      message: `Copied ${createdShifts.length} shifts`,
      shifts: createdShifts
    });
  } catch (error) {
    console.error('Copy week error:', error);
    res.status(500).json({ success: false, error: 'Failed to copy week' });
  }
});

// Helper function to create recurring shifts
async function createRecurringShifts(db, baseShift, pattern, clinicId, userId) {
  const batch = db.batch();
  const { repeatType, repeatUntil, daysOfWeek } = pattern;
  // repeatType: 'daily', 'weekly', 'custom'
  // repeatUntil: date string
  // daysOfWeek: [0,1,2,3,4,5,6] for custom

  const startDate = new Date(baseShift.date);
  const endDate = new Date(repeatUntil || baseShift.date);
  endDate.setMonth(endDate.getMonth() + 3); // Max 3 months

  let currentDate = new Date(startDate);
  currentDate.setDate(currentDate.getDate() + 1); // Start from next day

  while (currentDate <= endDate) {
    let shouldCreate = false;

    if (repeatType === 'daily') {
      shouldCreate = true;
    } else if (repeatType === 'weekly') {
      shouldCreate = currentDate.getDay() === startDate.getDay();
    } else if (repeatType === 'custom' && daysOfWeek) {
      shouldCreate = daysOfWeek.includes(currentDate.getDay());
    }

    if (shouldCreate) {
      const shiftId = uuidv4();
      const dateStr = currentDate.toISOString().split('T')[0];

      const shift = {
        id: shiftId,
        clinicId,
        staffId: baseShift.staffId,
        staffName: baseShift.staffName,
        date: dateStr,
        startTime: baseShift.startTime,
        endTime: baseShift.endTime,
        durationHours: baseShift.durationHours,
        department: baseShift.department,
        role: baseShift.role,
        notes: '',
        color: baseShift.color,
        status: baseShift.staffId ? SHIFT_STATUS.ASSIGNED : SHIFT_STATUS.OPEN,
        isRecurring: true,
        recurringGroupId: baseShift.id,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: userId
      };

      batch.set(db.collection(collections.shifts || 'shifts').doc(shiftId), shift);
    }

    currentDate.setDate(currentDate.getDate() + 1);
  }

  await batch.commit();
}

module.exports = router;
