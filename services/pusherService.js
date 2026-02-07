const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID || '',
  key: process.env.PUSHER_KEY || '',
  secret: process.env.PUSHER_SECRET || '',
  cluster: process.env.PUSHER_CLUSTER || 'ap2',
  useTLS: true
});

const triggerClinicEvent = async (clinicId, eventName, data) => {
  try {
    const channelName = `clinic-${clinicId}`;
    await pusher.trigger(channelName, eventName, {
      ...data,
      timestamp: new Date().toISOString()
    });
    console.log(`Pusher: Event '${eventName}' triggered on channel '${channelName}'`);
  } catch (error) {
    console.error('Pusher Error:', error.message);
  }
};

const notifyAppointmentCreated = async (clinicId, appointment) => {
  await triggerClinicEvent(clinicId, 'appointment-created', {
    appointmentId: appointment.id,
    patientId: appointment.patientId,
    patientName: appointment.patientName,
    doctorId: appointment.doctorId,
    date: appointment.date,
    time: appointment.time,
    type: appointment.type,
    status: appointment.status
  });
};

const notifyAppointmentUpdated = async (clinicId, appointmentId, data) => {
  await triggerClinicEvent(clinicId, 'appointment-updated', {
    appointmentId,
    ...data
  });
};

const notifyAppointmentStatusChanged = async (clinicId, appointmentId, status) => {
  await triggerClinicEvent(clinicId, 'appointment-status-changed', {
    appointmentId,
    status
  });
};

const notifyPatientCheckedIn = async (clinicId, appointmentId, patientData) => {
  await triggerClinicEvent(clinicId, 'patient-checked-in', {
    appointmentId,
    ...patientData
  });
};

const notifyNewPatient = async (clinicId, patient) => {
  await triggerClinicEvent(clinicId, 'patient-created', {
    patientId: patient.id,
    name: patient.name,
    phone: patient.phone
  });
};

const notifyPaymentReceived = async (clinicId, payment) => {
  await triggerClinicEvent(clinicId, 'payment-received', {
    paymentId: payment.id,
    invoiceId: payment.invoiceId,
    amount: payment.amount,
    method: payment.method,
    patientId: payment.patientId
  });
};

const notifyLabWorkUpdated = async (clinicId, labWork) => {
  await triggerClinicEvent(clinicId, 'labwork-updated', {
    labWorkId: labWork.id,
    patientId: labWork.patientId,
    status: labWork.status,
    type: labWork.type
  });
};

const notifyInventoryLow = async (clinicId, item) => {
  await triggerClinicEvent(clinicId, 'inventory-low', {
    itemId: item.id,
    name: item.name,
    currentStock: item.currentStock,
    reorderLevel: item.reorderLevel
  });
};

const notifyTreatmentCompleted = async (clinicId, treatment) => {
  await triggerClinicEvent(clinicId, 'treatment-completed', {
    treatmentPlanId: treatment.treatmentPlanId,
    patientId: treatment.patientId,
    treatmentName: treatment.name
  });
};

module.exports = {
  pusher,
  triggerClinicEvent,
  notifyAppointmentCreated,
  notifyAppointmentUpdated,
  notifyAppointmentStatusChanged,
  notifyPatientCheckedIn,
  notifyNewPatient,
  notifyPaymentReceived,
  notifyLabWorkUpdated,
  notifyInventoryLow,
  notifyTreatmentCompleted
};
