const { Pinecone } = require('@pinecone-database/pinecone');
const OpenAI = require('openai');
const { getDb, collections } = require('../../firebase');
const { FieldValue } = require('firebase-admin/firestore');

const PINECONE_INDEX = process.env.PINECONE_INDEX || 'clinicos';
const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSION = 1536;
const MAX_CHUNK_TOKENS = 500;
const CHUNK_OVERLAP = 50;

class ClinicAIKnowledgeService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    this.pinecone = null;
    this.index = null;
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;

    try {
      if (!process.env.PINECONE_API_KEY) {
        console.warn('PINECONE_API_KEY not set - knowledge base features disabled');
        return;
      }

      this.pinecone = new Pinecone({
        apiKey: process.env.PINECONE_API_KEY
      });

      const indexes = await this.pinecone.listIndexes();
      const indexExists = indexes.indexes?.some(idx => idx.name === PINECONE_INDEX);

      if (!indexExists) {
        console.log(`Creating Pinecone index: ${PINECONE_INDEX}`);
        await this.pinecone.createIndex({
          name: PINECONE_INDEX,
          dimension: EMBEDDING_DIMENSION,
          metric: 'cosine',
          spec: {
            serverless: {
              cloud: 'aws',
              region: process.env.PINECONE_ENVIRONMENT || 'us-east-1'
            }
          }
        });
        await new Promise(resolve => setTimeout(resolve, 5000));
      }

      this.index = this.pinecone.index(PINECONE_INDEX);
      this.initialized = true;
      console.log('ClinicAI Knowledge Service initialized');
    } catch (error) {
      console.error('Error initializing Pinecone:', error);
    }
  }

  async generateEmbedding(text) {
    const response = await this.openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: text
    });
    return response.data[0].embedding;
  }

  async generateEmbeddings(texts) {
    const response = await this.openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: texts
    });
    return response.data.map(d => d.embedding);
  }

  chunkText(text, maxTokens = MAX_CHUNK_TOKENS, overlap = CHUNK_OVERLAP) {
    const words = text.split(/\s+/);
    const chunks = [];
    const wordsPerChunk = Math.floor(maxTokens * 0.75);

    let startIndex = 0;

    while (startIndex < words.length) {
      const endIndex = Math.min(startIndex + wordsPerChunk, words.length);
      const chunk = words.slice(startIndex, endIndex).join(' ');

      chunks.push({
        text: chunk,
        startIndex,
        endIndex
      });

      startIndex = endIndex - Math.floor(overlap * 0.75);
      if (startIndex >= words.length - 1) break;
    }

    return chunks;
  }

  async storeDocument(clinicId, document) {
    await this.initialize();

    if (!this.index) {
      console.warn('Knowledge base not available');
      return { success: false, error: 'Knowledge base not available' };
    }

    const { id, title, content, type, category, source, tags = [] } = document;

    const chunks = this.chunkText(content);
    const embeddings = await this.generateEmbeddings(chunks.map(c => c.text));

    const vectors = chunks.map((chunk, i) => ({
      id: `${clinicId}_${type || 'doc'}_${id}_chunk${i}`,
      values: embeddings[i],
      metadata: {
        clinicId,
        documentId: id,
        documentType: type || 'general',
        category: category || 'general',
        text: chunk.text,
        title: title || '',
        source: source || '',
        chunkIndex: i,
        totalChunks: chunks.length,
        createdAt: Date.now(),
        tags
      }
    }));

    await this.index.upsert(vectors);

    const db = getDb();
    await db.collection(collections.knowledgeBase).doc(`${clinicId}_${id}`).set({
      clinicId,
      documentId: id,
      title,
      type: type || 'general',
      category: category || 'general',
      source,
      tags,
      chunkCount: chunks.length,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    return {
      success: true,
      documentId: id,
      chunksStored: chunks.length
    };
  }

  async search(clinicId, query, options = {}) {
    await this.initialize();

    if (!this.index) {
      return { success: true, results: [], message: 'Knowledge base not available' };
    }

    const { category = null, limit = 5, minScore = 0.7 } = options;

    const queryEmbedding = await this.generateEmbedding(query);

    const filter = { clinicId: { $eq: clinicId } };
    if (category) {
      filter.category = { $eq: category };
    }

    const results = await this.index.query({
      vector: queryEmbedding,
      topK: limit,
      filter,
      includeMetadata: true
    });

    const formattedResults = results.matches
      .filter(match => match.score >= minScore)
      .map(match => ({
        id: match.id,
        score: match.score,
        text: match.metadata.text,
        title: match.metadata.title,
        source: match.metadata.source,
        category: match.metadata.category,
        documentType: match.metadata.documentType
      }));

    return {
      success: true,
      results: formattedResults,
      count: formattedResults.length
    };
  }

  async addFAQ(clinicId, faq) {
    const { question, answer, category = 'faq', tags = [] } = faq;

    const faqId = `faq_${Date.now()}`;
    const content = `Question: ${question}\nAnswer: ${answer}`;

    return this.storeDocument(clinicId, {
      id: faqId,
      title: question,
      content,
      type: 'faq',
      category,
      source: 'manual',
      tags
    });
  }

  async deleteDocument(clinicId, documentId) {
    await this.initialize();

    if (!this.index) {
      return { success: false, error: 'Knowledge base not available' };
    }

    const db = getDb();
    const docRef = db.collection(collections.knowledgeBase).doc(`${clinicId}_${documentId}`);
    const doc = await docRef.get();

    if (!doc.exists) {
      return { success: false, error: 'Document not found' };
    }

    const docData = doc.data();
    const chunkCount = docData.chunkCount || 1;

    const idsToDelete = [];
    for (let i = 0; i < chunkCount; i++) {
      idsToDelete.push(`${clinicId}_${docData.type}_${documentId}_chunk${i}`);
    }

    try {
      await this.index.deleteMany(idsToDelete);
    } catch (error) {
      console.error('Error deleting from Pinecone:', error);
    }

    await docRef.delete();

    return {
      success: true,
      message: `Deleted document and ${chunkCount} chunks`
    };
  }

  async getKnowledgeItems(clinicId, options = {}) {
    const db = getDb();
    const { type = null, category = null, limit = 50 } = options;

    let query = db.collection(collections.knowledgeBase)
      .where('clinicId', '==', clinicId);

    if (type) {
      query = query.where('type', '==', type);
    }

    if (category) {
      query = query.where('category', '==', category);
    }

    const snapshot = await query.limit(limit).get();

    const items = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      items.push({
        id: data.documentId,
        title: data.title,
        type: data.type,
        category: data.category,
        source: data.source,
        tags: data.tags,
        chunkCount: data.chunkCount,
        createdAt: data.createdAt?.toDate?.()?.toISOString() || data.createdAt
      });
    });

    return {
      success: true,
      items,
      count: items.length
    };
  }

  async getContext(clinicId, query) {
    const searchResult = await this.search(clinicId, query, {
      limit: 3,
      minScore: 0.65
    });

    if (!searchResult.success || searchResult.results.length === 0) {
      return null;
    }

    const context = searchResult.results
      .map(r => r.text)
      .join('\n\n');

    return {
      context,
      sources: searchResult.results.map(r => ({
        title: r.title,
        source: r.source
      }))
    };
  }

  async getStatistics(clinicId) {
    const items = await this.getKnowledgeItems(clinicId);

    const stats = {
      totalDocuments: items.count,
      byType: {},
      byCategory: {},
      totalChunks: 0
    };

    for (const item of items.items) {
      stats.byType[item.type] = (stats.byType[item.type] || 0) + 1;
      stats.byCategory[item.category] = (stats.byCategory[item.category] || 0) + 1;
      stats.totalChunks += item.chunkCount || 0;
    }

    return {
      success: true,
      statistics: stats
    };
  }
}

module.exports = new ClinicAIKnowledgeService();
