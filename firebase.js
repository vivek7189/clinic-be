const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
require('dotenv').config();

let db;
let isInitialized = false;

console.log('Initializing Firebase Admin...');

function initializeFirebase() {
  if (isInitialized && db) {
    return db;
  }

  try {
    try {
      db = getFirestore(undefined, 'clinic');
      if (db) {
        isInitialized = true;
        console.log('Firebase Admin reused (serverless optimization)');
        return db;
      }
    } catch (e) {
      // Not initialized yet, continue
    }

    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL
      })
    });

    console.log('Firebase Admin initialized successfully');

    db = getFirestore(undefined, 'clinic');

    db.settings({
      ignoreUndefinedProperties: true,
    });

    isInitialized = true;
    console.log('Using Firestore database: "clinic"');

    return db;
  } catch (error) {
    if (error.code === 'app/duplicate-app') {
      db = getFirestore(undefined, 'clinic');
      isInitialized = true;
      console.log('Firebase Admin reused (duplicate app detected)');
      return db;
    }

    console.error('Firebase initialization error:', error.message);
    console.error('Please check your Firebase environment variables');
    throw error;
  }
}

db = initializeFirebase();

const collections = {
  users: 'users',
  clinics: 'clinics',
  doctors: 'doctors',
  patients: 'patients',
  appointments: 'appointments',
  clinicalRecords: 'clinicalRecords',
  treatmentPlans: 'treatmentPlans',
  prescriptions: 'prescriptions',
  invoices: 'invoices',
  payments: 'payments',
  inventory: 'inventory',
  suppliers: 'suppliers',
  labWork: 'labWork',
  staff: 'staff',
  staffRoles: 'staffRoles',
  automations: 'automations',
  templates: 'templates',
  analytics: 'analytics',
  reviews: 'reviews',
  notifications: 'notifications',
  aiUsage: 'aiUsage',
  knowledgeBase: 'knowledgeBase',
  // Doctor availability and absences
  doctorAvailability: 'doctorAvailability',
  doctorAbsences: 'doctorAbsences',
  // OTP verification
  otpVerifications: 'otpVerifications',
  // Consultation sessions
  consultationSessions: 'consultationSessions',
  // Dental records (charts, periodontal, ortho, implant)
  dentalRecords: 'dentalRecords',
  recallQueue: 'recallQueue',
  patientFiles: 'patientFiles',
  auditLogs: 'auditLogs',
};

function getDb() {
  if (!db || !isInitialized) {
    db = initializeFirebase();
  }
  return db;
}

module.exports = {
  get db() {
    return getDb();
  },
  getDb,
  collections
};
