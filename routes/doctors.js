const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');

// Get all doctors for a clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { includeInactive, specialization } = req.query;
    const db = getDb();

    let query = db.collection(collections.doctors)
      .where('clinicId', '==', clinicId);

    if (!includeInactive) {
      query = query.where('isActive', '==', true);
    }

    if (specialization) {
      query = query.where('specialization', '==', specialization);
    }

    const snapshot = await query.get();

    const doctors = [];
    const today = new Date().toISOString().split('T')[0];

    // Get absences for today
    const absencesSnapshot = await db.collection(collections.doctorAbsences)
      .where('clinicId', '==', clinicId)
      .where('startDate', '<=', today)
      .where('endDate', '>=', today)
      .get();

    const absentDoctorIds = new Set();
    absencesSnapshot.forEach(doc => {
      absentDoctorIds.add(doc.data().doctorId);
    });

    snapshot.forEach(doc => {
      const d = doc.data();
      doctors.push({
        ...d,
        isAbsentToday: absentDoctorIds.has(d.id)
      });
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

// Get single doctor
router.get('/:clinicId/:doctorId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const db = getDb();

    const doctorDoc = await db.collection(collections.doctors).doc(doctorId).get();

    if (!doctorDoc.exists) {
      return res.status(404).json({ success: false, error: 'Doctor not found' });
    }

    const doctor = doctorDoc.data();

    if (doctor.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get availability
    const availabilityDoc = await db.collection(collections.doctorAvailability).doc(doctorId).get();
    const availability = availabilityDoc.exists ? availabilityDoc.data() : null;

    // Get current absences
    const today = new Date().toISOString().split('T')[0];
    const absencesSnapshot = await db.collection(collections.doctorAbsences)
      .where('doctorId', '==', doctorId)
      .where('endDate', '>=', today)
      .orderBy('endDate')
      .orderBy('startDate')
      .get();

    const absences = [];
    absencesSnapshot.forEach(doc => {
      absences.push(doc.data());
    });

    res.json({
      success: true,
      doctor: {
        ...doctor,
        availability,
        absences
      }
    });
  } catch (error) {
    console.error('Get doctor error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch doctor' });
  }
});

// Update doctor profile
router.patch('/:clinicId/:doctorId', authenticateToken, requireClinicAccess, async (req, res) => {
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

    // Remove fields that shouldn't be updated directly
    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    await doctorDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Doctor updated successfully'
    });
  } catch (error) {
    console.error('Update doctor error:', error);
    res.status(500).json({ success: false, error: 'Failed to update doctor' });
  }
});

// Get doctor availability (weekly schedule)
router.get('/:clinicId/:doctorId/availability', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const db = getDb();

    // Verify doctor belongs to clinic
    const doctorDoc = await db.collection(collections.doctors).doc(doctorId).get();
    if (!doctorDoc.exists || doctorDoc.data().clinicId !== clinicId) {
      return res.status(404).json({ success: false, error: 'Doctor not found' });
    }

    const availabilityDoc = await db.collection(collections.doctorAvailability).doc(doctorId).get();

    if (!availabilityDoc.exists) {
      // Return default availability (clinic hours)
      const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
      const clinic = clinicDoc.exists ? clinicDoc.data() : null;

      return res.json({
        success: true,
        availability: {
          doctorId,
          clinicId,
          schedule: clinic?.businessHours || getDefaultSchedule(),
          slotDuration: clinic?.settings?.appointmentDuration || 30
        }
      });
    }

    res.json({
      success: true,
      availability: availabilityDoc.data()
    });
  } catch (error) {
    console.error('Get availability error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch availability' });
  }
});

// Set doctor availability (weekly schedule)
router.post('/:clinicId/:doctorId/availability', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const { schedule, slotDuration } = req.body;
    const db = getDb();

    // Verify doctor belongs to clinic
    const doctorDoc = await db.collection(collections.doctors).doc(doctorId).get();
    if (!doctorDoc.exists || doctorDoc.data().clinicId !== clinicId) {
      return res.status(404).json({ success: false, error: 'Doctor not found' });
    }

    const availability = {
      doctorId,
      clinicId,
      schedule: schedule || getDefaultSchedule(),
      slotDuration: slotDuration || 30,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: req.user.uid
    };

    await db.collection(collections.doctorAvailability).doc(doctorId).set(availability, { merge: true });

    res.json({
      success: true,
      message: 'Availability updated successfully',
      availability
    });
  } catch (error) {
    console.error('Set availability error:', error);
    res.status(500).json({ success: false, error: 'Failed to set availability' });
  }
});

// Mark doctor absent (create absence)
router.post('/:clinicId/:doctorId/absence', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const { startDate, endDate, reason, cancelAppointments, sendNotifications } = req.body;
    const db = getDb();

    if (!startDate || !endDate) {
      return res.status(400).json({ success: false, error: 'Start and end dates required' });
    }

    // Verify doctor belongs to clinic
    const doctorDoc = await db.collection(collections.doctors).doc(doctorId).get();
    if (!doctorDoc.exists || doctorDoc.data().clinicId !== clinicId) {
      return res.status(404).json({ success: false, error: 'Doctor not found' });
    }

    const doctor = doctorDoc.data();

    // Count affected appointments
    const affectedSnapshot = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('doctorId', '==', doctorId)
      .where('date', '>=', startDate)
      .where('date', '<=', endDate)
      .where('status', 'in', ['booked', 'confirmed'])
      .get();

    const affectedAppointments = affectedSnapshot.size;
    const affectedIds = [];
    affectedSnapshot.forEach(doc => {
      affectedIds.push(doc.data().id);
    });

    // Create absence record
    const absenceId = uuidv4();
    const absence = {
      id: absenceId,
      clinicId,
      doctorId,
      doctorName: doctor.name,
      startDate,
      endDate,
      reason: reason || 'other',
      affectedAppointments,
      appointmentIds: affectedIds,
      cancelledAppointments: 0,
      notificationsSent: false,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.doctorAbsences).doc(absenceId).set(absence);

    // If cancelAppointments is true, cancel them
    if (cancelAppointments && affectedIds.length > 0) {
      const batch = db.batch();
      for (const appointmentId of affectedIds) {
        const appointmentRef = db.collection(collections.appointments).doc(appointmentId);
        batch.update(appointmentRef, {
          status: 'cancelled',
          cancelledAt: FieldValue.serverTimestamp(),
          cancelledBy: 'doctor_absence',
          cancellationReason: `Doctor ${doctor.name} is unavailable: ${reason || 'absence'}`
        });
      }
      await batch.commit();

      // Update absence with cancelled count
      await db.collection(collections.doctorAbsences).doc(absenceId).update({
        cancelledAppointments: affectedIds.length
      });

      absence.cancelledAppointments = affectedIds.length;
    }

    // TODO: If sendNotifications, queue notifications via notification service

    res.status(201).json({
      success: true,
      absence,
      affectedAppointments,
      message: cancelAppointments
        ? `Absence created. ${affectedIds.length} appointments cancelled.`
        : `Absence created. ${affectedAppointments} appointments affected.`
    });
  } catch (error) {
    console.error('Create absence error:', error);
    res.status(500).json({ success: false, error: 'Failed to create absence' });
  }
});

// Get doctor absences
router.get('/:clinicId/:doctorId/absences', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const { includeExpired } = req.query;
    const db = getDb();

    const today = new Date().toISOString().split('T')[0];

    let query = db.collection(collections.doctorAbsences)
      .where('clinicId', '==', clinicId)
      .where('doctorId', '==', doctorId);

    if (!includeExpired) {
      query = query.where('endDate', '>=', today);
    }

    const snapshot = await query.orderBy('endDate').orderBy('startDate').get();

    const absences = [];
    snapshot.forEach(doc => {
      absences.push(doc.data());
    });

    res.json({
      success: true,
      absences
    });
  } catch (error) {
    console.error('Get absences error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch absences' });
  }
});

// Delete/cancel absence
router.delete('/:clinicId/:doctorId/absences/:absenceId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId, absenceId } = req.params;
    const db = getDb();

    const absenceDoc = await db.collection(collections.doctorAbsences).doc(absenceId).get();

    if (!absenceDoc.exists) {
      return res.status(404).json({ success: false, error: 'Absence not found' });
    }

    const absence = absenceDoc.data();

    if (absence.clinicId !== clinicId || absence.doctorId !== doctorId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await absenceDoc.ref.delete();

    res.json({
      success: true,
      message: 'Absence cancelled'
    });
  } catch (error) {
    console.error('Delete absence error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete absence' });
  }
});

// Get affected appointments for a date range
router.get('/:clinicId/:doctorId/affected-appointments', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, doctorId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    if (!startDate || !endDate) {
      return res.status(400).json({ success: false, error: 'Start and end dates required' });
    }

    const snapshot = await db.collection(collections.appointments)
      .where('clinicId', '==', clinicId)
      .where('doctorId', '==', doctorId)
      .where('date', '>=', startDate)
      .where('date', '<=', endDate)
      .where('status', 'in', ['booked', 'confirmed'])
      .orderBy('date')
      .orderBy('time')
      .get();

    const appointments = [];
    snapshot.forEach(doc => {
      const apt = doc.data();
      appointments.push({
        id: apt.id,
        patientName: apt.patientName,
        patientPhone: apt.patientPhone,
        date: apt.date,
        time: apt.time,
        type: apt.type,
        status: apt.status
      });
    });

    res.json({
      success: true,
      appointments,
      count: appointments.length
    });
  } catch (error) {
    console.error('Get affected appointments error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch appointments' });
  }
});

// Helper function for default schedule
function getDefaultSchedule() {
  const defaultDay = { isOpen: true, open: '09:00', close: '18:00' };
  const closedDay = { isOpen: false, open: '09:00', close: '18:00' };

  return {
    sunday: closedDay,
    monday: defaultDay,
    tuesday: defaultDay,
    wednesday: defaultDay,
    thursday: defaultDay,
    friday: defaultDay,
    saturday: { isOpen: true, open: '09:00', close: '14:00' }
  };
}

module.exports = router;
