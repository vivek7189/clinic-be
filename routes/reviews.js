const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');

// Get review settings
router.get('/:clinicId/settings', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    res.json({
      success: true,
      settings: {
        enabled: clinic?.reviewSettings?.enabled || false,
        googlePlaceId: clinic?.reviewSettings?.googlePlaceId || null,
        ratingThreshold: clinic?.reviewSettings?.ratingThreshold || 4,
        autoRequestAfterVisit: clinic?.reviewSettings?.autoRequestAfterVisit || false,
        requestDelay: clinic?.reviewSettings?.requestDelay || 24
      }
    });
  } catch (error) {
    console.error('Get review settings error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch settings' });
  }
});

// Update review settings
router.patch('/:clinicId/settings', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { enabled, googlePlaceId, ratingThreshold, autoRequestAfterVisit, requestDelay } = req.body;
    const db = getDb();

    await db.collection(collections.clinics).doc(clinicId).update({
      reviewSettings: {
        enabled: enabled !== undefined ? enabled : false,
        googlePlaceId: googlePlaceId || null,
        ratingThreshold: ratingThreshold || 4,
        autoRequestAfterVisit: autoRequestAfterVisit || false,
        requestDelay: requestDelay || 24,
        updatedAt: FieldValue.serverTimestamp()
      },
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Review settings updated'
    });
  } catch (error) {
    console.error('Update review settings error:', error);
    res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
});

// Get reviews
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { limit = 50, rating } = req.query;
    const db = getDb();

    let query = db.collection(collections.reviews)
      .where('clinicId', '==', clinicId);

    if (rating) {
      query = query.where('rating', '==', parseInt(rating));
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const reviews = [];
    snapshot.forEach(doc => {
      reviews.push(doc.data());
    });

    // Calculate stats
    const stats = {
      total: reviews.length,
      average: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    };

    reviews.forEach(r => {
      stats.distribution[r.rating] = (stats.distribution[r.rating] || 0) + 1;
    });

    if (reviews.length > 0) {
      stats.average = (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1);
    }

    res.json({
      success: true,
      reviews,
      stats
    });
  } catch (error) {
    console.error('Get reviews error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews' });
  }
});

// Submit review (public endpoint moved to public routes, this is internal)
router.post('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, patientName, rating, comment, source } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Valid rating (1-5) required'
      });
    }

    const db = getDb();
    const reviewId = uuidv4();

    const review = {
      id: reviewId,
      clinicId,
      patientId: patientId || null,
      patientName: patientName || 'Anonymous',
      rating,
      comment: comment || '',
      source: source || 'internal',
      status: 'approved',
      redirectedToGoogle: false,
      createdAt: FieldValue.serverTimestamp()
    };

    await db.collection(collections.reviews).doc(reviewId).set(review);

    res.status(201).json({
      success: true,
      review: {
        ...review,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Submit review error:', error);
    res.status(500).json({ success: false, error: 'Failed to submit review' });
  }
});

// Request review from patient
router.post('/:clinicId/request', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, appointmentId } = req.body;
    const db = getDb();

    // Get patient info
    let patient = null;
    if (patientId) {
      const patientDoc = await db.collection(collections.patients).doc(patientId).get();
      if (patientDoc.exists) {
        patient = patientDoc.data();
      }
    }

    if (!patient) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    // Create review request
    const requestId = uuidv4();
    const request = {
      id: requestId,
      clinicId,
      patientId,
      patientName: patient.name,
      patientPhone: patient.phone,
      appointmentId: appointmentId || null,
      status: 'pending',
      sentAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp()
    };

    await db.collection('reviewRequests').doc(requestId).set(request);

    // TODO: Send WhatsApp message with review link
    console.log(`Review request created for ${patient.phone}`);

    res.json({
      success: true,
      message: 'Review request sent',
      requestId
    });
  } catch (error) {
    console.error('Request review error:', error);
    res.status(500).json({ success: false, error: 'Failed to send review request' });
  }
});

// Get review requests
router.get('/:clinicId/requests', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { status, limit = 50 } = req.query;
    const db = getDb();

    let query = db.collection('reviewRequests')
      .where('clinicId', '==', clinicId);

    if (status) {
      query = query.where('status', '==', status);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const requests = [];
    snapshot.forEach(doc => {
      requests.push(doc.data());
    });

    res.json({
      success: true,
      requests
    });
  } catch (error) {
    console.error('Get review requests error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch requests' });
  }
});

// Get review analytics
router.get('/:clinicId/analytics', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate } = req.query;
    const db = getDb();

    const snapshot = await db.collection(collections.reviews)
      .where('clinicId', '==', clinicId)
      .orderBy('createdAt', 'desc')
      .get();

    const reviews = [];
    snapshot.forEach(doc => {
      reviews.push(doc.data());
    });

    const stats = {
      totalReviews: reviews.length,
      averageRating: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      bySource: {},
      positiveCount: 0,
      negativeCount: 0,
      redirectedToGoogle: 0
    };

    let totalRating = 0;
    reviews.forEach(r => {
      totalRating += r.rating;
      stats.distribution[r.rating]++;
      stats.bySource[r.source] = (stats.bySource[r.source] || 0) + 1;

      if (r.rating >= 4) stats.positiveCount++;
      else if (r.rating <= 2) stats.negativeCount++;

      if (r.redirectedToGoogle) stats.redirectedToGoogle++;
    });

    if (reviews.length > 0) {
      stats.averageRating = (totalRating / reviews.length).toFixed(2);
    }

    // Get requests sent
    const requestsSnapshot = await db.collection('reviewRequests')
      .where('clinicId', '==', clinicId)
      .get();

    stats.totalRequestsSent = requestsSnapshot.size;
    stats.responseRate = requestsSnapshot.size > 0
      ? ((reviews.length / requestsSnapshot.size) * 100).toFixed(1)
      : 0;

    res.json({
      success: true,
      analytics: stats
    });
  } catch (error) {
    console.error('Get review analytics error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch analytics' });
  }
});

// Delete review
router.delete('/:clinicId/:reviewId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, reviewId } = req.params;
    const db = getDb();

    const reviewDoc = await db.collection(collections.reviews).doc(reviewId).get();

    if (!reviewDoc.exists) {
      return res.status(404).json({ success: false, error: 'Review not found' });
    }

    if (reviewDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await reviewDoc.ref.delete();

    res.json({
      success: true,
      message: 'Review deleted'
    });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete review' });
  }
});

module.exports = router;
