const express = require('express');
const router = express.Router();
const { getDb, collections } = require('../firebase');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const pdfService = require('../services/pdfService');

// Generate Prescription PDF
router.post('/:clinicId/prescription/:prescriptionId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, prescriptionId } = req.params;
    const db = getDb();

    // Fetch prescription, patient, doctor, clinic in parallel
    const prescriptionDoc = await db.collection(collections.prescriptions).doc(prescriptionId).get();
    if (!prescriptionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Prescription not found' });
    }
    const prescription = prescriptionDoc.data();
    if (prescription.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const [patientDoc, clinicDoc] = await Promise.all([
      db.collection(collections.patients).doc(prescription.patientId).get(),
      db.collection(collections.clinics).doc(clinicId).get()
    ]);

    const patient = patientDoc.exists ? patientDoc.data() : null;
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    // Get doctor info
    let doctor = null;
    if (prescription.doctorId) {
      const doctorDoc = await db.collection(collections.doctors).doc(prescription.doctorId).get();
      if (doctorDoc.exists) {
        doctor = doctorDoc.data();
      }
    }

    const pdfBuffer = await pdfService.generatePrescriptionPDF({
      prescription,
      patient,
      doctor,
      clinic
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="prescription-${prescriptionId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Generate prescription PDF error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate PDF' });
  }
});

// Generate Clinical Notes PDF
router.post('/:clinicId/clinical-notes/:recordId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, recordId } = req.params;
    const db = getDb();

    const recordDoc = await db.collection(collections.clinicalRecords).doc(recordId).get();
    if (!recordDoc.exists) {
      return res.status(404).json({ success: false, error: 'Record not found' });
    }
    const record = recordDoc.data();
    if (record.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const [patientDoc, clinicDoc] = await Promise.all([
      db.collection(collections.patients).doc(record.patientId).get(),
      db.collection(collections.clinics).doc(clinicId).get()
    ]);

    const patient = patientDoc.exists ? patientDoc.data() : null;
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    let doctor = null;
    if (record.doctorId) {
      // Try doctors collection first, then users
      const doctorDoc = await db.collection(collections.doctors).doc(record.doctorId).get();
      if (doctorDoc.exists) {
        doctor = doctorDoc.data();
      }
    }

    const pdfBuffer = await pdfService.generateClinicalNotesPDF({
      record,
      patient,
      doctor,
      clinic
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="clinical-notes-${recordId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Generate clinical notes PDF error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate PDF' });
  }
});

// Generate Invoice PDF
router.post('/:clinicId/invoice/:invoiceId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, invoiceId } = req.params;
    const db = getDb();

    const invoiceDoc = await db.collection(collections.invoices).doc(invoiceId).get();
    if (!invoiceDoc.exists) {
      return res.status(404).json({ success: false, error: 'Invoice not found' });
    }
    const invoice = { id: invoiceDoc.id, ...invoiceDoc.data() };
    if (invoice.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const [patientDoc, clinicDoc] = await Promise.all([
      db.collection(collections.patients).doc(invoice.patientId).get(),
      db.collection(collections.clinics).doc(clinicId).get()
    ]);

    const patient = patientDoc.exists ? patientDoc.data() : null;
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    const pdfBuffer = await pdfService.generateInvoicePDF({
      invoice,
      patient,
      clinic
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="invoice-${invoice.invoiceNumber || invoiceId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Generate invoice PDF error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate PDF' });
  }
});

// Generate Patient Summary PDF
router.post('/:clinicId/patient-summary/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { summary, type } = req.body;

    if (!summary) {
      return res.status(400).json({ success: false, error: 'Summary content required' });
    }

    const db = getDb();

    const [patientDoc, clinicDoc] = await Promise.all([
      db.collection(collections.patients).doc(patientId).get(),
      db.collection(collections.clinics).doc(clinicId).get()
    ]);

    const patient = patientDoc.exists ? patientDoc.data() : null;
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    const pdfBuffer = await pdfService.generateSummaryPDF({
      summary,
      patient,
      clinic,
      type: type || 'treatment_summary'
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="patient-summary-${patientId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Generate patient summary PDF error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate PDF' });
  }
});

module.exports = router;
