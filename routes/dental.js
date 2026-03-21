const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { CDT_CODES, CDT_CATEGORIES, DENTAL_TEMPLATES } = require('../data/cdt-codes');

// ============================================================
// DENTAL CHART
// ============================================================

// FDI tooth map for adult dentition
const ADULT_TEETH = {
  // Upper Right Quadrant (1)
  11: 'Upper Right Central Incisor', 12: 'Upper Right Lateral Incisor',
  13: 'Upper Right Canine', 14: 'Upper Right First Premolar',
  15: 'Upper Right Second Premolar', 16: 'Upper Right First Molar',
  17: 'Upper Right Second Molar', 18: 'Upper Right Third Molar',
  // Upper Left Quadrant (2)
  21: 'Upper Left Central Incisor', 22: 'Upper Left Lateral Incisor',
  23: 'Upper Left Canine', 24: 'Upper Left First Premolar',
  25: 'Upper Left Second Premolar', 26: 'Upper Left First Molar',
  27: 'Upper Left Second Molar', 28: 'Upper Left Third Molar',
  // Lower Left Quadrant (3)
  31: 'Lower Left Central Incisor', 32: 'Lower Left Lateral Incisor',
  33: 'Lower Left Canine', 34: 'Lower Left First Premolar',
  35: 'Lower Left Second Premolar', 36: 'Lower Left First Molar',
  37: 'Lower Left Second Molar', 38: 'Lower Left Third Molar',
  // Lower Right Quadrant (4)
  41: 'Lower Right Central Incisor', 42: 'Lower Right Lateral Incisor',
  43: 'Lower Right Canine', 44: 'Lower Right First Premolar',
  45: 'Lower Right Second Premolar', 46: 'Lower Right First Molar',
  47: 'Lower Right Second Molar', 48: 'Lower Right Third Molar',
};

const CHILD_TEETH = {
  51: 'Upper Right Central Incisor (Primary)', 52: 'Upper Right Lateral Incisor (Primary)',
  53: 'Upper Right Canine (Primary)', 54: 'Upper Right First Molar (Primary)',
  55: 'Upper Right Second Molar (Primary)',
  61: 'Upper Left Central Incisor (Primary)', 62: 'Upper Left Lateral Incisor (Primary)',
  63: 'Upper Left Canine (Primary)', 64: 'Upper Left First Molar (Primary)',
  65: 'Upper Left Second Molar (Primary)',
  71: 'Lower Left Central Incisor (Primary)', 72: 'Lower Left Lateral Incisor (Primary)',
  73: 'Lower Left Canine (Primary)', 74: 'Lower Left First Molar (Primary)',
  75: 'Lower Left Second Molar (Primary)',
  81: 'Lower Right Central Incisor (Primary)', 82: 'Lower Right Lateral Incisor (Primary)',
  83: 'Lower Right Canine (Primary)', 84: 'Lower Right First Molar (Primary)',
  85: 'Lower Right Second Molar (Primary)',
};

// Create blank dental chart
function createBlankChart(chartType = 'adult') {
  const teethMap = chartType === 'child' ? CHILD_TEETH : ADULT_TEETH;
  const teeth = {};
  for (const [num, name] of Object.entries(teethMap)) {
    teeth[num] = {
      number: parseInt(num),
      name,
      status: 'present',
      conditions: [],
      treatments: [],
      prosthetic: null,
      rootCanal: null,
      mobility: null,
      notes: '',
    };
  }
  return {
    chartType,
    lastUpdated: new Date().toISOString(),
    teeth,
  };
}

// GET dental chart for a patient
router.get('/:clinicId/chart/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'dental_chart')
      .orderBy('updatedAt', 'desc')
      .limit(1)
      .get();

    if (snapshot.empty) {
      // Return blank chart
      return res.json({
        success: true,
        chart: null,
        message: 'No dental chart found. Start a new one.',
      });
    }

    const chart = snapshot.docs[0].data();
    res.json({ success: true, chart });
  } catch (error) {
    console.error('Get dental chart error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST create/update dental chart
router.post('/:clinicId/chart/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { chartType = 'adult', teeth } = req.body;
    const db = getDb();

    // Check if chart exists
    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'dental_chart')
      .limit(1)
      .get();

    let chartId;
    const chartData = {
      chartType,
      lastUpdated: new Date().toISOString(),
      teeth: teeth || createBlankChart(chartType).teeth,
    };

    if (snapshot.empty) {
      // Create new
      chartId = uuidv4();
      await db.collection(collections.dentalRecords).doc(chartId).set({
        id: chartId,
        clinicId,
        patientId,
        type: 'dental_chart',
        data: chartData,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid,
      });
    } else {
      // Update existing
      chartId = snapshot.docs[0].id;
      await db.collection(collections.dentalRecords).doc(chartId).update({
        data: chartData,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    res.json({
      success: true,
      chartId,
      chart: { id: chartId, clinicId, patientId, type: 'dental_chart', data: chartData },
    });
  } catch (error) {
    console.error('Save dental chart error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST add condition to a tooth
router.post('/:clinicId/chart/:patientId/tooth/:toothNumber/condition', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId, toothNumber } = req.params;
    const { type, surfaces, severity, notes } = req.body;
    const db = getDb();

    // Get existing chart
    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'dental_chart')
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({ success: false, error: 'Dental chart not found. Create one first.' });
    }

    const doc = snapshot.docs[0];
    const chart = doc.data();
    const toothData = chart.data.teeth[toothNumber];

    if (!toothData) {
      return res.status(400).json({ success: false, error: `Tooth ${toothNumber} not found in chart.` });
    }

    const condition = {
      id: uuidv4(),
      type,
      surfaces: surfaces || [],
      severity: severity || 'moderate',
      notes: notes || '',
      diagnosedDate: new Date().toISOString(),
      diagnosedBy: req.user.uid,
    };

    toothData.conditions.push(condition);
    chart.data.teeth[toothNumber] = toothData;
    chart.data.lastUpdated = new Date().toISOString();

    await db.collection(collections.dentalRecords).doc(doc.id).update({
      data: chart.data,
      updatedAt: FieldValue.serverTimestamp(),
    });

    res.json({ success: true, condition, tooth: toothData });
  } catch (error) {
    console.error('Add tooth condition error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST add treatment to a tooth
router.post('/:clinicId/chart/:patientId/tooth/:toothNumber/treatment', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId, toothNumber } = req.params;
    const { cdtCode, procedure, surfaces, status, cost, notes, treatmentPlanId } = req.body;
    const db = getDb();

    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'dental_chart')
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({ success: false, error: 'Dental chart not found.' });
    }

    const doc = snapshot.docs[0];
    const chart = doc.data();
    const toothData = chart.data.teeth[toothNumber];

    if (!toothData) {
      return res.status(400).json({ success: false, error: `Tooth ${toothNumber} not found.` });
    }

    const treatment = {
      id: uuidv4(),
      cdtCode: cdtCode || '',
      procedure: procedure || '',
      surfaces: surfaces || [],
      status: status || 'planned',
      date: new Date().toISOString(),
      cost: cost || 0,
      notes: notes || '',
      treatmentPlanId: treatmentPlanId || null,
      doctorId: req.user.uid,
    };

    toothData.treatments.push(treatment);
    chart.data.teeth[toothNumber] = toothData;
    chart.data.lastUpdated = new Date().toISOString();

    await db.collection(collections.dentalRecords).doc(doc.id).update({
      data: chart.data,
      updatedAt: FieldValue.serverTimestamp(),
    });

    res.json({ success: true, treatment, tooth: toothData });
  } catch (error) {
    console.error('Add tooth treatment error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// PATCH update tooth status
router.patch('/:clinicId/chart/:patientId/tooth/:toothNumber', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId, toothNumber } = req.params;
    const { status, mobility, notes, prosthetic, rootCanal } = req.body;
    const db = getDb();

    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'dental_chart')
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.status(404).json({ success: false, error: 'Dental chart not found.' });
    }

    const doc = snapshot.docs[0];
    const chart = doc.data();
    const toothData = chart.data.teeth[toothNumber];

    if (!toothData) {
      return res.status(400).json({ success: false, error: `Tooth ${toothNumber} not found.` });
    }

    if (status !== undefined) toothData.status = status;
    if (mobility !== undefined) toothData.mobility = mobility;
    if (notes !== undefined) toothData.notes = notes;
    if (prosthetic !== undefined) toothData.prosthetic = prosthetic;
    if (rootCanal !== undefined) toothData.rootCanal = rootCanal;

    chart.data.teeth[toothNumber] = toothData;
    chart.data.lastUpdated = new Date().toISOString();

    await db.collection(collections.dentalRecords).doc(doc.id).update({
      data: chart.data,
      updatedAt: FieldValue.serverTimestamp(),
    });

    res.json({ success: true, tooth: toothData });
  } catch (error) {
    console.error('Update tooth error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// PERIODONTAL CHART
// ============================================================

// GET periodontal records
router.get('/:clinicId/periodontal/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { limit = 10 } = req.query;
    const db = getDb();

    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'periodontal')
      .orderBy('createdAt', 'desc')
      .limit(parseInt(limit))
      .get();

    const records = [];
    snapshot.forEach(doc => records.push(doc.data()));

    res.json({ success: true, records });
  } catch (error) {
    console.error('Get periodontal records error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST save periodontal chart
router.post('/:clinicId/periodontal/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { teeth } = req.body;
    const db = getDb();

    const recordId = uuidv4();
    const record = {
      id: recordId,
      clinicId,
      patientId,
      type: 'periodontal',
      data: {
        date: new Date().toISOString(),
        teeth: teeth || {},
      },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid,
    };

    await db.collection(collections.dentalRecords).doc(recordId).set(record);

    res.json({ success: true, record });
  } catch (error) {
    console.error('Save periodontal chart error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// CDT CODES
// ============================================================

// GET search CDT codes
router.get('/:clinicId/cdt-codes', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { q, category } = req.query;

    let results = CDT_CODES;

    if (category) {
      results = results.filter(c => c.category === category);
    }

    if (q) {
      const query = q.toLowerCase();
      results = results.filter(c =>
        c.code.toLowerCase().includes(query) ||
        c.name.toLowerCase().includes(query)
      );
    }

    res.json({
      success: true,
      codes: results,
      categories: CDT_CATEGORIES,
      total: results.length,
    });
  } catch (error) {
    console.error('CDT codes search error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// DENTAL TEMPLATES
// ============================================================

// GET dental procedure templates
router.get('/:clinicId/templates', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    res.json({
      success: true,
      templates: DENTAL_TEMPLATES,
    });
  } catch (error) {
    console.error('Get dental templates error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// ORTHODONTIC TRACKING
// ============================================================

// GET orthodontic records
router.get('/:clinicId/ortho/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'orthodontic')
      .orderBy('createdAt', 'desc')
      .limit(1)
      .get();

    if (snapshot.empty) {
      return res.json({ success: true, record: null });
    }

    res.json({ success: true, record: snapshot.docs[0].data() });
  } catch (error) {
    console.error('Get ortho record error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST save orthodontic milestone
router.post('/:clinicId/ortho/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { treatmentType, startDate, expectedDuration, milestones, currentPhase, alignerInfo, notes } = req.body;
    const db = getDb();

    // Check if existing record
    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'orthodontic')
      .limit(1)
      .get();

    const data = {
      treatmentType: treatmentType || 'braces', // braces | aligners | retainer
      startDate: startDate || new Date().toISOString(),
      expectedDuration: expectedDuration || '18 months',
      milestones: milestones || [],
      currentPhase: currentPhase || 'initial',
      alignerInfo: alignerInfo || null, // { currentTray, totalTrays, changeFrequency }
      notes: notes || '',
    };

    let recordId;

    if (snapshot.empty) {
      recordId = uuidv4();
      await db.collection(collections.dentalRecords).doc(recordId).set({
        id: recordId,
        clinicId,
        patientId,
        type: 'orthodontic',
        data,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid,
      });
    } else {
      recordId = snapshot.docs[0].id;
      await db.collection(collections.dentalRecords).doc(recordId).update({
        data,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    res.json({ success: true, recordId, data });
  } catch (error) {
    console.error('Save ortho record error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// IMPLANT TRACKING
// ============================================================

// GET implant records
router.get('/:clinicId/implant/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.dentalRecords)
      .where('clinicId', '==', clinicId)
      .where('patientId', '==', patientId)
      .where('type', '==', 'implant')
      .orderBy('createdAt', 'desc')
      .get();

    const records = [];
    snapshot.forEach(doc => records.push(doc.data()));

    res.json({ success: true, records });
  } catch (error) {
    console.error('Get implant records error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST save implant record
router.post('/:clinicId/implant/:patientId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { toothNumber, implantBrand, implantSize, stages, currentStage, followUps, notes, id: existingId } = req.body;
    const db = getDb();

    const data = {
      toothNumber,
      implantBrand: implantBrand || '',
      implantSize: implantSize || '',
      stages: stages || [
        { name: 'Implant Placement', status: 'pending', date: null, notes: '' },
        { name: 'Osseointegration Check', status: 'pending', date: null, notes: '' },
        { name: 'Abutment Placement', status: 'pending', date: null, notes: '' },
        { name: 'Crown Delivery', status: 'pending', date: null, notes: '' },
      ],
      currentStage: currentStage || 0,
      followUps: followUps || [],
      notes: notes || '',
    };

    let recordId;

    if (existingId) {
      // Update existing
      recordId = existingId;
      await db.collection(collections.dentalRecords).doc(recordId).update({
        data,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      // Create new
      recordId = uuidv4();
      await db.collection(collections.dentalRecords).doc(recordId).set({
        id: recordId,
        clinicId,
        patientId,
        type: 'implant',
        data,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: req.user.uid,
      });
    }

    res.json({ success: true, recordId, data });
  } catch (error) {
    console.error('Save implant record error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
