const rateLimiter = require('./rateLimiter');

const securityMiddleware = {
  suspiciousPatterns: [
    /\.\./,
    /<script/i,
    /union.*select/i,
    /javascript:/i,
    /eval\(/i,
    /cmd\.exe/i,
    /powershell/i,
  ],

  blockedIPs: new Set([]),

  suspiciousUserAgents: [
    /bot/i,
    /crawler/i,
    /spider/i,
    /scraper/i,
  ],

  isSuspiciousRequest(req) {
    const url = req.url || '';
    const body = JSON.stringify(req.body || {});
    const userAgent = req.headers['user-agent'] || '';
    const content = `${url} ${body}`.toLowerCase();

    for (const pattern of this.suspiciousPatterns) {
      if (pattern.test(content)) {
        return { suspicious: true, reason: `Suspicious pattern detected: ${pattern}` };
      }
    }

    for (const pattern of this.suspiciousUserAgents) {
      if (pattern.test(userAgent)) {
        return { suspicious: true, reason: `Suspicious user agent: ${userAgent}` };
      }
    }

    return { suspicious: false };
  },

  getClientIP(req) {
    return req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.headers['x-real-ip'] ||
      req.connection?.remoteAddress ||
      req.socket?.remoteAddress ||
      'unknown';
  },

  logSecurityEvent(req, event, details = {}) {
    const clientIP = this.getClientIP(req);
    const userAgent = req.headers['user-agent'] || 'unknown';
    const timestamp = new Date().toISOString();

    console.log(`SECURITY EVENT [${timestamp}]`, {
      event,
      clientIP,
      userAgent,
      url: req.url,
      method: req.method,
      details
    });
  },

  middleware(type = 'public') {
    return (req, res, next) => {
      const clientIP = this.getClientIP(req);
      const clientId = rateLimiter.getClientId(req);

      if (this.blockedIPs.has(clientIP)) {
        this.logSecurityEvent(req, 'BLOCKED_IP_ACCESS', { clientIP });
        return res.status(403).json({
          error: 'Access denied',
          code: 'IP_BLOCKED'
        });
      }

      const suspiciousCheck = this.isSuspiciousRequest(req);
      if (suspiciousCheck.suspicious) {
        this.logSecurityEvent(req, 'SUSPICIOUS_REQUEST', {
          reason: suspiciousCheck.reason,
          clientIP
        });

        this.blockedIPs.add(clientIP);
        setTimeout(() => {
          this.blockedIPs.delete(clientIP);
        }, 60 * 60 * 1000);

        return res.status(403).json({
          error: 'Suspicious activity detected',
          code: 'SUSPICIOUS_REQUEST'
        });
      }

      if (rateLimiter.isBlocked(clientId)) {
        this.logSecurityEvent(req, 'RATE_LIMIT_BLOCKED', { clientId, clientIP });
        return res.status(429).json({
          error: 'Too many requests. Please try again later.',
          code: 'RATE_LIMITED'
        });
      }

      const rateLimitResult = rateLimiter.recordRequest(clientId, type);

      if (!rateLimitResult.allowed) {
        this.logSecurityEvent(req, 'RATE_LIMIT_EXCEEDED', {
          clientId,
          clientIP,
          blockedUntil: rateLimitResult.blockedUntil
        });

        return res.status(429).json({
          error: 'Rate limit exceeded. Please try again later.',
          code: 'RATE_LIMITED',
          retryAfter: Math.ceil((rateLimitResult.blockedUntil - Date.now()) / 1000)
        });
      }

      res.set({
        'X-RateLimit-Limit': rateLimiter.config[type].maxRequests,
        'X-RateLimit-Remaining': rateLimitResult.remaining,
        'X-RateLimit-Reset': new Date(rateLimitResult.resetTime).toISOString()
      });

      next();
    };
  },

  publicAPI(req, res, next) {
    return this.middleware('public')(req, res, next);
  },

  authenticatedAPI(req, res, next) {
    return this.middleware('authenticated')(req, res, next);
  },

  clinicaiAPI(req, res, next) {
    return this.middleware('clinicai')(req, res, next);
  },

  blockIP(ip, duration = 60 * 60 * 1000) {
    this.blockedIPs.add(ip);
    setTimeout(() => {
      this.blockedIPs.delete(ip);
    }, duration);

    console.log(`Blocked IP: ${ip} for ${duration / 1000 / 60} minutes`);
  },

  getStats() {
    return {
      blockedIPs: this.blockedIPs.size,
      rateLimitClients: rateLimiter.requests.size,
      suspiciousPatterns: this.suspiciousPatterns.length
    };
  }
};

module.exports = securityMiddleware;
