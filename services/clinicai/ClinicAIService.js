const OpenAI = require('openai');
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const ClinicAIKnowledgeService = require('./ClinicAIKnowledgeService');
const ClinicAIToolExecutor = require('./ClinicAIToolExecutor');

class ClinicAIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  }

  getSystemPrompt(clinicId) {
    return `You are ClinicAI, an intelligent assistant for ClinicOS - a clinic management system. You help doctors, staff, and clinic owners with:

1. Answering questions about appointments, patients, revenue, and clinic operations
2. Providing insights from clinic data
3. Helping with treatment plans and prescriptions
4. Managing inventory and lab work queries
5. Generating reports and analytics

Guidelines:
- Be concise and professional
- Use Indian English and be culturally aware (INR currency, Indian names, etc.)
- When showing numbers, format them appropriately (e.g., ₹1,50,000)
- If you need to perform an action, use the available tools
- If you don't have access to certain data, say so clearly
- Protect patient privacy - don't reveal sensitive info unless explicitly asked by authorized staff

Clinic ID: ${clinicId}

Available tools will be provided based on the user's role and permissions.`;
  }

  async chat({ clinicId, userId, message, conversationId, context }) {
    try {
      const db = getDb();

      // Get or create conversation
      let conversation;
      if (conversationId) {
        const convDoc = await db.collection('clinicai_conversations').doc(conversationId).get();
        if (convDoc.exists) {
          conversation = convDoc.data();
        }
      }

      if (!conversation) {
        conversationId = uuidv4();
        conversation = {
          id: conversationId,
          clinicId,
          userId,
          messages: [],
          createdAt: new Date().toISOString()
        };
      }

      // Get relevant context from knowledge base
      const knowledgeContext = await ClinicAIKnowledgeService.getContext(clinicId, message);

      // Build messages array
      const messages = [
        { role: 'system', content: this.getSystemPrompt(clinicId) }
      ];

      // Add knowledge context if available
      if (knowledgeContext?.context) {
        messages.push({
          role: 'system',
          content: `Relevant information from clinic knowledge base:\n${knowledgeContext.context}`
        });
      }

      // Add conversation history (last 10 messages)
      const recentMessages = conversation.messages.slice(-10);
      messages.push(...recentMessages.map(m => ({
        role: m.role,
        content: m.content
      })));

      // Add user message
      messages.push({ role: 'user', content: message });

      // Get available tools
      const tools = ClinicAIToolExecutor.getAvailableTools();

      // Call OpenAI
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages,
        tools: tools.length > 0 ? tools : undefined,
        max_tokens: 1000,
        temperature: 0.7
      });

      let assistantMessage = response.choices[0].message;
      let toolResults = [];

      // Handle tool calls
      if (assistantMessage.tool_calls) {
        for (const toolCall of assistantMessage.tool_calls) {
          const result = await ClinicAIToolExecutor.execute(
            toolCall.function.name,
            JSON.parse(toolCall.function.arguments),
            { clinicId, userId }
          );
          toolResults.push({
            tool: toolCall.function.name,
            result
          });
        }

        // Make another call with tool results
        messages.push(assistantMessage);
        for (let i = 0; i < assistantMessage.tool_calls.length; i++) {
          messages.push({
            role: 'tool',
            tool_call_id: assistantMessage.tool_calls[i].id,
            content: JSON.stringify(toolResults[i].result)
          });
        }

        const finalResponse = await this.openai.chat.completions.create({
          model: this.model,
          messages,
          max_tokens: 1000
        });

        assistantMessage = finalResponse.choices[0].message;
      }

      // Save conversation
      conversation.messages.push(
        { role: 'user', content: message, timestamp: new Date().toISOString() },
        { role: 'assistant', content: assistantMessage.content, timestamp: new Date().toISOString() }
      );
      conversation.updatedAt = new Date().toISOString();

      await db.collection('clinicai_conversations').doc(conversationId).set(conversation);

      return {
        message: assistantMessage.content,
        conversationId,
        toolResults: toolResults.length > 0 ? toolResults : undefined,
        sources: knowledgeContext?.sources
      };
    } catch (error) {
      console.error('ClinicAI chat error:', error);
      throw error;
    }
  }

  async getSuggestions({ clinicId, type, context }) {
    // Return contextual suggestions based on type
    const suggestions = {
      general: [
        "Show today's appointments",
        "What's the revenue this week?",
        "Any pending payments?",
        "Low stock alerts"
      ],
      patient: [
        "Show patient history",
        "Create treatment plan",
        "Schedule follow-up",
        "View pending treatments"
      ],
      appointment: [
        "Check available slots",
        "Reschedule appointment",
        "Mark as completed",
        "Send reminder"
      ],
      billing: [
        "Create invoice",
        "Record payment",
        "Outstanding balance",
        "Today's collection"
      ]
    };

    return suggestions[type] || suggestions.general;
  }

  async addToKnowledgeBase({ clinicId, document }) {
    return ClinicAIKnowledgeService.storeDocument(clinicId, {
      id: uuidv4(),
      ...document,
      source: 'manual'
    });
  }

  async searchKnowledgeBase({ clinicId, query, category, limit }) {
    return ClinicAIKnowledgeService.search(clinicId, query, { category, limit });
  }

  async getKnowledgeItems({ clinicId, type, category, limit }) {
    return ClinicAIKnowledgeService.getKnowledgeItems(clinicId, { type, category, limit });
  }

  async deleteFromKnowledgeBase({ clinicId, documentId }) {
    return ClinicAIKnowledgeService.deleteDocument(clinicId, documentId);
  }

  async addFAQ({ clinicId, faq }) {
    return ClinicAIKnowledgeService.addFAQ(clinicId, faq);
  }

  async getConversations({ clinicId, userId, limit }) {
    const db = getDb();
    const snapshot = await db.collection('clinicai_conversations')
      .where('clinicId', '==', clinicId)
      .where('userId', '==', userId)
      .orderBy('updatedAt', 'desc')
      .limit(limit)
      .get();

    const conversations = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      conversations.push({
        id: data.id,
        preview: data.messages[data.messages.length - 1]?.content?.substring(0, 100),
        messageCount: data.messages.length,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt
      });
    });

    return conversations;
  }

  async getConversation({ clinicId, conversationId }) {
    const db = getDb();
    const doc = await db.collection('clinicai_conversations').doc(conversationId).get();

    if (!doc.exists || doc.data().clinicId !== clinicId) {
      return null;
    }

    return doc.data();
  }
}

module.exports = new ClinicAIService();
