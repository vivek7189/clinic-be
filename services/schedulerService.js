const cron = require('node-cron');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const recallService = require('./recallService');

class SchedulerService {
  startSchedulers() {
    console.log('Starting scheduled jobs...');

    // Daily at 9 AM IST (3:30 AM UTC) - Recall check
    cron.schedule('30 3 * * *', async () => {
      console.log('[Scheduler] Running daily recall check...');
      try {
        await this.runRecallCheck();
      } catch (error) {
        console.error('[Scheduler] Recall check error:', error.message);
      }
    });

    // Every hour - Appointment reminders for next 24h
    cron.schedule('0 * * * *', async () => {
      console.log('[Scheduler] Running appointment reminder check...');
      try {
        await this.sendAppointmentReminders();
      } catch (error) {
        console.error('[Scheduler] Appointment reminder error:', error.message);
      }
    });

    console.log('Scheduled jobs started: recall (daily 9AM IST), reminders (hourly)');
  }

  async runRecallCheck() {
    const db = getDb();

    // Get all active clinics
    const clinicsSnap = await db.collection(collections.clinics)
      .where('isActive', '!=', false)
      .limit(100)
      .get();

    for (const clinicDoc of clinicsSnap.docs) {
      const clinic = clinicDoc.data();
      try {
        const queued = await recallService.queueRecallMessages(clinic.id, clinic.name);
        if (queued.length > 0) {
          console.log(`[Recall] Queued ${queued.length} messages for ${clinic.name}`);
        }
      } catch (err) {
        console.error(`[Recall] Error for clinic ${clinic.name}:`, err.message);
      }
    }
  }

  async sendAppointmentReminders() {
    const db = getDb();

    // Get appointments in next 24 hours that haven't been reminded
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const todayStr = now.toISOString().split('T')[0];
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    const appointmentsSnap = await db.collection(collections.appointments)
      .where('date', 'in', [todayStr, tomorrowStr])
      .where('status', 'in', ['booked', 'confirmed'])
      .get();

    let reminderCount = 0;

    for (const doc of appointmentsSnap.docs) {
      const apt = doc.data();

      // Skip if already reminded
      if (apt.reminderSent) continue;

      // Queue reminder message
      try {
        const reminderMsg = `Reminder: You have an appointment at ${apt.clinicName || 'the clinic'} on ${apt.date} at ${apt.time || 'scheduled time'}. Please arrive 10 mins early. Call to reschedule if needed.`;

        await db.collection('recallQueue').doc().set({
          clinicId: apt.clinicId,
          patientId: apt.patientId,
          patientName: apt.patientName,
          phone: apt.patientPhone || '',
          message: reminderMsg,
          type: 'appointment_reminder',
          appointmentId: apt.id,
          status: 'pending',
          createdAt: FieldValue.serverTimestamp()
        });

        // Mark as reminded
        await db.collection(collections.appointments).doc(apt.id).update({
          reminderSent: true,
          reminderSentAt: FieldValue.serverTimestamp()
        });

        reminderCount++;
      } catch (err) {
        console.error(`[Reminder] Error for appointment ${apt.id}:`, err.message);
      }
    }

    if (reminderCount > 0) {
      console.log(`[Reminders] Sent ${reminderCount} appointment reminders`);
    }
  }
}

module.exports = new SchedulerService();
