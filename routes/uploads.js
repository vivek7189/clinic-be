const express = require('express');
const router = express.Router();
const multer = require('multer');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const storageService = require('../services/storageService');

// Multer memory storage (10MB max)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'application/pdf',
      'application/dicom', 'application/octet-stream',
    ];
    if (allowedTypes.includes(file.mimetype) || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('File type not allowed'), false);
    }
  },
});

// Upload file for a patient
router.post('/:clinicId/patients/:patientId/files', authenticateToken, requireClinicAccess, upload.single('file'), async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const { type } = req.body; // clinical_image, lab_report, xray, document, other

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const fileDoc = await storageService.uploadFile({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      clinicId,
      patientId,
      type: type || 'general',
    });

    fileDoc.uploadedBy = req.user.uid;

    res.status(201).json({
      success: true,
      file: fileDoc,
    });
  } catch (error) {
    console.error('Upload file error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to upload file' });
  }
});

// Get files for a patient
router.get('/:clinicId/patients/:patientId/files', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId } = req.params;
    const files = await storageService.getPatientFiles(clinicId, patientId);
    res.json({ success: true, files });
  } catch (error) {
    console.error('Get files error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch files' });
  }
});

// Delete a file
router.delete('/:clinicId/patients/:patientId/files/:fileId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId, fileId } = req.params;
    await storageService.deleteFile(clinicId, patientId, fileId);
    res.json({ success: true, message: 'File deleted' });
  } catch (error) {
    console.error('Delete file error:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to delete file' });
  }
});

// Analyze an uploaded image with AI
router.post('/:clinicId/patients/:patientId/files/:fileId/analyze', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, patientId, fileId } = req.params;
    const { analysisType, patientContext } = req.body;
    const { getDb, collections } = require('../firebase');
    const db = getDb();

    // Get the file record
    const fileDoc = await db.collection(collections.patientFiles).doc(fileId).get();
    if (!fileDoc.exists) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }

    const fileData = fileDoc.data();
    if (!fileData.url) {
      return res.status(400).json({ success: false, error: 'File has no accessible URL' });
    }

    // Only allow image analysis
    if (!fileData.mimeType?.startsWith('image/')) {
      return res.status(400).json({ success: false, error: 'Only image files can be analyzed' });
    }

    const imageAnalysisService = require('../services/clinicai/ImageAnalysisService');
    const analysis = await imageAnalysisService.analyzeImage({
      imageUrl: fileData.url,
      patientContext: patientContext || '',
      analysisType: analysisType || fileData.type || 'general',
    });

    // Save analysis results to the file record
    const { FieldValue } = require('firebase-admin/firestore');
    await fileDoc.ref.update({
      aiAnalysis: analysis,
      analyzedAt: FieldValue.serverTimestamp(),
      analyzedBy: req.user.uid,
    });

    res.json({ success: true, analysis });
  } catch (error) {
    console.error('Image analysis error:', error);
    res.status(500).json({ success: false, error: 'Failed to analyze image' });
  }
});

module.exports = router;
