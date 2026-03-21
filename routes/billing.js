const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { notifyPaymentReceived } = require('../services/pusherService');
const { auditLog } = require('../middleware/auditLog');

// Get invoices for a clinic
router.get('/:clinicId/invoices', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, status, startDate, endDate, limit = 50 } = req.query;
    const db = getDb();

    let query = db.collection(collections.invoices)
      .where('clinicId', '==', clinicId);

    if (patientId) {
      query = query.where('patientId', '==', patientId);
    }

    if (status) {
      query = query.where('paymentStatus', '==', status);
    }

    if (startDate && endDate) {
      query = query.where('date', '>=', startDate).where('date', '<=', endDate);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const invoices = [];
    snapshot.forEach(doc => {
      invoices.push(doc.data());
    });

    res.json({
      success: true,
      invoices
    });
  } catch (error) {
    console.error('Get invoices error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch invoices' });
  }
});

// Get single invoice
router.get('/:clinicId/invoices/:invoiceId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, invoiceId } = req.params;
    const db = getDb();

    const invoiceDoc = await db.collection(collections.invoices).doc(invoiceId).get();

    if (!invoiceDoc.exists) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }

    const invoice = invoiceDoc.data();

    if (invoice.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get patient details
    const patientDoc = await db.collection(collections.patients).doc(invoice.patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    // Get clinic details
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    res.json({
      success: true,
      invoice: {
        ...invoice,
        patient: patient ? {
          name: patient.name,
          phone: patient.phone,
          email: patient.email,
          address: patient.address
        } : null,
        clinic: clinic ? {
          name: clinic.name,
          address: clinic.address,
          phone: clinic.phone,
          email: clinic.email,
          gstin: clinic.gstin
        } : null
      }
    });
  } catch (error) {
    console.error('Get invoice error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch invoice' });
  }
});

// Create invoice
router.post('/:clinicId/invoices', authenticateToken, requireClinicAccess, auditLog('invoice_create'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      patientId, appointmentId, treatmentPlanId, items,
      discount, gst, paymentMethod, dueDate, notes
    } = req.body;

    if (!patientId || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Patient ID and items array required'
      });
    }

    const db = getDb();
    const invoiceId = uuidv4();

    // Generate invoice number
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');
    const countSnapshot = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('date', '==', today.toISOString().split('T')[0])
      .count()
      .get();
    const dailyCount = countSnapshot.data().count + 1;
    const invoiceNumber = `INV-${dateStr}-${dailyCount.toString().padStart(3, '0')}`;

    // Calculate totals
    const formattedItems = items.map((item, index) => ({
      id: uuidv4(),
      index,
      description: item.description,
      quantity: item.quantity || 1,
      unitPrice: item.unitPrice || item.amount || 0,
      amount: (item.quantity || 1) * (item.unitPrice || item.amount || 0)
    }));

    const subtotal = formattedItems.reduce((sum, item) => sum + item.amount, 0);
    const discountAmount = discount || 0;
    const gstAmount = gst || 0;
    const total = subtotal - discountAmount + gstAmount;

    // Get patient info
    const patientDoc = await db.collection(collections.patients).doc(patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : null;

    const invoice = {
      id: invoiceId,
      invoiceNumber,
      clinicId,
      patientId,
      patientName: patient?.name || '',
      patientPhone: patient?.phone || '',
      appointmentId: appointmentId || null,
      treatmentPlanId: treatmentPlanId || null,
      date: today.toISOString().split('T')[0],
      items: formattedItems,
      subtotal,
      discount: discountAmount,
      gst: gstAmount,
      total,
      paidAmount: 0,
      balance: total,
      paymentMethod: paymentMethod || null,
      paymentStatus: 'pending',
      dueDate: dueDate || null,
      notes: notes || '',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.invoices).doc(invoiceId).set(invoice);

    res.status(201).json({
      success: true,
      invoice: {
        ...invoice,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create invoice error:', error);
    res.status(500).json({ success: false, error: 'Failed to create invoice' });
  }
});

// Record payment for invoice
router.post('/:clinicId/invoices/:invoiceId/payment', authenticateToken, requireClinicAccess, auditLog('payment_record'), async (req, res) => {
  try {
    const { clinicId, invoiceId } = req.params;
    const { amount, method, reference, notes } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid amount required'
      });
    }

    const db = getDb();

    const invoiceDoc = await db.collection(collections.invoices).doc(invoiceId).get();

    if (!invoiceDoc.exists) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }

    const invoice = invoiceDoc.data();

    if (invoice.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const newPaidAmount = (invoice.paidAmount || 0) + amount;
    const newBalance = invoice.total - newPaidAmount;
    const newStatus = newBalance <= 0 ? 'paid' : 'partial';

    // Create payment record
    const paymentId = uuidv4();
    const payment = {
      id: paymentId,
      clinicId,
      invoiceId,
      patientId: invoice.patientId,
      amount,
      method: method || 'cash',
      reference: reference || null,
      notes: notes || '',
      date: new Date().toISOString().split('T')[0],
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.payments).doc(paymentId).set(payment);

    // Update invoice
    await invoiceDoc.ref.update({
      paidAmount: newPaidAmount,
      balance: newBalance,
      paymentStatus: newStatus,
      paymentMethod: method || invoice.paymentMethod,
      updatedAt: FieldValue.serverTimestamp()
    });

    // Update patient's total revenue
    await db.collection(collections.patients).doc(invoice.patientId).update({
      totalRevenue: FieldValue.increment(amount),
      updatedAt: FieldValue.serverTimestamp()
    });

    // Notify
    notifyPaymentReceived(clinicId, {
      id: paymentId,
      invoiceId,
      amount,
      method,
      patientId: invoice.patientId
    });

    res.json({
      success: true,
      payment: {
        ...payment,
        createdAt: new Date().toISOString()
      },
      invoice: {
        paidAmount: newPaidAmount,
        balance: newBalance,
        status: newStatus
      }
    });
  } catch (error) {
    console.error('Record payment error:', error);
    res.status(500).json({ success: false, error: 'Failed to record payment' });
  }
});

// Get payments for a clinic
router.get('/:clinicId/payments', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { startDate, endDate, method, limit = 50 } = req.query;
    const db = getDb();

    let query = db.collection(collections.payments)
      .where('clinicId', '==', clinicId);

    if (startDate && endDate) {
      query = query.where('date', '>=', startDate).where('date', '<=', endDate);
    }

    if (method) {
      query = query.where('method', '==', method);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const payments = [];
    snapshot.forEach(doc => {
      payments.push(doc.data());
    });

    res.json({
      success: true,
      payments
    });
  } catch (error) {
    console.error('Get payments error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch payments' });
  }
});

// Get pending payments/dues
router.get('/:clinicId/pending', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { limit = 50 } = req.query;
    const db = getDb();

    const snapshot = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('paymentStatus', 'in', ['pending', 'partial'])
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const pendingInvoices = [];
    let totalPending = 0;

    snapshot.forEach(doc => {
      const invoice = doc.data();
      pendingInvoices.push({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        patientId: invoice.patientId,
        patientName: invoice.patientName,
        total: invoice.total,
        paidAmount: invoice.paidAmount,
        balance: invoice.balance,
        date: invoice.date,
        dueDate: invoice.dueDate
      });
      totalPending += invoice.balance || 0;
    });

    res.json({
      success: true,
      pendingInvoices,
      totalPending,
      count: pendingInvoices.length
    });
  } catch (error) {
    console.error('Get pending error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch pending payments' });
  }
});

// Get daily collection summary
router.get('/:clinicId/summary/daily', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { date } = req.query;
    const db = getDb();

    const targetDate = date || new Date().toISOString().split('T')[0];

    const paymentsSnapshot = await db.collection(collections.payments)
      .where('clinicId', '==', clinicId)
      .where('date', '==', targetDate)
      .get();

    let totalCollection = 0;
    const byMethod = {};

    paymentsSnapshot.forEach(doc => {
      const payment = doc.data();
      totalCollection += payment.amount;
      byMethod[payment.method] = (byMethod[payment.method] || 0) + payment.amount;
    });

    // Get invoices created today
    const invoicesSnapshot = await db.collection(collections.invoices)
      .where('clinicId', '==', clinicId)
      .where('date', '==', targetDate)
      .get();

    let totalBilled = 0;
    invoicesSnapshot.forEach(doc => {
      totalBilled += doc.data().total || 0;
    });

    res.json({
      success: true,
      date: targetDate,
      summary: {
        totalCollection,
        totalBilled,
        byMethod,
        transactionCount: paymentsSnapshot.size,
        invoiceCount: invoicesSnapshot.size
      }
    });
  } catch (error) {
    console.error('Get daily summary error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch summary' });
  }
});

// Cancel invoice
router.delete('/:clinicId/invoices/:invoiceId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, invoiceId } = req.params;
    const { reason } = req.body;
    const db = getDb();

    const invoiceDoc = await db.collection(collections.invoices).doc(invoiceId).get();

    if (!invoiceDoc.exists) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }

    const invoice = invoiceDoc.data();

    if (invoice.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    if (invoice.paidAmount > 0) {
      return res.status(400).json({
        success: false,
        error: 'Cannot cancel invoice with payments. Issue a credit note instead.'
      });
    }

    await invoiceDoc.ref.update({
      paymentStatus: 'cancelled',
      cancelledAt: FieldValue.serverTimestamp(),
      cancelledBy: req.user.uid,
      cancellationReason: reason || '',
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Invoice cancelled'
    });
  } catch (error) {
    console.error('Cancel invoice error:', error);
    res.status(500).json({ success: false, error: 'Failed to cancel invoice' });
  }
});

module.exports = router;
