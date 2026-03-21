const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');

// WhatsApp integration placeholder routes
// To be integrated with WhatsApp Business API or third-party services like Twilio, Wati, etc.

// Get WhatsApp settings
router.get('/:clinicId/settings', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    res.json({
      success: true,
      settings: {
        enabled: clinic?.whatsappSettings?.enabled || false,
        phoneNumber: clinic?.whatsappSettings?.phoneNumber || null,
        provider: clinic?.whatsappSettings?.provider || null,
        templates: clinic?.whatsappSettings?.templates || []
      }
    });
  } catch (error) {
    console.error('Get WhatsApp settings error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch settings' });
  }
});

// Update WhatsApp settings
router.patch('/:clinicId/settings', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { enabled, phoneNumber, provider, apiKey } = req.body;
    const db = getDb();

    await db.collection(collections.clinics).doc(clinicId).update({
      whatsappSettings: {
        enabled: enabled || false,
        phoneNumber: phoneNumber || null,
        provider: provider || null,
        apiKey: apiKey || null,
        updatedAt: FieldValue.serverTimestamp()
      },
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'WhatsApp settings updated'
    });
  } catch (error) {
    console.error('Update WhatsApp settings error:', error);
    res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
});

// Send message (placeholder)
router.post('/:clinicId/send', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { to, message, templateId, variables } = req.body;

    if (!to || (!message && !templateId)) {
      return res.status(400).json({
        success: false,
        error: 'Recipient and message/template required'
      });
    }

    // TODO: Integrate with WhatsApp Business API
    // This is a placeholder that logs the message

    const messageLog = {
      id: uuidv4(),
      clinicId,
      to,
      message: message || `Template: ${templateId}`,
      templateId,
      variables,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    const db = getDb();
    await db.collection('whatsappMessages').doc(messageLog.id).set(messageLog);

    console.log(`WhatsApp message queued: ${to} - ${message || templateId}`);

    res.json({
      success: true,
      message: 'Message queued for delivery',
      messageId: messageLog.id
    });
  } catch (error) {
    console.error('Send WhatsApp message error:', error);
    res.status(500).json({ success: false, error: 'Failed to send message' });
  }
});

// Send appointment reminder
router.post('/:clinicId/reminder/appointment', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { appointmentId } = req.body;
    const db = getDb();

    const appointmentDoc = await db.collection(collections.appointments).doc(appointmentId).get();

    if (!appointmentDoc.exists) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }

    const appointment = appointmentDoc.data();

    if (appointment.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get clinic details
    const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    const message = `Reminder: You have an appointment at ${clinic?.name || 'our clinic'} on ${appointment.date} at ${appointment.time}. Please arrive 10 minutes early.`;

    // Log the reminder (TODO: actually send via WhatsApp API)
    const reminderLog = {
      id: uuidv4(),
      clinicId,
      appointmentId,
      to: appointment.patientPhone,
      message,
      type: 'appointment_reminder',
      status: 'pending',
      createdAt: FieldValue.serverTimestamp()
    };

    await db.collection('whatsappMessages').doc(reminderLog.id).set(reminderLog);

    // Mark reminder as sent in appointment
    await appointmentDoc.ref.update({
      reminderSent: true,
      reminderSentAt: FieldValue.serverTimestamp()
    });

    console.log(`Appointment reminder queued: ${appointment.patientPhone}`);

    res.json({
      success: true,
      message: 'Reminder queued',
      messageId: reminderLog.id
    });
  } catch (error) {
    console.error('Send reminder error:', error);
    res.status(500).json({ success: false, error: 'Failed to send reminder' });
  }
});

// Send payment reminder
router.post('/:clinicId/reminder/payment', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { invoiceId } = req.body;
    const db = getDb();

    const invoiceDoc = await db.collection(collections.invoices).doc(invoiceId).get();

    if (!invoiceDoc.exists) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }

    const invoice = invoiceDoc.data();

    if (invoice.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const message = `Payment Reminder: Your pending balance of ₹${invoice.balance?.toLocaleString('en-IN')} for invoice ${invoice.invoiceNumber} is due. Please clear the dues at your earliest convenience.`;

    const reminderLog = {
      id: uuidv4(),
      clinicId,
      invoiceId,
      to: invoice.patientPhone,
      message,
      type: 'payment_reminder',
      status: 'pending',
      createdAt: FieldValue.serverTimestamp()
    };

    await db.collection('whatsappMessages').doc(reminderLog.id).set(reminderLog);

    console.log(`Payment reminder queued: ${invoice.patientPhone}`);

    res.json({
      success: true,
      message: 'Payment reminder queued',
      messageId: reminderLog.id
    });
  } catch (error) {
    console.error('Send payment reminder error:', error);
    res.status(500).json({ success: false, error: 'Failed to send reminder' });
  }
});

// Get message logs
router.get('/:clinicId/messages', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { limit = 50, type } = req.query;
    const db = getDb();

    let query = db.collection('whatsappMessages')
      .where('clinicId', '==', clinicId);

    if (type) {
      query = query.where('type', '==', type);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const messages = [];
    snapshot.forEach(doc => {
      messages.push(doc.data());
    });

    res.json({
      success: true,
      messages
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch messages' });
  }
});

// Get message templates
router.get('/:clinicId/templates', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const templates = [
      {
        id: 'appointment_reminder',
        name: 'Appointment Reminder',
        message: 'Reminder: You have an appointment at {{clinic_name}} on {{date}} at {{time}}.',
        variables: ['clinic_name', 'date', 'time']
      },
      {
        id: 'appointment_confirmation',
        name: 'Appointment Confirmation',
        message: 'Your appointment at {{clinic_name}} has been confirmed for {{date}} at {{time}}.',
        variables: ['clinic_name', 'date', 'time']
      },
      {
        id: 'payment_reminder',
        name: 'Payment Reminder',
        message: 'Payment Reminder: Your pending balance of ₹{{amount}} is due. Please clear the dues.',
        variables: ['amount']
      },
      {
        id: 'treatment_followup',
        name: 'Treatment Follow-up',
        message: 'Hi {{patient_name}}, this is a reminder to schedule your follow-up appointment for {{treatment}}.',
        variables: ['patient_name', 'treatment']
      },
      {
        id: 'birthday_wish',
        name: 'Birthday Wish',
        message: 'Happy Birthday, {{patient_name}}! Wishing you good health and happiness. - {{clinic_name}}',
        variables: ['patient_name', 'clinic_name']
      },
      {
        id: 'review_request',
        name: 'Review Request',
        message: 'Thank you for visiting {{clinic_name}}! We would appreciate your feedback. Please leave a review: {{review_link}}',
        variables: ['clinic_name', 'review_link']
      }
    ];

    res.json({
      success: true,
      templates
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch templates' });
  }
});

// ── WhatsApp Bot Webhook (public — no JWT, used by Twilio/WATI callbacks) ──
router.post('/:clinicId/webhook', async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { From, Body, from, body: msgBody } = req.body;

    // Normalize (Twilio sends From/Body, WATI may differ)
    const senderPhone = From || from || req.body.waId;
    const messageText = Body || msgBody || req.body.text;

    if (!senderPhone || !messageText) {
      return res.status(400).json({ success: false, error: 'Missing sender or message' });
    }

    const whatsappBotService = require('../services/whatsappBotService');
    const result = await whatsappBotService.processIncomingMessage({
      clinicId,
      from: senderPhone.replace('whatsapp:', ''),
      body: messageText,
    });

    res.json({
      success: true,
      reply: result.reply,
      intent: result.intent,
      appointmentId: result.appointmentId || null,
    });
  } catch (error) {
    console.error('WhatsApp webhook error:', error);
    res.status(500).json({ success: false, error: 'Webhook processing failed' });
  }
});

module.exports = router;
