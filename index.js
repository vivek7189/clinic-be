require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { db } = require('./firebase');
const securityMiddleware = require('./middleware/security');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({
    name: 'ClinicOS API',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString()
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', db: !!db });
});

// Import routes
const authRoutes = require('./routes/auth');
const patientsRoutes = require('./routes/patients');
const appointmentsRoutes = require('./routes/appointments');
const clinicalRecordsRoutes = require('./routes/clinicalRecords');
const treatmentsRoutes = require('./routes/treatments');
const prescriptionsRoutes = require('./routes/prescriptions');
const billingRoutes = require('./routes/billing');
const inventoryRoutes = require('./routes/inventory');
const labRoutes = require('./routes/lab');
const staffRoutes = require('./routes/staff');
const analyticsRoutes = require('./routes/analytics');
const clinicaiRoutes = require('./routes/clinicai');
const whatsappRoutes = require('./routes/whatsapp');
const reviewsRoutes = require('./routes/reviews');
const clinicsRoutes = require('./routes/clinics');
const publicRoutes = require('./routes/public');
const shiftsRoutes = require('./routes/shifts');
const doctorsRoutes = require('./routes/doctors');
const consultationRoutes = require('./routes/consultation');
const pdfRoutes = require('./routes/pdf');
const dentalRoutes = require('./routes/dental');
const uploadsRoutes = require('./routes/uploads');
const portalRoutes = require('./routes/portal');
const consentsRoutes = require('./routes/consents');

// Public routes (rate limited)
app.use('/api/public', (req, res, next) => securityMiddleware.publicAPI(req, res, next), publicRoutes);

// Auth routes
app.use('/api/auth', (req, res, next) => securityMiddleware.publicAPI(req, res, next), authRoutes);

// Protected routes
app.use('/api/clinics', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), clinicsRoutes);
app.use('/api/patients', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), patientsRoutes);
app.use('/api/appointments', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), appointmentsRoutes);
app.use('/api/clinical-records', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), clinicalRecordsRoutes);
app.use('/api/treatments', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), treatmentsRoutes);
app.use('/api/prescriptions', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), prescriptionsRoutes);
app.use('/api/billing', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), billingRoutes);
app.use('/api/inventory', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), inventoryRoutes);
app.use('/api/lab', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), labRoutes);
app.use('/api/staff', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), staffRoutes);
app.use('/api/analytics', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), analyticsRoutes);
app.use('/api/whatsapp', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), whatsappRoutes);
app.use('/api/reviews', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), reviewsRoutes);
app.use('/api/shifts', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), shiftsRoutes);
app.use('/api/doctors', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), doctorsRoutes);

// AI routes (special rate limiting)
app.use('/api/clinicai', (req, res, next) => securityMiddleware.clinicaiAPI(req, res, next), clinicaiRoutes);

// Consultation routes
app.use('/api/consultation', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), consultationRoutes);

// PDF generation routes
app.use('/api/pdf', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), pdfRoutes);

// Dental routes
app.use('/api/dental', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), dentalRoutes);

// File upload routes
app.use('/api/uploads', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), uploadsRoutes);

// Patient portal routes (public auth + protected endpoints)
app.use('/api/portal', (req, res, next) => securityMiddleware.publicAPI(req, res, next), portalRoutes);

// Consent form routes
app.use('/api/consents', (req, res, next) => securityMiddleware.authenticatedAPI(req, res, next), consentsRoutes);

// WhatsApp webhook (public — callback from Twilio/WATI, no JWT needed)
const whatsappBotWebhook = require('./routes/whatsapp');
app.use('/api/whatsapp-webhook', (req, res, next) => securityMiddleware.publicAPI(req, res, next), whatsappBotWebhook);

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

app.listen(PORT, () => {
  console.log(`ClinicOS API running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);

  // Start scheduled jobs (recall, appointment reminders)
  try {
    const schedulerService = require('./services/schedulerService');
    schedulerService.startSchedulers();
  } catch (err) {
    console.error('Failed to start schedulers:', err.message);
  }
});

module.exports = app;
