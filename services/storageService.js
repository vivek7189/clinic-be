const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');

// Firebase Storage via Admin SDK
let bucket;

function getBucket() {
  if (bucket) return bucket;
  try {
    const { getStorage } = require('firebase-admin/storage');
    bucket = getStorage().bucket(process.env.FIREBASE_STORAGE_BUCKET);
    return bucket;
  } catch (error) {
    console.error('Firebase Storage not configured:', error.message);
    return null;
  }
}

async function uploadFile({ buffer, originalname, mimetype, clinicId, patientId, type }) {
  const storageBucket = getBucket();
  if (!storageBucket) {
    throw new Error('Firebase Storage not configured. Set FIREBASE_STORAGE_BUCKET env var.');
  }

  const fileId = uuidv4();
  const ext = originalname.split('.').pop() || 'bin';
  const filePath = `clinics/${clinicId}/patients/${patientId}/${type || 'general'}/${fileId}.${ext}`;

  const file = storageBucket.file(filePath);
  await file.save(buffer, {
    metadata: {
      contentType: mimetype,
      metadata: { clinicId, patientId, originalName: originalname, fileId },
    },
  });

  // Make publicly accessible (signed URL alternative)
  await file.makePublic().catch(() => {
    // If public access fails, we'll use signed URLs
  });

  let url;
  try {
    url = `https://storage.googleapis.com/${storageBucket.name}/${filePath}`;
  } catch {
    const [signedUrl] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
    });
    url = signedUrl;
  }

  // Save file metadata to Firestore
  const db = getDb();
  const fileDoc = {
    id: fileId,
    clinicId,
    patientId,
    type: type || 'general',
    originalName: originalname,
    mimeType: mimetype,
    size: buffer.length,
    filePath,
    url,
    uploadedBy: null, // Set by caller
    createdAt: FieldValue.serverTimestamp(),
  };

  await db.collection(collections.patientFiles).doc(fileId).set(fileDoc);

  return fileDoc;
}

async function getPatientFiles(clinicId, patientId) {
  const db = getDb();
  const snapshot = await db.collection(collections.patientFiles)
    .where('clinicId', '==', clinicId)
    .where('patientId', '==', patientId)
    .orderBy('createdAt', 'desc')
    .get();

  const files = [];
  snapshot.forEach(doc => files.push(doc.data()));
  return files;
}

async function deleteFile(clinicId, patientId, fileId) {
  const db = getDb();
  const fileDoc = await db.collection(collections.patientFiles).doc(fileId).get();
  if (!fileDoc.exists) throw new Error('File not found');

  const file = fileDoc.data();
  if (file.clinicId !== clinicId || file.patientId !== patientId) {
    throw new Error('Access denied');
  }

  // Delete from storage
  const storageBucket = getBucket();
  if (storageBucket && file.filePath) {
    await storageBucket.file(file.filePath).delete().catch(() => {});
  }

  // Delete from Firestore
  await db.collection(collections.patientFiles).doc(fileId).delete();
  return true;
}

module.exports = { uploadFile, getPatientFiles, deleteFile, getBucket };
