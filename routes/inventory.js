const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess } = require('../middleware/auth');
const { notifyInventoryLow } = require('../services/pusherService');

// Get inventory items
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { category, lowStock, search, limit = 100 } = req.query;
    const db = getDb();

    let query = db.collection(collections.inventory)
      .where('clinicId', '==', clinicId)
      .where('isDeleted', '==', false);

    if (category) {
      query = query.where('category', '==', category);
    }

    const snapshot = await query.orderBy('name').limit(parseInt(limit)).get();

    let items = [];
    snapshot.forEach(doc => {
      items.push(doc.data());
    });

    // Filter low stock items
    if (lowStock === 'true') {
      items = items.filter(item => item.currentStock <= item.reorderLevel);
    }

    // Search filter
    if (search) {
      const searchLower = search.toLowerCase();
      items = items.filter(item =>
        item.name.toLowerCase().includes(searchLower) ||
        item.sku?.toLowerCase().includes(searchLower)
      );
    }

    res.json({
      success: true,
      items,
      lowStockCount: items.filter(i => i.currentStock <= i.reorderLevel).length
    });
  } catch (error) {
    console.error('Get inventory error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch inventory' });
  }
});

// Get single item
router.get('/:clinicId/:itemId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, itemId } = req.params;
    const db = getDb();

    const itemDoc = await db.collection(collections.inventory).doc(itemId).get();

    if (!itemDoc.exists) {
      return res.status(404).json({ success: false, error: 'Item not found' });
    }

    const item = itemDoc.data();

    if (item.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    res.json({
      success: true,
      item
    });
  } catch (error) {
    console.error('Get item error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch item' });
  }
});

// Create inventory item
router.post('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const {
      name, category, sku, currentStock, reorderLevel, unit,
      costPrice, sellingPrice, supplier, expiryDate, notes
    } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'Item name required'
      });
    }

    const db = getDb();
    const itemId = uuidv4();

    const item = {
      id: itemId,
      clinicId,
      name,
      category: category || 'general',
      sku: sku || null,
      currentStock: currentStock || 0,
      reorderLevel: reorderLevel || 10,
      unit: unit || 'pcs',
      costPrice: costPrice || 0,
      sellingPrice: sellingPrice || 0,
      supplier: supplier || null,
      expiryDate: expiryDate || null,
      lastRestocked: null,
      usageHistory: [],
      notes: notes || '',
      isDeleted: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.inventory).doc(itemId).set(item);

    res.status(201).json({
      success: true,
      item: {
        ...item,
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Create item error:', error);
    res.status(500).json({ success: false, error: 'Failed to create item' });
  }
});

// Update inventory item
router.patch('/:clinicId/:itemId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, itemId } = req.params;
    const updates = req.body;
    const db = getDb();

    const itemDoc = await db.collection(collections.inventory).doc(itemId).get();

    if (!itemDoc.exists) {
      return res.status(404).json({ success: false, error: 'Item not found' });
    }

    if (itemDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await itemDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Item updated'
    });
  } catch (error) {
    console.error('Update item error:', error);
    res.status(500).json({ success: false, error: 'Failed to update item' });
  }
});

// Adjust stock (add/remove)
router.post('/:clinicId/:itemId/adjust', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, itemId } = req.params;
    const { quantity, type, reason, reference } = req.body;

    if (!quantity || !type) {
      return res.status(400).json({
        success: false,
        error: 'Quantity and type (add/remove) required'
      });
    }

    const db = getDb();

    const itemDoc = await db.collection(collections.inventory).doc(itemId).get();

    if (!itemDoc.exists) {
      return res.status(404).json({ success: false, error: 'Item not found' });
    }

    const item = itemDoc.data();

    if (item.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const adjustment = type === 'add' ? quantity : -quantity;
    const newStock = (item.currentStock || 0) + adjustment;

    if (newStock < 0) {
      return res.status(400).json({
        success: false,
        error: 'Insufficient stock'
      });
    }

    const usageEntry = {
      id: uuidv4(),
      type,
      quantity,
      reason: reason || '',
      reference: reference || null,
      previousStock: item.currentStock || 0,
      newStock,
      date: new Date().toISOString(),
      by: req.user.uid
    };

    await itemDoc.ref.update({
      currentStock: newStock,
      usageHistory: FieldValue.arrayUnion(usageEntry),
      lastRestocked: type === 'add' ? FieldValue.serverTimestamp() : item.lastRestocked,
      updatedAt: FieldValue.serverTimestamp()
    });

    // Check for low stock
    if (newStock <= item.reorderLevel) {
      notifyInventoryLow(clinicId, {
        id: itemId,
        name: item.name,
        currentStock: newStock,
        reorderLevel: item.reorderLevel
      });
    }

    res.json({
      success: true,
      message: `Stock ${type === 'add' ? 'added' : 'removed'}`,
      currentStock: newStock
    });
  } catch (error) {
    console.error('Adjust stock error:', error);
    res.status(500).json({ success: false, error: 'Failed to adjust stock' });
  }
});

// Get low stock alerts
router.get('/:clinicId/alerts/low-stock', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const db = getDb();

    const snapshot = await db.collection(collections.inventory)
      .where('clinicId', '==', clinicId)
      .where('isDeleted', '==', false)
      .get();

    const lowStockItems = [];
    const expiringItems = [];
    const today = new Date();
    const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

    snapshot.forEach(doc => {
      const item = doc.data();

      if (item.currentStock <= item.reorderLevel) {
        lowStockItems.push({
          id: item.id,
          name: item.name,
          currentStock: item.currentStock,
          reorderLevel: item.reorderLevel,
          unit: item.unit
        });
      }

      if (item.expiryDate) {
        const expiryDate = new Date(item.expiryDate);
        if (expiryDate <= thirtyDaysFromNow) {
          expiringItems.push({
            id: item.id,
            name: item.name,
            expiryDate: item.expiryDate,
            currentStock: item.currentStock,
            daysUntilExpiry: Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24))
          });
        }
      }
    });

    res.json({
      success: true,
      alerts: {
        lowStock: lowStockItems,
        expiringSoon: expiringItems
      }
    });
  } catch (error) {
    console.error('Get alerts error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch alerts' });
  }
});

// Delete inventory item (soft delete)
router.delete('/:clinicId/:itemId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, itemId } = req.params;
    const db = getDb();

    const itemDoc = await db.collection(collections.inventory).doc(itemId).get();

    if (!itemDoc.exists) {
      return res.status(404).json({ success: false, error: 'Item not found' });
    }

    if (itemDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await itemDoc.ref.update({
      isDeleted: true,
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Item deleted'
    });
  } catch (error) {
    console.error('Delete item error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete item' });
  }
});

// Get inventory categories
router.get('/:clinicId/categories/list', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const categories = [
      'general',
      'medicines',
      'consumables',
      'instruments',
      'dental-materials',
      'lab-materials',
      'cleaning',
      'disposables',
      'equipment',
      'office-supplies'
    ];

    res.json({
      success: true,
      categories
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch categories' });
  }
});

module.exports = router;
