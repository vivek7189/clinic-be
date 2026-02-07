const express = require('express');
const router = express.Router();
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const clinicaiAuth = require('../middleware/clinicaiAuth');
const ClinicAIService = require('../services/clinicai/ClinicAIService');

// Chat with ClinicAI
router.post('/:clinicId/chat', authenticateToken, requireClinicAccess, clinicaiAuth.middleware(), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { message, conversationId, context } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        error: 'Message required'
      });
    }

    const response = await ClinicAIService.chat({
      clinicId,
      userId: req.user.uid,
      message,
      conversationId,
      context: context || {}
    });

    // Record usage
    await clinicaiAuth.recordUsage(clinicId, req.user.uid, 1);

    res.json({
      success: true,
      ...response
    });
  } catch (error) {
    console.error('ClinicAI chat error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process message'
    });
  }
});

// Get AI suggestions
router.get('/:clinicId/suggestions', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { type, context } = req.query;

    const suggestions = await ClinicAIService.getSuggestions({
      clinicId,
      type: type || 'general',
      context: context ? JSON.parse(context) : {}
    });

    res.json({
      success: true,
      suggestions
    });
  } catch (error) {
    console.error('Get suggestions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get suggestions'
    });
  }
});

// Get AI usage stats
router.get('/:clinicId/usage', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;

    const usage = await clinicaiAuth.checkUsage(clinicId, req.user.uid);

    res.json({
      success: true,
      usage: {
        daily: {
          used: usage.dailyUsed,
          limit: usage.dailyLimit,
          remaining: usage.dailyLimit - usage.dailyUsed
        },
        monthly: {
          used: usage.monthlyUsed,
          limit: usage.monthlyLimit,
          remaining: usage.monthlyLimit - usage.monthlyUsed
        }
      }
    });
  } catch (error) {
    console.error('Get usage error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get usage'
    });
  }
});

// Knowledge base - add document
router.post('/:clinicId/knowledge', authenticateToken, requireClinicAccess, clinicaiAuth.middleware(), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { title, content, type, category, tags } = req.body;

    if (!title || !content) {
      return res.status(400).json({
        success: false,
        error: 'Title and content required'
      });
    }

    const result = await ClinicAIService.addToKnowledgeBase({
      clinicId,
      document: { title, content, type, category, tags }
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Add knowledge error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add to knowledge base'
    });
  }
});

// Knowledge base - search
router.get('/:clinicId/knowledge/search', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { query, category, limit } = req.query;

    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Search query required'
      });
    }

    const results = await ClinicAIService.searchKnowledgeBase({
      clinicId,
      query,
      category,
      limit: parseInt(limit) || 5
    });

    res.json({
      success: true,
      results
    });
  } catch (error) {
    console.error('Search knowledge error:', error);
    res.status(500).json({
      success: false,
      error: 'Search failed'
    });
  }
});

// Knowledge base - list items
router.get('/:clinicId/knowledge', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { type, category, limit } = req.query;

    const items = await ClinicAIService.getKnowledgeItems({
      clinicId,
      type,
      category,
      limit: parseInt(limit) || 50
    });

    res.json({
      success: true,
      items
    });
  } catch (error) {
    console.error('Get knowledge items error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get knowledge items'
    });
  }
});

// Knowledge base - delete document
router.delete('/:clinicId/knowledge/:documentId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, documentId } = req.params;

    const result = await ClinicAIService.deleteFromKnowledgeBase({
      clinicId,
      documentId
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Delete knowledge error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete'
    });
  }
});

// Add FAQ
router.post('/:clinicId/faq', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { question, answer, category, tags } = req.body;

    if (!question || !answer) {
      return res.status(400).json({
        success: false,
        error: 'Question and answer required'
      });
    }

    const result = await ClinicAIService.addFAQ({
      clinicId,
      faq: { question, answer, category, tags }
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Add FAQ error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add FAQ'
    });
  }
});

// Get conversation history
router.get('/:clinicId/conversations', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { limit } = req.query;

    const conversations = await ClinicAIService.getConversations({
      clinicId,
      userId: req.user.uid,
      limit: parseInt(limit) || 20
    });

    res.json({
      success: true,
      conversations
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get conversations'
    });
  }
});

// Get single conversation
router.get('/:clinicId/conversations/:conversationId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, conversationId } = req.params;

    const conversation = await ClinicAIService.getConversation({
      clinicId,
      conversationId
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    res.json({
      success: true,
      conversation
    });
  } catch (error) {
    console.error('Get conversation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get conversation'
    });
  }
});

// Quick actions
router.get('/:clinicId/quick-actions', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const quickActions = [
      { id: 'today-appointments', label: "Show today's appointments", icon: 'calendar' },
      { id: 'pending-payments', label: 'Show pending payments', icon: 'credit-card' },
      { id: 'this-week-revenue', label: "What's this week's revenue?", icon: 'trending-up' },
      { id: 'low-stock', label: 'Check low stock items', icon: 'package' },
      { id: 'pending-lab-work', label: 'Show pending lab work', icon: 'flask' },
      { id: 'incomplete-treatments', label: 'Incomplete treatment plans', icon: 'clipboard' },
      { id: 'patient-followups', label: 'Patients due for follow-up', icon: 'users' },
      { id: 'noshow-report', label: 'No-show report this month', icon: 'user-x' }
    ];

    res.json({
      success: true,
      quickActions
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get quick actions'
    });
  }
});

module.exports = router;
