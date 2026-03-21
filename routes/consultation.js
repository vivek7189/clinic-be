const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const ConsultationAIService = require('../services/clinicai/ConsultationAIService');
const TreatmentPlanAIService = require('../services/clinicai/TreatmentPlanAIService');
const PatientSummaryAIService = require('../services/clinicai/PatientSummaryAIService');
const recallService = require('../services/recallService');

// ICD-10 codes - loaded lazily
let icd10Module = null;
function getICD10() {
  if (!icd10Module) {
    icd10Module = require('../data/icd10-codes');
  }
  return icd10Module;
}

// ============================================================
// PATIENT CONTEXT - Aggregated patient data in one call
// ============================================================
router.get('/:clinicId/patient-context/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    // Parallel fetch all patient data
    const [
      patientDoc,
      clinicalSnapshot,
      prescriptionSnapshot,
      treatmentSnapshot,
      labSnapshot,
      appointmentSnapshot
    ] = await Promise.all([
      db.collection(collections.patients).doc(patientId).get(),
      db.collection(collections.clinicalRecords)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', patientId)
        .orderBy('date', 'desc')
        .limit(20)
        .get(),
      db.collection(collections.prescriptions)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', patientId)
        .orderBy('createdAt', 'desc')
        .limit(20)
        .get(),
      db.collection(collections.treatmentPlans)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', patientId)
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get(),
      db.collection(collections.labWork)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', patientId)
        .orderBy('createdAt', 'desc')
        .limit(10)
        .get(),
      db.collection(collections.appointments)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', patientId)
        .orderBy('date', 'desc')
        .limit(10)
        .get()
    ]);

    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    const patient = patientDoc.data();
    if (patient.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const clinicalRecords = [];
    clinicalSnapshot.forEach(doc => clinicalRecords.push(doc.data()));

    const prescriptions = [];
    prescriptionSnapshot.forEach(doc => prescriptions.push(doc.data()));

    const treatmentPlans = [];
    treatmentSnapshot.forEach(doc => treatmentPlans.push(doc.data()));

    const labWork = [];
    labSnapshot.forEach(doc => labWork.push(doc.data()));

    const appointments = [];
    appointmentSnapshot.forEach(doc => appointments.push(doc.data()));

    // Extract vitals history from clinical records for charting
    const vitalsHistory = clinicalRecords
      .filter(r => r.vitals && (r.vitals.bloodPressure || r.vitals.weight || r.vitals.pulse))
      .map(r => ({
        date: r.date,
        bloodPressure: r.vitals.bloodPressure || '',
        pulse: r.vitals.pulse || '',
        temperature: r.vitals.temperature || '',
        weight: r.vitals.weight || '',
        spo2: r.vitals.spo2 || ''
      }))
      .reverse(); // chronological order for charts

    res.json({
      success: true,
      patient: {
        id: patient.id,
        name: patient.name,
        phone: patient.phone,
        email: patient.email,
        gender: patient.gender,
        dob: patient.dob,
        bloodGroup: patient.bloodGroup,
        allergies: patient.allergies || [],
        medicalHistory: patient.medicalHistory || [],
        tags: patient.tags || [],
        address: patient.address,
        totalRevenue: patient.totalRevenue || 0,
        lastVisit: patient.lastVisit,
        createdAt: patient.createdAt
      },
      clinicalRecords,
      prescriptions,
      treatmentPlans,
      labWork,
      appointments,
      vitalsHistory
    });
  } catch (error) {
    console.error('Get patient context error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch patient context' });
  }
});

// ============================================================
// SESSION MANAGEMENT
// ============================================================

// Create new consultation session
router.post('/:clinicId/session', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, appointmentId } = req.body;

    if (!patientId) {
      return res.status(400).json({ success: false, error: 'Patient ID required' });
    }

    const db = getDb();

    // Get patient name
    const patientDoc = await db.collection(collections.patients).doc(patientId).get();
    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }
    const patient = patientDoc.data();

    // Get doctor info
    let doctorName = req.user.name || '';
    const doctorQuery = await db.collection(collections.doctors)
      .where('userId', '==', req.user.uid)
      .limit(1)
      .get();
    if (!doctorQuery.empty) {
      doctorName = doctorQuery.docs[0].data().name || doctorName;
    }

    const sessionId = uuidv4();
    const session = {
      id: sessionId,
      clinicId,
      patientId,
      patientName: patient.name,
      doctorId: req.user.uid,
      doctorName,
      appointmentId: appointmentId || null,
      status: 'active',
      messages: [],
      soapNotes: { subjective: '', objective: '', assessment: '', plan: '' },
      prescriptions: [],
      vitalsRecorded: null,
      diagnosis: [],
      chiefComplaint: '',
      clinicalRecordId: null,
      prescriptionId: null,
      startedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    };

    await db.collection('consultationSessions').doc(sessionId).set(session);

    res.status(201).json({
      success: true,
      session: {
        id: sessionId,
        patientId,
        patientName: patient.name,
        status: 'active',
        startedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ success: false, error: 'Failed to create session' });
  }
});

// Get session
router.get('/:clinicId/session/:sessionId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, sessionId } = req.params;
    const db = getDb();

    const sessionDoc = await db.collection('consultationSessions').doc(sessionId).get();
    if (!sessionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }

    const session = sessionDoc.data();
    if (session.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    res.json({ success: true, session });
  } catch (error) {
    console.error('Get session error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch session' });
  }
});

// List sessions
router.get('/:clinicId/sessions', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, status, limit = 20 } = req.query;
    const db = getDb();

    let query = db.collection('consultationSessions')
      .where('clinicId', '==', clinicId)
      .where('doctorId', '==', req.user.uid);

    if (patientId) {
      query = query.where('patientId', '==', patientId);
    }
    if (status) {
      query = query.where('status', '==', status);
    }

    const snapshot = await query
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const sessions = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      sessions.push({
        id: data.id,
        patientId: data.patientId,
        patientName: data.patientName,
        status: data.status,
        chiefComplaint: data.chiefComplaint,
        messageCount: (data.messages || []).length,
        startedAt: data.startedAt,
        createdAt: data.createdAt
      });
    });

    res.json({ success: true, sessions });
  } catch (error) {
    console.error('List sessions error:', error);
    res.status(500).json({ success: false, error: 'Failed to list sessions' });
  }
});

// ============================================================
// CORE: Process doctor input with AI
// ============================================================
router.post('/:clinicId/session/:sessionId/process', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, sessionId } = req.params;
    const { input, inputType = 'text' } = req.body;

    if (!input || !input.trim()) {
      return res.status(400).json({ success: false, error: 'Input required' });
    }

    const db = getDb();

    // Get session
    const sessionDoc = await db.collection('consultationSessions').doc(sessionId).get();
    if (!sessionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    const session = sessionDoc.data();
    if (session.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Get patient context
    const patientDoc = await db.collection(collections.patients).doc(session.patientId).get();
    const patient = patientDoc.exists ? patientDoc.data() : { name: session.patientName };

    // Get recent clinical records and prescriptions for context
    const [clinicalSnap, rxSnap, treatmentSnap, labSnap] = await Promise.all([
      db.collection(collections.clinicalRecords)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', session.patientId)
        .orderBy('date', 'desc')
        .limit(5)
        .get(),
      db.collection(collections.prescriptions)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', session.patientId)
        .orderBy('createdAt', 'desc')
        .limit(3)
        .get(),
      db.collection(collections.treatmentPlans)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', session.patientId)
        .orderBy('createdAt', 'desc')
        .limit(5)
        .get(),
      db.collection(collections.labWork)
        .where('clinicId', '==', clinicId)
        .where('patientId', '==', session.patientId)
        .orderBy('createdAt', 'desc')
        .limit(5)
        .get()
    ]);

    const clinicalRecords = [];
    clinicalSnap.forEach(doc => clinicalRecords.push(doc.data()));
    const prescriptions = [];
    rxSnap.forEach(doc => prescriptions.push(doc.data()));
    const treatmentPlans = [];
    treatmentSnap.forEach(doc => treatmentPlans.push(doc.data()));
    const labWork = [];
    labSnap.forEach(doc => labWork.push(doc.data()));

    const patientContext = {
      patient,
      clinicalRecords,
      prescriptions,
      treatmentPlans,
      labWork
    };

    // Get doctor info
    const doctorInfo = { name: session.doctorName };
    const doctorQuery = await db.collection(collections.doctors)
      .where('userId', '==', req.user.uid)
      .limit(1)
      .get();
    if (!doctorQuery.empty) {
      const doc = doctorQuery.docs[0].data();
      doctorInfo.name = doc.name || doctorInfo.name;
      doctorInfo.qualification = doc.qualification;
    }

    // Get clinic type for dental-specific AI
    let clinicType = 'general';
    try {
      const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
      if (clinicDoc.exists) clinicType = clinicDoc.data().clinicType || 'general';
    } catch (e) {}

    // Process with AI
    const result = await ConsultationAIService.processInput({
      clinicId,
      sessionId,
      input,
      inputType,
      patientContext,
      sessionHistory: session.messages || [],
      currentSoapNotes: session.soapNotes || {},
      doctorInfo,
      clinicType
    });

    // Update session with new messages
    const userMessage = {
      id: uuidv4(),
      role: 'user',
      content: input,
      timestamp: new Date().toISOString(),
      isVoice: inputType === 'voice',
      mode: result.detectedMode
    };

    const assistantMessage = {
      id: uuidv4(),
      role: 'assistant',
      content: result.response,
      timestamp: new Date().toISOString(),
      mode: result.detectedMode,
      structuredData: result.structuredData
    };

    // Build session updates
    const sessionUpdates = {
      messages: FieldValue.arrayUnion(userMessage, assistantMessage),
      updatedAt: FieldValue.serverTimestamp()
    };

    // Update SOAP notes if clinical note mode
    if (result.detectedMode === 'clinical_note' && result.structuredData?.soapNotes) {
      const newSoap = result.structuredData.soapNotes;
      const currentSoap = session.soapNotes || {};
      sessionUpdates.soapNotes = {
        subjective: newSoap.subjective || currentSoap.subjective || '',
        objective: newSoap.objective || currentSoap.objective || '',
        assessment: newSoap.assessment || currentSoap.assessment || '',
        plan: newSoap.plan || currentSoap.plan || ''
      };
    }

    // Update prescriptions if prescription mode
    if (result.detectedMode === 'prescription' && result.structuredData?.medicines) {
      const currentRx = session.prescriptions || [];
      // Merge new medicines into current prescription list
      const existingMedicines = currentRx.length > 0 ? currentRx[0].medicines || [] : [];
      const newMedicines = [...existingMedicines, ...result.structuredData.medicines];
      sessionUpdates.prescriptions = [{
        medicines: newMedicines,
        advice: '',
        diagnosis: session.diagnosis || [],
        savedToDB: false
      }];
    }

    // Update diagnosis if diagnosis mode
    if (result.detectedMode === 'diagnosis' && result.structuredData?.icd10) {
      const currentDiagnosis = session.diagnosis || [];
      const newDiagnoses = (result.structuredData.diagnosis || []).concat(
        (result.structuredData.icd10 || []).map(c => `${c.code}: ${c.description}`)
      );
      const mergedDiagnosis = [...new Set([...currentDiagnosis, ...newDiagnoses])];
      sessionUpdates.diagnosis = mergedDiagnosis;
    }

    // Update vitals if vitals mode
    if (result.detectedMode === 'vitals' && result.structuredData?.vitals) {
      const currentVitals = session.vitalsRecorded || {};
      const newVitals = result.structuredData.vitals;
      sessionUpdates.vitalsRecorded = {
        bloodPressure: newVitals.bloodPressure || currentVitals.bloodPressure || '',
        pulse: newVitals.pulse || currentVitals.pulse || '',
        temperature: newVitals.temperature || currentVitals.temperature || '',
        weight: newVitals.weight || currentVitals.weight || '',
        height: newVitals.height || currentVitals.height || '',
        spo2: newVitals.spo2 || currentVitals.spo2 || '',
        recordedAt: new Date().toISOString()
      };
    }

    await db.collection('consultationSessions').doc(sessionId).update(sessionUpdates);

    // Build response with updated session state
    const updatedSession = {};
    if (sessionUpdates.soapNotes) updatedSession.soapNotes = sessionUpdates.soapNotes;
    if (sessionUpdates.prescriptions) updatedSession.prescriptions = sessionUpdates.prescriptions;
    if (sessionUpdates.vitalsRecorded) updatedSession.vitalsRecorded = sessionUpdates.vitalsRecorded;

    res.json({
      success: true,
      response: result.response,
      detectedMode: result.detectedMode,
      structuredData: result.structuredData,
      updatedSession,
      audioBase64: result.audioBase64 || null
    });
  } catch (error) {
    console.error('Process input error:', error);
    res.status(500).json({ success: false, error: 'Failed to process input' });
  }
});

// ============================================================
// SAVE NOTES - Persist to clinicalRecords collection
// ============================================================
router.post('/:clinicId/session/:sessionId/save-notes', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, sessionId } = req.params;
    const { soapNotes, diagnosis, chiefComplaint, vitals } = req.body;
    const db = getDb();

    const sessionDoc = await db.collection('consultationSessions').doc(sessionId).get();
    if (!sessionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    const session = sessionDoc.data();
    if (session.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const soap = soapNotes || session.soapNotes || {};
    const recordId = uuidv4();

    const record = {
      id: recordId,
      clinicId,
      patientId: session.patientId,
      doctorId: req.user.uid,
      appointmentId: session.appointmentId || null,
      date: new Date().toISOString().split('T')[0],
      chiefComplaint: chiefComplaint || session.chiefComplaint || soap.subjective || '',
      symptoms: [],
      vitals: vitals || session.vitalsRecorded || {
        bloodPressure: '', pulse: '', temperature: '', weight: '', height: '', spo2: ''
      },
      examination: soap.objective || '',
      diagnosis: diagnosis || session.diagnosis || [],
      dentalChart: null,
      images: [],
      notes: `S: ${soap.subjective || ''}\nO: ${soap.objective || ''}\nA: ${soap.assessment || ''}\nP: ${soap.plan || ''}`,
      prescriptionId: session.prescriptionId || null,
      consultationSessionId: sessionId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.clinicalRecords).doc(recordId).set(record);

    // Update patient's last visit
    await db.collection(collections.patients).doc(session.patientId).update({
      lastVisit: record.date,
      updatedAt: FieldValue.serverTimestamp()
    });

    // Update appointment if linked
    if (session.appointmentId) {
      await db.collection(collections.appointments).doc(session.appointmentId).update({
        clinicalRecordId: recordId,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    // Update session
    await db.collection('consultationSessions').doc(sessionId).update({
      clinicalRecordId: recordId,
      chiefComplaint: record.chiefComplaint,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.status(201).json({
      success: true,
      recordId,
      message: 'Clinical notes saved'
    });
  } catch (error) {
    console.error('Save notes error:', error);
    res.status(500).json({ success: false, error: 'Failed to save notes' });
  }
});

// ============================================================
// SAVE PRESCRIPTION - Persist to prescriptions collection
// ============================================================
router.post('/:clinicId/session/:sessionId/save-prescription', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, sessionId } = req.params;
    const { medicines, advice, diagnosis, followUpDate } = req.body;
    const db = getDb();

    const sessionDoc = await db.collection('consultationSessions').doc(sessionId).get();
    if (!sessionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    const session = sessionDoc.data();
    if (session.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const medsToSave = medicines || (session.prescriptions?.[0]?.medicines) || [];
    if (medsToSave.length === 0) {
      return res.status(400).json({ success: false, error: 'No medicines to save' });
    }

    const prescriptionId = uuidv4();

    // Format medicines (match existing prescriptions schema)
    const formattedMedicines = medsToSave.map((m, index) => ({
      id: uuidv4(),
      index,
      name: m.name,
      dosage: m.dosage || '',
      frequency: m.frequency || '',
      duration: m.duration || '',
      instructions: m.instructions || '',
      beforeAfterFood: m.beforeAfterFood || 'after'
    }));

    // Get doctor info
    let doctorId = req.user.uid;
    let doctorName = session.doctorName || '';
    const doctorQuery = await db.collection(collections.doctors)
      .where('userId', '==', req.user.uid)
      .limit(1)
      .get();
    if (!doctorQuery.empty) {
      const doc = doctorQuery.docs[0].data();
      doctorId = doc.id;
      doctorName = doc.name || doctorName;
    }

    const prescription = {
      id: prescriptionId,
      clinicId,
      patientId: session.patientId,
      patientName: session.patientName,
      doctorId,
      doctorName,
      appointmentId: session.appointmentId || null,
      date: new Date().toISOString().split('T')[0],
      medicines: formattedMedicines,
      diagnosis: diagnosis || session.diagnosis || [],
      advice: advice || '',
      followUpDate: followUpDate || null,
      templateId: null,
      printedAt: null,
      sharedAt: null,
      consultationSessionId: sessionId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.prescriptions).doc(prescriptionId).set(prescription);

    // Update session
    await db.collection('consultationSessions').doc(sessionId).update({
      prescriptionId,
      updatedAt: FieldValue.serverTimestamp()
    });

    // Update clinical record if exists
    if (session.clinicalRecordId) {
      await db.collection(collections.clinicalRecords).doc(session.clinicalRecordId).update({
        prescriptionId,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    res.status(201).json({
      success: true,
      prescriptionId,
      message: 'Prescription saved'
    });
  } catch (error) {
    console.error('Save prescription error:', error);
    res.status(500).json({ success: false, error: 'Failed to save prescription' });
  }
});

// ============================================================
// COMPLETE SESSION
// ============================================================
router.post('/:clinicId/session/:sessionId/complete', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, sessionId } = req.params;
    const db = getDb();

    const sessionDoc = await db.collection('consultationSessions').doc(sessionId).get();
    if (!sessionDoc.exists) {
      return res.status(404).json({ success: false, error: 'Session not found' });
    }
    const session = sessionDoc.data();
    if (session.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await db.collection('consultationSessions').doc(sessionId).update({
      status: 'completed',
      completedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    // Update appointment status if linked
    if (session.appointmentId) {
      await db.collection(collections.appointments).doc(session.appointmentId).update({
        status: 'completed',
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    res.json({
      success: true,
      message: 'Session completed'
    });
  } catch (error) {
    console.error('Complete session error:', error);
    res.status(500).json({ success: false, error: 'Failed to complete session' });
  }
});

// ============================================================
// ICD-10 CODE SEARCH
// ============================================================
router.get('/:clinicId/icd10/search', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { q, category } = req.query;
    const { searchICD10, ICD10_CATEGORIES } = getICD10();

    if (!q && !category) {
      return res.json({ success: true, codes: [], categories: ICD10_CATEGORIES });
    }

    let results = searchICD10(q || '');
    if (category) {
      results = results.filter(c => c.category === category);
    }

    res.json({ success: true, codes: results.slice(0, 30), categories: ICD10_CATEGORIES });
  } catch (error) {
    console.error('ICD-10 search error:', error);
    res.status(500).json({ success: false, error: 'Failed to search ICD-10 codes' });
  }
});

// ============================================================
// AI TREATMENT PLAN GENERATOR
// ============================================================
router.post('/:clinicId/treatment-plan/generate', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, condition, notes } = req.body;

    if (!patientId || !condition) {
      return res.status(400).json({ success: false, error: 'Patient ID and condition required' });
    }

    const db = getDb();

    // Get patient context
    const [patientDoc, clinicalSnap, rxSnap, clinicDoc, doctorQuery] = await Promise.all([
      db.collection(collections.patients).doc(patientId).get(),
      db.collection(collections.clinicalRecords).where('clinicId', '==', clinicId).where('patientId', '==', patientId).orderBy('date', 'desc').limit(5).get(),
      db.collection(collections.prescriptions).where('clinicId', '==', clinicId).where('patientId', '==', patientId).orderBy('createdAt', 'desc').limit(3).get(),
      db.collection(collections.clinics).doc(clinicId).get(),
      db.collection(collections.doctors).where('userId', '==', req.user.uid).limit(1).get()
    ]);

    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    const clinicalRecords = [];
    clinicalSnap.forEach(doc => clinicalRecords.push(doc.data()));
    const prescriptions = [];
    rxSnap.forEach(doc => prescriptions.push(doc.data()));

    const patientContext = { patient: patientDoc.data(), clinicalRecords, prescriptions };
    const clinicType = clinicDoc.exists ? clinicDoc.data().clinicType || 'general' : 'general';
    const doctorInfo = !doctorQuery.empty ? doctorQuery.docs[0].data() : { name: req.user.name };

    const plan = await TreatmentPlanAIService.generatePlan({
      condition,
      patientContext,
      clinicType,
      doctorInfo,
      additionalNotes: notes
    });

    // Save as draft treatment plan
    const planId = uuidv4();
    const treatmentPlan = {
      id: planId,
      clinicId,
      patientId,
      patientName: patientDoc.data().name,
      name: plan.planName || condition,
      condition: plan.condition,
      icd10Code: plan.icd10Code || null,
      status: 'pending',
      source: 'ai_generated',
      treatments: (plan.phases || []).flatMap(phase =>
        (phase.steps || []).map(step => ({
          name: step.procedure,
          notes: step.notes,
          cost: step.estimatedCost || 0,
          sessions: 1,
          completedSessions: 0,
          status: 'pending',
          phase: phase.phaseName
        }))
      ),
      aiPlan: plan,
      totalCost: plan.totalEstimatedCost || 0,
      discount: 0,
      finalCost: plan.totalEstimatedCost || 0,
      notes: notes || '',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.treatmentPlans).doc(planId).set(treatmentPlan);

    res.status(201).json({
      success: true,
      planId,
      plan,
      treatmentPlan
    });
  } catch (error) {
    console.error('Generate treatment plan error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate treatment plan' });
  }
});

// ============================================================
// AI PATIENT SUMMARY
// ============================================================
router.post('/:clinicId/patient-summary', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { patientId, summaryType, additionalNotes } = req.body;

    if (!patientId || !summaryType) {
      return res.status(400).json({ success: false, error: 'Patient ID and summary type required' });
    }

    const validTypes = ['referral_letter', 'discharge_summary', 'treatment_summary'];
    if (!validTypes.includes(summaryType)) {
      return res.status(400).json({ success: false, error: `Invalid type. Use: ${validTypes.join(', ')}` });
    }

    const db = getDb();

    const [patientDoc, clinicalSnap, rxSnap, treatmentSnap, labSnap, clinicDoc, doctorQuery] = await Promise.all([
      db.collection(collections.patients).doc(patientId).get(),
      db.collection(collections.clinicalRecords).where('clinicId', '==', clinicId).where('patientId', '==', patientId).orderBy('date', 'desc').limit(10).get(),
      db.collection(collections.prescriptions).where('clinicId', '==', clinicId).where('patientId', '==', patientId).orderBy('createdAt', 'desc').limit(5).get(),
      db.collection(collections.treatmentPlans).where('clinicId', '==', clinicId).where('patientId', '==', patientId).orderBy('createdAt', 'desc').limit(5).get(),
      db.collection(collections.labWork).where('clinicId', '==', clinicId).where('patientId', '==', patientId).orderBy('createdAt', 'desc').limit(10).get(),
      db.collection(collections.clinics).doc(clinicId).get(),
      db.collection(collections.doctors).where('userId', '==', req.user.uid).limit(1).get()
    ]);

    if (!patientDoc.exists) {
      return res.status(404).json({ success: false, error: 'Patient not found' });
    }

    const clinicalRecords = [];
    clinicalSnap.forEach(doc => clinicalRecords.push(doc.data()));
    const prescriptions = [];
    rxSnap.forEach(doc => prescriptions.push(doc.data()));
    const treatmentPlans = [];
    treatmentSnap.forEach(doc => treatmentPlans.push(doc.data()));
    const labWork = [];
    labSnap.forEach(doc => labWork.push(doc.data()));

    const patientContext = { patient: patientDoc.data(), clinicalRecords, prescriptions, treatmentPlans, labWork };
    const clinicInfo = clinicDoc.exists ? clinicDoc.data() : {};
    const doctorInfo = !doctorQuery.empty ? doctorQuery.docs[0].data() : { name: req.user.name };

    const result = await PatientSummaryAIService.generateSummary({
      type: summaryType,
      patientContext,
      clinicInfo,
      doctorInfo,
      additionalNotes
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Generate patient summary error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate summary' });
  }
});

// ============================================================
// RECALL OPPORTUNITIES
// ============================================================
router.get('/:clinicId/recall/opportunities', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const opportunities = await recallService.getRecallOpportunities(clinicId);
    res.json({ success: true, ...opportunities });
  } catch (error) {
    console.error('Get recall opportunities error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch recall opportunities' });
  }
});

module.exports = router;
