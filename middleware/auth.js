const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Access token required'
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({
        success: false,
        error: 'Invalid or expired token'
      });
    }
    req.user = user;
    next();
  });
};

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Required role: ${roles.join(' or ')}`
      });
    }
    next();
  };
};

const requireOwner = (req, res, next) => {
  if (req.user.role !== 'owner') {
    return res.status(403).json({
      success: false,
      error: 'Access denied. Owner role required.'
    });
  }
  next();
};

const requireClinicAccess = (req, res, next) => {
  const clinicId = req.params.clinicId || req.body.clinicId || req.query.clinicId;

  if (!clinicId) {
    return res.status(400).json({
      success: false,
      error: 'Clinic ID required'
    });
  }

  if (req.user.role === 'owner' && req.user.clinics?.includes(clinicId)) {
    req.clinicId = clinicId;
    return next();
  }

  if (req.user.clinicId === clinicId) {
    req.clinicId = clinicId;
    return next();
  }

  return res.status(403).json({
    success: false,
    error: 'Access denied to this clinic'
  });
};

const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return next();
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (!err) {
      req.user = user;
    }
    next();
  });
};

module.exports = {
  authenticateToken,
  requireRole,
  requireOwner,
  requireClinicAccess,
  optionalAuth
};
