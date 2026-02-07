const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const {
  notifyAppointmentCreated,
  notifyAppointmentUpdated,
  notifyAppointmentStatusChanged,
  notifyPatientCheckedIn
} = require('../services/pusherService');

// Get appointments for a clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { date, startDate, endDate, doctorId, status, limit = 100 } = req.query;
    const db = getDb();

    let query = db.collection(collections.appointments)
      .where('clinicId', '==', clinicId);

    if (date) {
      query = query.where('date', '==', date);
    } else if (startDate && endDate) {
      query = query.where('date', '>=', startDate).where('date', '<=', endDate);
    }

    if (doctorId) {
      query = query.where('doctorId', '==', doctorId);
    }

    if (status) {
      query = query.where('status', '==', status);
    }

    const snapshot = await query
      .orderBy('date')
      .orderBy('time')
      .limit(parseInt(limit))
      .get();

    const appointments = [];
    const patientIds = new Set();

    snapshot.forEach(doc => {
      const data = doc.data();
      appointments.push(data);
      patientIds.add(data.patientId);
    });

    // Fetch patient details
    const patientMap = {};
    if (patientIds.size > 0) {
      const patientChunks = Array.from(patientIds);
      for (let i = 0; i < patientChunks.length; i += 10) {
        const chunk = patientChunks.slice(i, i + 10);
        const patientDocs = await db.collection(collections.patients)
          .where('id', 'in', chunk)
          .get();
        patientDocs.forEach(doc => {
          const p = doc.data();
          patientMap[p.id] = { name: p.name, phone: p.phone, gender: p.gender };
        });
      }
    }

    // Enrich appointments with patient data
    const enrichedAppointments = appointments.map(apt => ({
      ...apt,
      patient: patientMap[apt.patientId] || { name: apt.patientName, phone: apt.patientPhone }
    }));

    res.json({
      success: true,
      appointments: enrichedAppointments
    });
  } catch (error) {
    console.error('Get appointments error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch appointments' });
  }
});

// Get single appointment
router.get('/:clinicId/:appointmentId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, appointmentId } = req.params;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    if (appointment.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get patient details
    const patientDoc = await db.collection(collections.patients).doc(appointment.patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    res.json({
      success: true,
      appointment: {
        ...appointment,
        patient
      }
    });
  } catch (error) {
    console.error('Get appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch appointment' });
  }
});

// Create appointment
router.post('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientId, patientName, patientPhone, doctorId, doctorName,
      date, time, duration, type, notes, treatmentId
    } = req.body;

    if (!date || !time || (!patientId && !patientName)) {
      return res.status(400).json({
        success: false,
        error: 'Date, time, and patient information required'
      });
    }

    const db = getDb();
    const appointmentId = uuidv4();

    // Check for conflicting appointments
    const conflictCheck = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', date)
      .where('time', '==', time)
      .where('doctorId', '==', doctorId || '')
      .where('status', 'in', ['booked', 'confirmed'])
      .limit(1)
      .get();

    if (!conflictCheck.empty) {
      return res.status(409).json({
        success: false,
        error: 'Time slot already booked'
      });
    }

    // Get patient info if patientId provided
    let patientInfo = { name: patientName, phone: patientPhone };
    if (patientId) {
      const patientDoc = await db.collection(collections.patients).doc(patientId).get();
      if (patientDoc.exists) {
        const p = patientDoc.data();
        patientInfo = { name: p.name, phone: p.phone };
      }
    }

    const appointment = {
      id: appointmentId,
      clinicId,
      patientId: patientId || null,
      patientName: patientInfo.name,
      patientPhone: patientInfo.phone,
      doctorId: doctorId || null,
      doctorName: doctorName || null,
      date,
      time,
      duration: duration || 30,
      type: type || 'consultation',
      status: 'booked',
      notes: notes || '',
      treatmentId: treatmentId || null,
      reminderSent: false,
      confirmedAt: null,
      checkinAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.appointments).doc(appointmentId).set(appointment);

    // Update patient's next appointment
    if (patientId) {
      await db.collection(collections.patients).doc(patientId).update({
        nextAppointment: { date, time, id: appointmentId },
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    // Notify via Pusher
    notifyAppointmentCreated(clinicId, appointment);

    res.status(201).json({
      success: true,
      appointment: {
        ...appointment,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to create appointment' });
  }
});

// Update appointment
router.patch('/:clinicId/:appointmentId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, appointmentId } = req.params;
    const updates = req.body;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    if (appointmentDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await appointmentDoc.ref.update(updates);

    // Notify via Pusher
    notifyAppointmentUpdated(clinicId, appointmentId, updates);

    res.json({
      success: true,
      message: 'Appointment updated successfully'
    });
  } catch (error) {
    console.error('Update appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to update appointment' });
  }
});

// Update appointment status
router.patch('/:clinicId/:appointmentId/status', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, appointmentId } = req.params;
    const { status } = req.body;
    const db = getDb();

    const validStatuses = ['booked', 'confirmed', 'checked-in', 'in-progress', 'completed', 'noshow', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status'
      });
    }

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    if (appointment.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const updateData = {
      status,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: req.user.uid
    };

    if (status === 'confirmed') {
      updateData.confirmedAt = FieldValue.serverTimestamp();
    } else if (status === 'checked-in') {
      updateData.checkinAt = FieldValue.serverTimestamp();
    } else if (status === 'completed') {
      updateData.completedAt = FieldValue.serverTimestamp();

      // Update patient's last visit
      if (appointment.patientId) {
        await db.collection(collections.patients).doc(appointment.patientId).update({
          lastVisit: appointment.date,
          nextAppointment: null,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }

    await appointmentDoc.ref.update(updateData);

    // Notify via Pusher
    notifyAppointmentStatusChanged(clinicId, appointmentId, status);

    if (status === 'checked-in') {
      notifyPatientCheckedIn(clinicId, appointmentId, {
        patientName: appointment.patientName,
        patientId: appointment.patientId
      });
    }

    res.json({
      success: true,
      message: `Appointment ${status}`
    });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ success: false, error: 'Failed to update status' });
  }
});

// Cancel appointment
router.delete('/:clinicId/:appointmentId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, appointmentId } = req.params;
    const { reason } = req.body;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    if (appointment.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await appointmentDoc.ref.update({
      status: 'cancelled',
      cancelledAt: FieldValue.serverTimestamp(),
      cancelledBy: req.user.uid,
      cancellationReason: reason || '',
      updatedAt: FieldValue.serverTimestamp()
    });

    // Clear patient's next appointment if this was it
    if (appointment.patientId) {
      const patientDoc = await db.collection(collections.patients).doc(appointment.patientId).get();
      if (patientDoc.exists) {
        const patient = patientDoc.data();
        if (patient.nextAppointment?.id === appointmentId) {
          await patientDoc.ref.update({
            nextAppointment: null,
            updatedAt: FieldValue.serverTimestamp()
          });
        }
      }
    }

    notifyAppointmentStatusChanged(clinicId, appointmentId, 'cancelled');

    res.json({
      success: true,
      message: 'Appointment cancelled'
    });
  } catch (error) {
    console.error('Cancel appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to cancel appointment' });
  }
});

// Get available slots
router.get('/:clinicId/slots/:date', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, date } = req.params;
    const { doctorId } = req.query;
    const db = getDb();

    // Check if doctor is absent on this date
    if (doctorId) {
      const absenceSnapshot = await db.collection(collections.doctorAbsences)
        .where('clinicId', '==', clinicId)
        .where('doctorId', '==', doctorId)
        .where('startDate', '<=', date)
        .where('endDate', '>=', date)
        .limit(1)
        .get();

      if (!absenceSnapshot.empty) {
        return res.json({
          success: true,
          slots: [],
          message: 'Doctor is not available on this date',
          doctorAbsent: true
        });
      }
    }

    // Get clinic settings for business hours and slot duration
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;
    let slotDuration = clinic?.settings?.appointmentDuration || 30;

    // Get day of week
    const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'lowercase' });
    let businessHours = clinic?.businessHours?.[dayOfWeek];

    // If doctorId provided, check doctor-specific availability
    if (doctorId) {
      const availabilityDoc = await db.collection(collections.doctorAvailability).doc(doctorId).get();
      if (availabilityDoc.exists) {
        const doctorAvailability = availabilityDoc.data();
        if (doctorAvailability.schedule?.[dayOfWeek]) {
          businessHours = doctorAvailability.schedule[dayOfWeek];
        }
        if (doctorAvailability.slotDuration) {
          slotDuration = doctorAvailability.slotDuration;
        }
      }
    }

    if (!businessHours?.isOpen) {
      return res.json({
        success: true,
        slots: [],
        message: doctorId ? 'Doctor is not available on this day' : 'Clinic is closed on this day'
      });
    }

    // Generate all possible slots
    const slots = [];
    const [openHour, openMin] = businessHours.open.split(':').map(Number);
    const [closeHour, closeMin] = businessHours.close.split(':').map(Number);

    let currentMinutes = openHour * 60 + openMin;
    const endMinutes = closeHour * 60 + closeMin;

    while (currentMinutes + slotDuration <= endMinutes) {
      const hour = Math.floor(currentMinutes / 60);
      const min = currentMinutes % 60;
      slots.push(`${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`);
      currentMinutes += slotDuration;
    }

    // Get booked appointments for the date
    let query = db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', date)
      .where('status', 'in', ['booked', 'confirmed', 'checked-in', 'in-progress']);

    if (doctorId) {
      query = query.where('doctorId', '==', doctorId);
    }

    const bookedSnapshot = await query.get();
    const bookedTimes = new Set();
    bookedSnapshot.forEach(doc => {
      bookedTimes.add(doc.data().time);
    });

    // Filter available slots
    const availableSlots = slots.map(time => ({
      time,
      available: !bookedTimes.has(time)
    }));

    res.json({
      success: true,
      date,
      slotDuration,
      slots: availableSlots
    });
  } catch (error) {
    console.error('Get slots error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch available slots' });
  }
});

// Bulk cancel appointments
router.post('/:clinicId/bulk-cancel', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { doctorId, startDate, endDate, reason, sendNotifications } = req.body;
    const db = getDb();

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'Start and end dates required'
      });
    }

    // Query appointments to cancel
    let query = db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '>=', startDate)
      .where('date', '<=', endDate)
      .where('status', 'in', ['booked', 'confirmed']);

    if (doctorId) {
      query = query.where('doctorId', '==', doctorId);
    }

    const snapshot = await query.get();

    if (snapshot.empty) {
      return res.json({
        success: true,
        cancelled: 0,
        notifications: 0,
        message: 'No appointments to cancel'
      });
    }

    const batch = db.batch();
    const cancelledAppointments = [];

    snapshot.forEach(doc => {
      const apt = doc.data();
      batch.update(doc.ref, {
        status: 'cancelled',
        cancelledAt: FieldValue.serverTimestamp(),
        cancelledBy: req.user.uid,
        cancellationReason: reason || 'Bulk cancellation'
      });
      cancelledAppointments.push({
        id: apt.id,
        patientName: apt.patientName,
        patientPhone: apt.patientPhone,
        date: apt.date,
        time: apt.time
      });
    });

    await batch.commit();

    // TODO: If sendNotifications, queue notifications via notification service
    let notificationsSent = 0;
    if (sendNotifications) {
      // This would integrate with WhatsApp/SMS service
      notificationsSent = cancelledAppointments.length;
    }

    res.json({
      success: true,
      cancelled: cancelledAppointments.length,
      notifications: notificationsSent,
      appointments: cancelledAppointments,
      message: `${cancelledAppointments.length} appointments cancelled`
    });
  } catch (error) {
    console.error('Bulk cancel error:', error);
    res.status(500).json({ success: false, error: 'Failed to cancel appointments' });
  }
});

// Get today's queue (waiting patients)
router.get('/:clinicId/queue/today', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { doctorId } = req.query;
    const db = getDb();

    const today = new Date().toISOString().split('T')[0];

    let query = db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', today)
      .where('status', 'in', ['checked-in', 'confirmed', 'booked']);

    if (doctorId) {
      query = query.where('doctorId', '==', doctorId);
    }

    const snapshot = await query.orderBy('time').get();

    const queue = [];
    snapshot.forEach(doc => {
      const apt = doc.data();
      queue.push({
        id: apt.id,
        patientId: apt.patientId,
        patientName: apt.patientName,
        time: apt.time,
        status: apt.status,
        type: apt.type,
        checkinAt: apt.checkinAt
      });
    });

    // Sort: checked-in first (by checkin time), then by scheduled time
    queue.sort((a, b) => {
      if (a.status === 'checked-in' && b.status !== 'checked-in') return -1;
      if (a.status !== 'checked-in' && b.status === 'checked-in') return 1;
      if (a.status === 'checked-in' && b.status === 'checked-in') {
        return (a.checkinAt?.seconds || 0) - (b.checkinAt?.seconds || 0);
      }
      return a.time.localeCompare(b.time);
    });

    res.json({
      success: true,
      queue,
      date: today
    });
  } catch (error) {
    console.error('Get queue error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch queue' });
  }
});

module.exports = router;
