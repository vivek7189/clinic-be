const rateLimiter = {
  requests: new Map(),

  config: {
    public: {
      windowMs: 15 * 60 * 1000,
      maxRequests: 100,
      blockDurationMs: 60 * 60 * 1000,
    },
    authenticated: {
      windowMs: 15 * 60 * 1000,
      maxRequests: 1000,
      blockDurationMs: 30 * 60 * 1000,
    },
    clinicai: {
      windowMs: 15 * 60 * 1000,
      maxRequests: 200,
      blockDurationMs: 60 * 60 * 1000,
    }
  },

  getClientId(req) {
    const ip = req.headers['x-forwarded-for'] ||
      req.headers['x-real-ip'] ||
      req.connection?.remoteAddress ||
      req.socket?.remoteAddress ||
      'unknown';

    const userAgent = req.headers['user-agent'] || 'unknown';
    return `${ip}-${userAgent}`;
  },

  isBlocked(clientId) {
    const clientData = this.requests.get(clientId);
    if (!clientData) return false;

    const now = Date.now();
    if (clientData.blockedUntil && now < clientData.blockedUntil) {
      return true;
    }

    if (clientData.blockedUntil && now >= clientData.blockedUntil) {
      clientData.blockedUntil = null;
      clientData.requestCount = 0;
      clientData.windowStart = now;
    }

    return false;
  },

  recordRequest(clientId, type = 'public') {
    const now = Date.now();
    const config = this.config[type];

    let clientData = this.requests.get(clientId);

    if (!clientData) {
      clientData = {
        requestCount: 0,
        windowStart: now,
        blockedUntil: null,
        totalRequests: 0
      };
      this.requests.set(clientId, clientData);
    }

    if (now - clientData.windowStart > config.windowMs) {
      clientData.requestCount = 0;
      clientData.windowStart = now;
    }

    clientData.requestCount++;
    clientData.totalRequests++;

    if (clientData.requestCount > config.maxRequests) {
      clientData.blockedUntil = now + config.blockDurationMs;
      return {
        allowed: false,
        remaining: 0,
        resetTime: clientData.windowStart + config.windowMs,
        blockedUntil: clientData.blockedUntil
      };
    }

    return {
      allowed: true,
      remaining: config.maxRequests - clientData.requestCount,
      resetTime: clientData.windowStart + config.windowMs,
      blockedUntil: null
    };
  },

  cleanup() {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000;

    for (const [clientId, data] of this.requests.entries()) {
      if (now - data.windowStart > maxAge) {
        this.requests.delete(clientId);
      }
    }
  },

  getClientInfo(clientId) {
    const clientData = this.requests.get(clientId);
    if (!clientData) return null;

    return {
      requestCount: clientData.requestCount,
      totalRequests: clientData.totalRequests,
      windowStart: clientData.windowStart,
      blockedUntil: clientData.blockedUntil,
      isBlocked: this.isBlocked(clientId)
    };
  }
};

setInterval(() => {
  rateLimiter.cleanup();
}, 60 * 60 * 1000);

module.exports = rateLimiter;
