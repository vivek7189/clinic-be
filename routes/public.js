const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');

// Generate a random 4-digit OTP
function generateOTP() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

// Get clinic public profile
router.get('/clinic/:clinicId', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();

    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

    const clinic = clinicDoc.data();

    // Return only public information
    res.json({
      success: true,
      clinic: {
        id: clinic.id,
        name: clinic.name,
        type: clinic.type,
        phone: clinic.phone,
        email: clinic.email,
        address: clinic.address,
        businessHours: clinic.businessHours,
        specializations: clinic.specializations,
        logo: clinic.logo
      }
    });
  } catch (error) {
    console.error('Get public clinic error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch clinic' });
  }
});

// Get doctors for public booking
router.get('/clinic/:clinicId/doctors', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.doctors)
      .where('clinicId', '==', clinicId)
      .where('isActive', '==', true)
      .get();

    const doctors = [];
    snapshot.forEach(doc => {
      const d = doc.data();
      doctors.push({
        id: d.id,
        name: d.name,
        specialization: d.specialization,
        qualification: d.qualification
      });
    });

    res.json({
      success: true,
      doctors
    });
  } catch (error) {
    console.error('Get public doctors error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch doctors' });
  }
});

// Get available slots for booking
router.get('/clinic/:clinicId/slots', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { date, doctorId } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        error: 'Date required'
      });
    }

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

    // Get clinic settings
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

    const clinic = clinicDoc.data();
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

    // Get booked appointments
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
    console.error('Get public slots error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch available slots' });
  }
});

// Send OTP for phone verification
router.post('/clinic/:clinicId/send-otp', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { phone } = req.body;

    if (!phone || phone.length < 10) {
      return res.status(400).json({
        success: false,
        error: 'Valid phone number required'
      });
    }

    const db = getDb();

    // Generate OTP
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // Store OTP in otpVerifications collection
    const otpId = `${clinicId}_${phone}`;
    await db.collection(collections.otpVerifications).doc(otpId).set({
      clinicId,
      phone,
      otp,
      expiresAt,
      attempts: 0,
      verified: false,
      createdAt: FieldValue.serverTimestamp()
    });

    // TODO: Send OTP via SMS/WhatsApp
    // For now, log it (in production, integrate with SMS service)
    console.log(`OTP for ${phone}: ${otp}`);

    res.json({
      success: true,
      message: 'OTP sent successfully',
      expiresIn: 300, // 5 minutes in seconds
      // In development, return OTP for testing
      ...(process.env.NODE_ENV === 'development' && { otp })
    });
  } catch (error) {
    console.error('Send OTP error:', error);
    res.status(500).json({ success: false, error: 'Failed to send OTP' });
  }
});

// Verify OTP
router.post('/clinic/:clinicId/verify-otp', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { phone, otp } = req.body;

    if (!phone || !otp) {
      return res.status(400).json({
        success: false,
        error: 'Phone and OTP required'
      });
    }

    const db = getDb();

    // Get OTP record
    const otpId = `${clinicId}_${phone}`;
    const otpDoc = await db.collection(collections.otpVerifications).doc(otpId).get();

    if (!otpDoc.exists) {
      return res.status(400).json({
        success: false,
        error: 'OTP not found. Please request a new one.'
      });
    }

    const otpData = otpDoc.data();

    // Check if expired
    if (otpData.expiresAt.toDate() < new Date()) {
      await otpDoc.ref.delete();
      return res.status(400).json({
        success: false,
        error: 'OTP expired. Please request a new one.'
      });
    }

    // Check attempts
    if (otpData.attempts >= 3) {
      await otpDoc.ref.delete();
      return res.status(400).json({
        success: false,
        error: 'Too many attempts. Please request a new OTP.'
      });
    }

    // Verify OTP
    if (otpData.otp !== otp) {
      await otpDoc.ref.update({
        attempts: FieldValue.increment(1)
      });
      return res.status(400).json({
        success: false,
        error: 'Invalid OTP'
      });
    }

    // Mark as verified
    await otpDoc.ref.update({
      verified: true,
      verifiedAt: FieldValue.serverTimestamp()
    });

    // Check if patient exists
    let patientId = null;
    let patientName = null;

    const patientSnapshot = await db.collection(collections.patients)
      .where('clinicId', '==', clinicId)
      .where('phone', '==', phone)
      .limit(1)
      .get();

    if (!patientSnapshot.empty) {
      const patient = patientSnapshot.docs[0].data();
      patientId = patient.id;
      patientName = patient.name;
    }

    res.json({
      success: true,
      verified: true,
      patientId,
      patientName,
      isNewPatient: !patientId
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ success: false, error: 'Failed to verify OTP' });
  }
});

// Book appointment (public)
router.post('/clinic/:clinicId/book', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientName, patientPhone, patientEmail, doctorId,
      date, time, type, notes
    } = req.body;

    if (!patientName || !patientPhone || !date || !time) {
      return res.status(400).json({
        success: false,
        error: 'Patient name, phone, date and time required'
      });
    }

    const db = getDb();

    // Verify clinic exists
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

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
        return res.status(400).json({
          success: false,
          error: 'Doctor is not available on this date'
        });
      }
    }

    // Use transaction for double-booking prevention
    const appointmentId = uuidv4();

    const result = await db.runTransaction(async (transaction) => {
      // Check for conflicting appointments
      let query = db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('date', '==', date)
        .where('time', '==', time)
        .where('status', 'in', ['booked', 'confirmed']);

      if (doctorId) {
        query = query.where('doctorId', '==', doctorId);
      }

      const conflictSnapshot = await transaction.get(query.limit(1));

      if (!conflictSnapshot.empty) {
        throw new Error('Time slot not available');
      }

      // Check if patient exists or create new
      let patientId = null;
      const existingPatient = await db.collection(collections.patients)
        .where('clinicId', '==', clinicId)
        .where('phone', '==', patientPhone)
        .limit(1)
        .get();

      if (!existingPatient.empty) {
        patientId = existingPatient.docs[0].data().id;
      } else {
        // Create new patient
        patientId = uuidv4();
        const patientRef = db.collection(collections.patients).doc(patientId);
        transaction.set(patientRef, {
          id: patientId,
          clinicId,
          name: patientName,
          searchName: patientName.toUpperCase(),
          phone: patientPhone,
          email: patientEmail || null,
          source: 'online_booking',
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      // Get doctor name if provided
      let doctorName = null;
      if (doctorId) {
        const doctorDoc = await db.collection(collections.doctors).doc(doctorId).get();
        if (doctorDoc.exists) {
          doctorName = doctorDoc.data().name;
        }
      }

      // Create appointment
      const appointmentRef = db.collection(collections.appointments).doc(appointmentId);
      const appointment = {
        id: appointmentId,
        clinicId,
        patientId,
        patientName,
        patientPhone,
        doctorId: doctorId || null,
        doctorName,
        date,
        time,
        duration: clinicDoc.data()?.settings?.appointmentDuration || 30,
        type: type || 'consultation',
        status: 'booked',
        notes: notes || '',
        source: 'online_booking',
        reminderSent: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };

      transaction.set(appointmentRef, appointment);

      // Update patient's next appointment
      const patientRef = db.collection(collections.patients).doc(patientId);
      transaction.update(patientRef, {
        nextAppointment: { date, time, id: appointmentId },
        updatedAt: FieldValue.serverTimestamp()
      });

      return { appointmentId, doctorName, patientId };
    });

    res.status(201).json({
      success: true,
      appointment: {
        id: result.appointmentId,
        date,
        time,
        doctorName: result.doctorName,
        status: 'booked'
      },
      message: 'Appointment booked successfully'
    });
  } catch (error) {
    console.error('Book appointment error:', error);

    if (error.message === 'Time slot not available') {
      return res.status(409).json({
        success: false,
        error: 'Time slot not available'
      });
    }

    res.status(500).json({ success: false, error: 'Failed to book appointment' });
  }
});

// Submit review (public)
router.post('/clinic/:clinicId/review', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientName, patientPhone, rating, comment, requestId } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Valid rating (1-5) required'
      });
    }

    const db = getDb();

    // Get clinic settings
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    if (!clinicDoc.exists) {
      return res.status(404).json({ success: false, error: 'Clinic not found' });
    }

    const clinic = clinicDoc.data();
    const ratingThreshold = clinic?.reviewSettings?.ratingThreshold || 4;
    const googlePlaceId = clinic?.reviewSettings?.googlePlaceId;

    // Check if should redirect to Google
    const shouldRedirectToGoogle = rating >= ratingThreshold && googlePlaceId;

    const reviewId = uuidv4();
    const review = {
      id: reviewId,
      clinicId,
      patientName: patientName || 'Anonymous',
      patientPhone: patientPhone || null,
      rating,
      comment: comment || '',
      source: 'online',
      requestId: requestId || null,
      status: 'approved',
      redirectedToGoogle: shouldRedirectToGoogle,
      createdAt: FieldValue.serverTimestamp()
    };

    await db.collection(collections.reviews).doc(reviewId).set(review);

    // Update request if provided
    if (requestId) {
      try {
        await db.collection('reviewRequests').doc(requestId).update({
          status: 'completed',
          completedAt: FieldValue.serverTimestamp(),
          reviewId
        });
      } catch (e) {
        // Request might not exist
      }
    }

    res.json({
      success: true,
      message: 'Thank you for your feedback!',
      redirectToGoogle: shouldRedirectToGoogle,
      googleReviewUrl: shouldRedirectToGoogle
        ? `https://search.google.com/local/writereview?placeid=${googlePlaceId}`
        : null
    });
  } catch (error) {
    console.error('Submit public review error:', error);
    res.status(500).json({ success: false, error: 'Failed to submit review' });
  }
});

// Verify appointment (for patient confirmation)
router.get('/appointment/:appointmentId', async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { phone } = req.query;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    // Verify phone for security
    if (phone && appointment.patientPhone !== phone) {
      return res.status(403).json({ success: false, error: 'Verification failed' });
    }

    // Get clinic info
    const clinicDoc = await db.collection(collections.clinics).doc(appointment.clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    res.json({
      success: true,
      appointment: {
        id: appointment.id,
        date: appointment.date,
        time: appointment.time,
        status: appointment.status,
        doctorName: appointment.doctorName,
        type: appointment.type
      },
      clinic: clinic ? {
        name: clinic.name,
        phone: clinic.phone,
        address: clinic.address
      } : null
    });
  } catch (error) {
    console.error('Get appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch appointment' });
  }
});

// Confirm appointment (patient confirmation via link)
router.post('/appointment/:appointmentId/confirm', async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { phone } = req.body;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    // Verify phone
    if (appointment.patientPhone !== phone) {
      return res.status(403).json({ success: false, error: 'Verification failed' });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        error: 'Appointment cannot be confirmed'
      });
    }

    await appointmentDoc.ref.update({
      status: 'confirmed',
      confirmedAt: FieldValue.serverTimestamp(),
      confirmedBy: 'patient'
    });

    res.json({
      success: true,
      message: 'Appointment confirmed'
    });
  } catch (error) {
    console.error('Confirm appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to confirm appointment' });
  }
});

// Cancel appointment (patient cancellation via link)
router.post('/appointment/:appointmentId/cancel', async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { phone, reason } = req.body;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    // Verify phone
    if (appointment.patientPhone !== phone) {
      return res.status(403).json({ success: false, error: 'Verification failed' });
    }

    if (!['booked', 'confirmed'].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        error: 'Appointment cannot be cancelled'
      });
    }

    await appointmentDoc.ref.update({
      status: 'cancelled',
      cancelledAt: FieldValue.serverTimestamp(),
      cancelledBy: 'patient',
      cancellationReason: reason || ''
    });

    // Clear patient's next appointment
    if (appointment.patientId) {
      try {
        await db.collection(collections.patients).doc(appointment.patientId).update({
          nextAppointment: null,
          updatedAt: FieldValue.serverTimestamp()
        });
      } catch (e) {
        // Patient might not exist
      }
    }

    res.json({
      success: true,
      message: 'Appointment cancelled'
    });
  } catch (error) {
    console.error('Cancel appointment error:', error);
    res.status(500).json({ success: false, error: 'Failed to cancel appointment' });
  }
});

module.exports = router;
