const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');

const DAILY_LIMIT = 100;
const MONTHLY_LIMIT = 2000;

const clinicaiAuth = {
  async checkUsage(clinicId, userId) {
    const db = getDb();
    const today = new Date().toISOString().split('T')[0];
    const month = today.substring(0, 7);

    const usageRef = db.collection(collections.aiUsage).doc(`${clinicId}_${month}`);
    const usageDoc = await usageRef.get();

    if (!usageDoc.exists) {
      return {
        allowed: true,
        dailyUsed: 0,
        monthlyUsed: 0,
        dailyLimit: DAILY_LIMIT,
        monthlyLimit: MONTHLY_LIMIT
      };
    }

    const data = usageDoc.data();
    const dailyUsed = data.daily?.[today] || 0;
    const monthlyUsed = data.total || 0;

    const allowed = dailyUsed < DAILY_LIMIT && monthlyUsed < MONTHLY_LIMIT;

    return {
      allowed,
      dailyUsed,
      monthlyUsed,
      dailyLimit: DAILY_LIMIT,
      monthlyLimit: MONTHLY_LIMIT,
      reason: !allowed ? (dailyUsed >= DAILY_LIMIT ? 'daily_limit' : 'monthly_limit') : null
    };
  },

  async recordUsage(clinicId, userId, tokens = 1) {
    const db = getDb();
    const today = new Date().toISOString().split('T')[0];
    const month = today.substring(0, 7);

    const usageRef = db.collection(collections.aiUsage).doc(`${clinicId}_${month}`);

    await usageRef.set({
      clinicId,
      month,
      total: FieldValue.increment(tokens),
      [`daily.${today}`]: FieldValue.increment(tokens),
      lastUsed: FieldValue.serverTimestamp(),
      lastUserId: userId
    }, { merge: true });
  },

  middleware() {
    return async (req, res, next) => {
      const clinicId = req.clinicId || req.body.clinicId || req.query.clinicId;
      const userId = req.user?.uid;

      if (!clinicId) {
        return res.status(400).json({
          success: false,
          error: 'Clinic ID required for AI features'
        });
      }

      try {
        const usage = await this.checkUsage(clinicId, userId);

        if (!usage.allowed) {
          return res.status(429).json({
            success: false,
            error: usage.reason === 'daily_limit'
              ? 'Daily AI usage limit reached. Please try again tomorrow.'
              : 'Monthly AI usage limit reached. Please upgrade your plan.',
            usage: {
              daily: { used: usage.dailyUsed, limit: usage.dailyLimit },
              monthly: { used: usage.monthlyUsed, limit: usage.monthlyLimit }
            }
          });
        }

        req.aiUsage = usage;
        next();
      } catch (error) {
        console.error('AI auth error:', error);
        next();
      }
    };
  }
};

module.exports = clinicaiAuth;
