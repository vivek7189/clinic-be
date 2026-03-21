const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');

/**
 * Audit logging middleware factory.
 * Usage: router.post('/...', auditLog('patient_create'), handler)
 */
function auditLog(action) {
  return (req, res, next) => {
    // Intercept res.json to capture response
    const originalJson = res.json.bind(res);

    res.json = function (body) {
      // Only log successful operations (non-blocking)
      if (res.statusCode >= 200 && res.statusCode < 300 && body?.success !== false) {
        writeAuditLog(req, action, body).catch(() => {});
      }
      return originalJson(body);
    };

    next();
  };
}

async function writeAuditLog(req, action, responseBody) {
  try {
    const db = getDb();
    const clinicId = req.params.clinicId || req.body?.clinicId;

    // Extract resource info from params or response
    let resourceId = req.params.patientId || req.params.invoiceId ||
      req.params.prescriptionId || req.params.staffId ||
      responseBody?.patient?.id || responseBody?.invoice?.id ||
      responseBody?.prescription?.id || null;

    const resourceType = action.split('_')[0]; // e.g., 'patient' from 'patient_create'

    await db.collection(collections.auditLogs).add({
      action,
      userId: req.user?.uid || 'unknown',
      userName: req.user?.name || req.user?.email || 'unknown',
      userRole: req.user?.role || 'unknown',
      clinicId: clinicId || null,
      resourceType,
      resourceId,
      method: req.method,
      path: req.originalUrl,
      timestamp: FieldValue.serverTimestamp(),
      ipAddress: req.ip || req.connection?.remoteAddress || null,
    });
  } catch (error) {
    // Silent fail — audit logging should never break operations
    console.error('Audit log write error:', error.message);
  }
}

// Fetch audit logs for a clinic
async function getAuditLogs(clinicId, { limit = 50, action, userId, startDate, endDate } = {}) {
  const db = getDb();
  let query = db.collection(collections.auditLogs)
    .where('clinicId', '==', clinicId);

  if (action) {
    query = query.where('action', '==', action);
  }
  if (userId) {
    query = query.where('userId', '==', userId);
  }

  query = query.orderBy('timestamp', 'desc').limit(parseInt(limit));

  const snapshot = await query.get();
  const logs = [];
  snapshot.forEach(doc => logs.push({ id: doc.id, ...doc.data() }));
  return logs;
}

module.exports = { auditLog, getAuditLogs };
