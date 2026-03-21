const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken, requireClinicAccess, requireRole } = require('../middleware/auth');
const { auditLog } = require('../middleware/auditLog');

// Define role permissions
const rolePermissions = {
  owner: ['*'],
  admin: [
    'patients.*', 'appointments.*', 'clinicalRecords.*', 'treatments.*',
    'prescriptions.*', 'inventory.*', 'lab.*', 'staff.read', 'staff.create',
    'analytics.read', 'settings.read', 'reviews.*'
  ],
  doctor: [
    'patients.*', 'appointments.*', 'clinicalRecords.*', 'treatments.*',
    'prescriptions.*', 'lab.*', 'analytics.read'
  ],
  receptionist: [
    'patients.read', 'patients.create', 'patients.update',
    'appointments.*', 'billing.read', 'billing.create'
  ],
  nurse: [
    'patients.read', 'appointments.read', 'clinicalRecords.read',
    'inventory.read'
  ],
  accountant: [
    'billing.*', 'payments.*', 'analytics.read', 'inventory.read'
  ]
};

// Get staff members for a clinic
router.get('/:clinicId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { role, isActive } = req.query;
    const db = getDb();

    let query = db.collection(collections.staff)
      .where('clinicId', '==', clinicId);

    if (role) {
      query = query.where('role', '==', role);
    }

    if (isActive !== undefined) {
      query = query.where('isActive', '==', isActive === 'true');
    }

    const snapshot = await query.orderBy('name').get();

    const staff = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      staff.push({
        id: data.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        role: data.role,
        loginId: data.loginId,
        isActive: data.isActive,
        lastLogin: data.lastLogin,
        createdAt: data.createdAt
      });
    });

    res.json({
      success: true,
      staff
    });
  } catch (error) {
    console.error('Get staff error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch staff' });
  }
});

// Get single staff member
router.get('/:clinicId/:staffId', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const { clinicId, staffId } = req.params;
    const db = getDb();

    const staffDoc = await db.collection(collections.staff).doc(staffId).get();

    if (!staffDoc.exists) {
      return res.status(404).json({ success: false, error: 'Staff member not found' });
    }

    const staffData = staffDoc.data();

    if (staffData.clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const { password, ...safeData } = staffData;

    res.json({
      success: true,
      staff: safeData
    });
  } catch (error) {
    console.error('Get staff error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch staff member' });
  }
});

// Create staff member
router.post('/:clinicId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), auditLog('staff_create'), async (req, res) => {
  try {
    const { clinicId } = req.params;
    const { name, email, phone, role, loginId, password } = req.body;

    if (!name || !role || !loginId || !password) {
      return res.status(400).json({
        success: false,
        error: 'Name, role, login ID, and password required'
      });
    }

    const validRoles = ['admin', 'doctor', 'receptionist', 'nurse', 'accountant'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role'
      });
    }

    const db = getDb();

    // Check for duplicate loginId
    const existingStaff = await db.collection(collections.staff)
      .where('loginId', '==', loginId)
      .limit(1)
      .get();

    if (!existingStaff.empty) {
      return res.status(400).json({
        success: false,
        error: 'Login ID already exists'
      });
    }

    const staffId = uuidv4();
    const hashedPassword = await bcrypt.hash(password, 10);

    const staffMember = {
      id: staffId,
      clinicId,
      name,
      email: email || null,
      phone: phone || null,
      role,
      loginId,
      password: hashedPassword,
      permissions: rolePermissions[role] || [],
      isActive: true,
      lastLogin: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: req.user.uid
    };

    await db.collection(collections.staff).doc(staffId).set(staffMember);

    // If doctor, create doctor profile
    if (role === 'doctor') {
      const doctorId = uuidv4();
      await db.collection(collections.doctors).doc(doctorId).set({
        id: doctorId,
        staffId,
        clinicId,
        name,
        email: email || null,
        phone: phone || null,
        specialization: '',
        qualification: '',
        registrationNo: '',
        schedule: {},
        isActive: true,
        createdAt: FieldValue.serverTimestamp()
      });
    }

    res.status(201).json({
      success: true,
      staff: {
        id: staffId,
        name,
        email,
        phone,
        role,
        loginId,
        isActive: true
      }
    });
  } catch (error) {
    console.error('Create staff error:', error);
    res.status(500).json({ success: false, error: 'Failed to create staff member' });
  }
});

// Update staff member
router.patch('/:clinicId/:staffId', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), auditLog('staff_update'), async (req, res) => {
  try {
    const { clinicId, staffId } = req.params;
    const updates = req.body;
    const db = getDb();

    const staffDoc = await db.collection(collections.staff).doc(staffId).get();

    if (!staffDoc.exists) {
      return res.status(404).json({ success: false, error: 'Staff member not found' });
    }

    if (staffDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Hash password if being updated
    if (updates.password) {
      updates.password = await bcrypt.hash(updates.password, 10);
    }

    // Update permissions if role changed
    if (updates.role) {
      updates.permissions = rolePermissions[updates.role] || [];
    }

    updates.updatedAt = FieldValue.serverTimestamp();
    updates.updatedBy = req.user.uid;

    delete updates.id;
    delete updates.clinicId;
    delete updates.createdAt;

    await staffDoc.ref.update(updates);

    res.json({
      success: true,
      message: 'Staff member updated'
    });
  } catch (error) {
    console.error('Update staff error:', error);
    res.status(500).json({ success: false, error: 'Failed to update staff member' });
  }
});

// Deactivate staff member
router.post('/:clinicId/:staffId/deactivate', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), auditLog('staff_deactivate'), async (req, res) => {
  try {
    const { clinicId, staffId } = req.params;
    const db = getDb();

    const staffDoc = await db.collection(collections.staff).doc(staffId).get();

    if (!staffDoc.exists) {
      return res.status(404).json({ success: false, error: 'Staff member not found' });
    }

    if (staffDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await staffDoc.ref.update({
      isActive: false,
      deactivatedAt: FieldValue.serverTimestamp(),
      deactivatedBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Staff member deactivated'
    });
  } catch (error) {
    console.error('Deactivate staff error:', error);
    res.status(500).json({ success: false, error: 'Failed to deactivate staff member' });
  }
});

// Reactivate staff member
router.post('/:clinicId/:staffId/reactivate', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, staffId } = req.params;
    const db = getDb();

    const staffDoc = await db.collection(collections.staff).doc(staffId).get();

    if (!staffDoc.exists) {
      return res.status(404).json({ success: false, error: 'Staff member not found' });
    }

    if (staffDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    await staffDoc.ref.update({
      isActive: true,
      reactivatedAt: FieldValue.serverTimestamp(),
      reactivatedBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Staff member reactivated'
    });
  } catch (error) {
    console.error('Reactivate staff error:', error);
    res.status(500).json({ success: false, error: 'Failed to reactivate staff member' });
  }
});

// Reset staff password
router.post('/:clinicId/:staffId/reset-password', authenticateToken, requireClinicAccess, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const { clinicId, staffId } = req.params;
    const { newPassword } = req.body;
    const db = getDb();

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters'
      });
    }

    const staffDoc = await db.collection(collections.staff).doc(staffId).get();

    if (!staffDoc.exists) {
      return res.status(404).json({ success: false, error: 'Staff member not found' });
    }

    if (staffDoc.data().clinicId !== clinicId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await staffDoc.ref.update({
      password: hashedPassword,
      passwordResetAt: FieldValue.serverTimestamp(),
      passwordResetBy: req.user.uid
    });

    res.json({
      success: true,
      message: 'Password reset successfully'
    });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ success: false, error: 'Failed to reset password' });
  }
});

// Get roles and permissions
router.get('/:clinicId/roles/list', authenticateToken, requireClinicAccess, async (req, res) => {
  try {
    const roles = Object.keys(rolePermissions).map(role => ({
      id: role,
      name: role.charAt(0).toUpperCase() + role.slice(1),
      permissions: rolePermissions[role]
    }));

    res.json({
      success: true,
      roles: roles.filter(r => r.id !== 'owner')
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch roles' });
  }
});

// Staff self-change password
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const db = getDb();

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        error: 'Current and new password required'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 6 characters'
      });
    }

    const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();

    if (!staffDoc.exists) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const staffData = staffDoc.data();

    const isValid = await bcrypt.compare(currentPassword, staffData.password);
    if (!isValid) {
      return res.status(401).json({
        success: false,
        error: 'Current password is incorrect'
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await staffDoc.ref.update({
      password: hashedPassword,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, error: 'Failed to change password' });
  }
});

module.exports = router;
