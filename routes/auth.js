const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getDb, collections } = require('../firebase');
const { FieldValue } = require('firebase-admin/firestore');
const { authenticateToken } = require('../middleware/auth');

// Generate 4-digit OTP for demo accounts, 6-digit for real
const generateOTP = (phone) => {
  // Demo account uses simple 4-digit OTP
  if (phone === '+919000000000' || phone === '9000000000') {
    return '1234';
  }
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Helper to create JWT token
const createToken = (user) => {
  return jwt.sign(
    {
      uid: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      clinics: user.clinics || [user.clinicId],
      clinicId: user.defaultClinic || user.clinicId
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// Register new owner/clinic
router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password, clinicName, clinicType } = req.body;

    if (!name || !email || !phone || !password || !clinicName) {
      return res.status(400).json({
        success: false,
        error: 'All fields are required'
      });
    }

    const db = getDb();

    // Check if email or phone already exists
    const existingUser = await db.collection(collections.users)
      .where('email', '==', email.toLowerCase().trim())
      .limit(1)
      .get();

    if (!existingUser.empty) {
      return res.status(400).json({
        success: false,
        error: 'Email already registered'
      });
    }

    const existingPhone = await db.collection(collections.users)
      .where('phone', '==', phone)
      .limit(1)
      .get();

    if (!existingPhone.empty) {
      return res.status(400).json({
        success: false,
        error: 'Phone number already registered'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = uuidv4();
    const clinicId = uuidv4();

    // Create clinic
    await db.collection(collections.clinics).doc(clinicId).set({
      id: clinicId,
      ownerId: userId,
      name: clinicName,
      type: clinicType || 'general',
      phone: phone,
      email: email.toLowerCase().trim(),
      address: {},
      businessHours: {
        monday: { open: '09:00', close: '18:00', isOpen: true },
        tuesday: { open: '09:00', close: '18:00', isOpen: true },
        wednesday: { open: '09:00', close: '18:00', isOpen: true },
        thursday: { open: '09:00', close: '18:00', isOpen: true },
        friday: { open: '09:00', close: '18:00', isOpen: true },
        saturday: { open: '09:00', close: '14:00', isOpen: true },
        sunday: { open: '00:00', close: '00:00', isOpen: false }
      },
      specializations: [],
      subscription: 'trial',
      settings: {
        language: 'en',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        appointmentDuration: 30,
        reminderHours: 24
      },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    // Create user
    await db.collection(collections.users).doc(userId).set({
      id: userId,
      name,
      email: email.toLowerCase().trim(),
      phone,
      password: hashedPassword,
      role: 'owner',
      clinics: [clinicId],
      defaultClinic: clinicId,
      isActive: true,
      emailVerified: false,
      phoneVerified: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    // Create doctor profile for owner
    const doctorId = uuidv4();
    await db.collection(collections.doctors).doc(doctorId).set({
      id: doctorId,
      userId: userId,
      clinicId: clinicId,
      name: name,
      email: email.toLowerCase().trim(),
      phone: phone,
      specialization: '',
      qualification: '',
      registrationNo: '',
      schedule: {},
      isActive: true,
      createdAt: FieldValue.serverTimestamp()
    });

    // Generate token
    const token = jwt.sign(
      { uid: userId, email: email.toLowerCase().trim(), role: 'owner', clinics: [clinicId], clinicId },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      token,
      user: {
        id: userId,
        name,
        email: email.toLowerCase().trim(),
        phone,
        role: 'owner'
      },
      clinic: {
        id: clinicId,
        name: clinicName,
        type: clinicType || 'general'
      },
      firstTimeUser: true
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      error: 'Registration failed'
    });
  }
});

// Login with email/password
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password required'
      });
    }

    const db = getDb();

    const userSnapshot = await db.collection(collections.users)
      .where('email', '==', email.toLowerCase().trim())
      .limit(1)
      .get();

    if (userSnapshot.empty) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }

    const userDoc = userSnapshot.docs[0];
    const user = userDoc.data();

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        error: 'Account is deactivated',
        inactive: true
      });
    }

    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }

    // Get default clinic
    let clinic = null;
    if (user.defaultClinic || user.clinicId) {
      const clinicId = user.defaultClinic || user.clinicId;
      const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
      if (clinicDoc.exists) {
        clinic = clinicDoc.data();
      }
    }

    const token = createToken(user);

    // Update last login
    await userDoc.ref.update({
      lastLogin: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role
      },
      clinic
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Login failed'
    });
  }
});

// Staff login
router.post('/staff/login', async (req, res) => {
  try {
    const { loginId, password } = req.body;

    if (!loginId || !password) {
      return res.status(400).json({
        success: false,
        error: 'Login ID and password required'
      });
    }

    const db = getDb();

    const staffSnapshot = await db.collection(collections.staff)
      .where('loginId', '==', loginId)
      .limit(1)
      .get();

    if (staffSnapshot.empty) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }

    const staffDoc = staffSnapshot.docs[0];
    const staff = staffDoc.data();

    if (!staff.isActive) {
      return res.status(401).json({
        success: false,
        error: 'Account is deactivated',
        inactive: true
      });
    }

    const isValidPassword = await bcrypt.compare(password, staff.password);

    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        error: 'Invalid credentials'
      });
    }

    // Get clinic
    const clinicDoc = await db.collection(collections.clinics).doc(staff.clinicId).get();
    const clinic = clinicDoc.exists ? clinicDoc.data() : null;

    const token = jwt.sign(
      {
        uid: staff.id,
        email: staff.email,
        role: staff.role,
        clinicId: staff.clinicId,
        staffId: staff.id
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Update last login
    await staffDoc.ref.update({
      lastLogin: FieldValue.serverTimestamp()
    });

    res.json({
      success: true,
      token,
      user: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        phone: staff.phone,
        role: staff.role
      },
      clinic
    });
  } catch (error) {
    console.error('Staff login error:', error);
    res.status(500).json({
      success: false,
      error: 'Login failed'
    });
  }
});

// Send OTP for phone login
router.post('/phone/send-otp', async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: 'Phone number is required'
      });
    }

    const db = getDb();
    const otp = generateOTP(phone);
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store OTP in database
    await db.collection('otp_verification').add({
      phone,
      otp,
      otpExpiry,
      createdAt: FieldValue.serverTimestamp()
    });

    // Log OTP for development (in production, send via SMS)
    console.log(`OTP for ${phone}: ${otp}`);

    res.json({
      success: true,
      message: 'OTP sent successfully'
    });
  } catch (error) {
    console.error('Send OTP error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send OTP'
    });
  }
});

// Verify phone OTP
router.post('/phone/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;

    if (!phone || !otp) {
      return res.status(400).json({
        success: false,
        error: 'Phone and OTP are required'
      });
    }

    const db = getDb();

    // Check OTP - simplified query to avoid index requirement
    const otpSnapshot = await db.collection('otp_verification')
      .where('phone', '==', phone)
      .get();

    // Find matching OTP
    let matchingOtpDoc = null;
    otpSnapshot.forEach(doc => {
      const data = doc.data();
      if (data.otp === otp && !matchingOtpDoc) {
        matchingOtpDoc = { ref: doc.ref, data };
      }
    });

    if (!matchingOtpDoc) {
      return res.status(401).json({
        success: false,
        error: 'Invalid OTP'
      });
    }

    // Check expiry
    const otpExpiry = matchingOtpDoc.data.otpExpiry;
    const expiryDate = otpExpiry?.toDate ? otpExpiry.toDate() : new Date(otpExpiry);
    if (new Date() > expiryDate) {
      await matchingOtpDoc.ref.delete(); // Clean up expired OTP
      return res.status(401).json({
        success: false,
        error: 'OTP has expired'
      });
    }

    // Delete used OTP
    await matchingOtpDoc.ref.delete();

    // Check if user exists
    const userSnapshot = await db.collection(collections.users)
      .where('phone', '==', phone)
      .limit(1)
      .get();

    let user, isNewUser = false;

    if (userSnapshot.empty) {
      // Create new user
      const userId = uuidv4();
      const clinicId = uuidv4();

      // Create default clinic for new user
      await db.collection(collections.clinics).doc(clinicId).set({
        id: clinicId,
        ownerId: userId,
        name: 'My Clinic',
        type: 'general',
        phone: phone,
        address: {},
        businessHours: {
          monday: { open: '09:00', close: '18:00', isOpen: true },
          tuesday: { open: '09:00', close: '18:00', isOpen: true },
          wednesday: { open: '09:00', close: '18:00', isOpen: true },
          thursday: { open: '09:00', close: '18:00', isOpen: true },
          friday: { open: '09:00', close: '18:00', isOpen: true },
          saturday: { open: '09:00', close: '14:00', isOpen: true },
          sunday: { open: '00:00', close: '00:00', isOpen: false }
        },
        specializations: [],
        subscription: 'trial',
        settings: {
          language: 'en',
          currency: 'INR',
          timezone: 'Asia/Kolkata',
          appointmentDuration: 30,
          reminderHours: 24
        },
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      user = {
        id: userId,
        phone,
        name: 'Clinic Owner',
        role: 'owner',
        clinics: [clinicId],
        defaultClinic: clinicId,
        isActive: true,
        phoneVerified: true,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };

      await db.collection(collections.users).doc(userId).set(user);
      isNewUser = true;
    } else {
      user = userSnapshot.docs[0].data();
      // Update phone verified status
      await userSnapshot.docs[0].ref.update({
        phoneVerified: true,
        lastLogin: FieldValue.serverTimestamp()
      });
    }

    // Get clinic
    let clinic = null;
    if (user.defaultClinic || user.clinicId) {
      const clinicDoc = await db.collection(collections.clinics)
        .doc(user.defaultClinic || user.clinicId)
        .get();
      if (clinicDoc.exists) {
        clinic = clinicDoc.data();
      }
    }

    const token = createToken(user);

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role
      },
      clinic,
      firstTimeUser: isNewUser,
      redirectTo: '/dashboard'
    });
  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({
      success: false,
      error: 'Verification failed'
    });
  }
});

// Firebase OTP verification (for real phone numbers via Firebase)
router.post('/firebase/verify', async (req, res) => {
  try {
    const { uid, phoneNumber, email, displayName, photoURL } = req.body;

    if (!uid) {
      return res.status(400).json({
        success: false,
        error: 'Firebase UID is required'
      });
    }

    const db = getDb();
    let userId, isNewUser = false;
    let userDoc = null;

    // Check if user exists by Firebase UID
    let existingUserQuery = await db.collection(collections.users)
      .where('firebaseUid', '==', uid)
      .get();

    if (!existingUserQuery.empty) {
      userDoc = existingUserQuery.docs[0];
      userId = userDoc.id;
      console.log('User found by Firebase UID:', userId);
    } else {
      // Check by phone number
      if (phoneNumber) {
        const phoneQuery = await db.collection(collections.users)
          .where('phone', '==', phoneNumber)
          .get();

        if (!phoneQuery.empty) {
          userDoc = phoneQuery.docs[0];
          userId = userDoc.id;

          // Link Firebase UID
          await db.collection(collections.users).doc(userId).update({
            firebaseUid: uid,
            phoneVerified: true,
            updatedAt: FieldValue.serverTimestamp()
          });
          console.log('User found by phone, linked Firebase UID:', userId);
        }
      }

      // Check by email
      if (!userDoc && email) {
        const emailQuery = await db.collection(collections.users)
          .where('email', '==', email.toLowerCase().trim())
          .get();

        if (!emailQuery.empty) {
          userDoc = emailQuery.docs[0];
          userId = userDoc.id;

          // Link Firebase UID
          const updateData = {
            firebaseUid: uid,
            emailVerified: true,
            updatedAt: FieldValue.serverTimestamp()
          };
          if (phoneNumber && !userDoc.data().phone) {
            updateData.phone = phoneNumber;
            updateData.phoneVerified = true;
          }
          await db.collection(collections.users).doc(userId).update(updateData);
          console.log('User found by email, linked Firebase UID:', userId);
        }
      }

      // New user
      if (!userDoc) {
        userId = uuidv4();
        const clinicId = uuidv4();

        // Create default clinic
        await db.collection(collections.clinics).doc(clinicId).set({
          id: clinicId,
          ownerId: userId,
          name: 'My Clinic',
          type: 'general',
          phone: phoneNumber || '',
          email: email ? email.toLowerCase().trim() : '',
          address: {},
          businessHours: {
            monday: { open: '09:00', close: '18:00', isOpen: true },
            tuesday: { open: '09:00', close: '18:00', isOpen: true },
            wednesday: { open: '09:00', close: '18:00', isOpen: true },
            thursday: { open: '09:00', close: '18:00', isOpen: true },
            friday: { open: '09:00', close: '18:00', isOpen: true },
            saturday: { open: '09:00', close: '14:00', isOpen: true },
            sunday: { open: '00:00', close: '00:00', isOpen: false }
          },
          specializations: [],
          subscription: 'trial',
          settings: {
            language: 'en',
            currency: 'INR',
            timezone: 'Asia/Kolkata',
            appointmentDuration: 30,
            reminderHours: 24
          },
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });

        const newUser = {
          id: userId,
          firebaseUid: uid,
          phone: phoneNumber || null,
          email: email ? email.toLowerCase().trim() : null,
          name: displayName || 'Clinic Owner',
          photoURL: photoURL || null,
          role: 'owner',
          clinics: [clinicId],
          defaultClinic: clinicId,
          emailVerified: !!email,
          phoneVerified: !!phoneNumber,
          provider: email ? 'google' : 'firebase',
          isActive: true,
          setupComplete: false,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        };

        await db.collection(collections.users).doc(userId).set(newUser);
        userDoc = { data: () => newUser };
        isNewUser = true;
        console.log('New user created:', userId);
      }
    }

    const userData = userDoc.data();

    // Update last login
    if (!isNewUser) {
      await db.collection(collections.users).doc(userId).update({
        lastLogin: FieldValue.serverTimestamp()
      });
    }

    // Get clinic
    let clinic = null;
    if (userData.defaultClinic || userData.clinicId) {
      const clinicDoc = await db.collection(collections.clinics)
        .doc(userData.defaultClinic || userData.clinicId)
        .get();
      if (clinicDoc.exists) {
        clinic = clinicDoc.data();
      }
    }

    const token = jwt.sign(
      {
        uid: userId,
        email: userData.email,
        phone: userData.phone,
        role: userData.role,
        clinics: userData.clinics || [userData.clinicId],
        clinicId: userData.defaultClinic || userData.clinicId
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      token,
      user: {
        id: userId,
        name: userData.name,
        email: userData.email,
        phone: userData.phone,
        role: userData.role,
        photoURL: userData.photoURL
      },
      clinic,
      firstTimeUser: isNewUser,
      redirectTo: '/dashboard'
    });
  } catch (error) {
    console.error('Firebase verification error:', error);
    res.status(500).json({
      success: false,
      error: 'Firebase verification failed'
    });
  }
});

// Google OAuth login
router.post('/google', async (req, res) => {
  try {
    const { uid, email, name, picture } = req.body;

    if (!uid || !email) {
      return res.status(400).json({
        success: false,
        error: 'Missing required user data'
      });
    }

    const db = getDb();

    // Check if user exists by email
    let userDoc = await db.collection(collections.users)
      .where('email', '==', email.toLowerCase().trim())
      .get();

    let userId;
    let isNewUser = false;
    let clinic = null;

    if (userDoc.empty) {
      // New Google user
      userId = uuidv4();
      const clinicId = uuidv4();

      // Create default clinic
      await db.collection(collections.clinics).doc(clinicId).set({
        id: clinicId,
        ownerId: userId,
        name: 'My Clinic',
        type: 'general',
        email: email.toLowerCase().trim(),
        address: {},
        businessHours: {
          monday: { open: '09:00', close: '18:00', isOpen: true },
          tuesday: { open: '09:00', close: '18:00', isOpen: true },
          wednesday: { open: '09:00', close: '18:00', isOpen: true },
          thursday: { open: '09:00', close: '18:00', isOpen: true },
          friday: { open: '09:00', close: '18:00', isOpen: true },
          saturday: { open: '09:00', close: '14:00', isOpen: true },
          sunday: { open: '00:00', close: '00:00', isOpen: false }
        },
        specializations: [],
        subscription: 'trial',
        settings: {
          language: 'en',
          currency: 'INR',
          timezone: 'Asia/Kolkata',
          appointmentDuration: 30,
          reminderHours: 24
        },
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      const newUser = {
        id: userId,
        email: email.toLowerCase().trim(),
        name,
        picture,
        googleUid: uid,
        role: 'owner',
        clinics: [clinicId],
        defaultClinic: clinicId,
        emailVerified: true,
        phoneVerified: false,
        provider: 'google',
        isActive: true,
        setupComplete: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };

      await db.collection(collections.users).doc(userId).set(newUser);
      isNewUser = true;

      // Get created clinic
      const clinicDoc = await db.collection(collections.clinics).doc(clinicId).get();
      clinic = clinicDoc.data();

      console.log('New Google user created:', userId);
    } else {
      // Existing user
      userId = userDoc.docs[0].id;
      const userData = userDoc.docs[0].data();

      // Update with Google info
      await userDoc.docs[0].ref.update({
        picture: picture || userData.picture,
        googleUid: uid,
        emailVerified: true,
        lastLogin: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      // Get clinic
      if (userData.defaultClinic || userData.clinicId) {
        const clinicDoc = await db.collection(collections.clinics)
          .doc(userData.defaultClinic || userData.clinicId)
          .get();
        if (clinicDoc.exists) {
          clinic = clinicDoc.data();
        }
      }
    }

    const user = userDoc.empty ? {
      id: userId,
      email: email.toLowerCase().trim(),
      name,
      picture,
      role: 'owner'
    } : {
      id: userId,
      ...userDoc.docs[0].data(),
      picture: picture || userDoc.docs[0].data().picture
    };

    const token = jwt.sign(
      {
        uid: userId,
        email: user.email,
        role: user.role,
        clinics: user.clinics || [user.clinicId],
        clinicId: user.defaultClinic || user.clinicId
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: isNewUser ? 'Welcome! Account created successfully.' : 'Google login successful',
      token,
      user: {
        id: userId,
        email: user.email,
        name: user.name,
        picture: user.picture,
        role: user.role,
        setupComplete: user.setupComplete || false
      },
      clinic,
      firstTimeUser: isNewUser,
      isNewUser,
      redirectTo: '/dashboard'
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({
      success: false,
      error: 'Google authentication failed'
    });
  }
});

// Get current user
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const db = getDb();
    const userDoc = await db.collection(collections.users).doc(req.user.uid).get();

    if (!userDoc.exists) {
      // Try staff collection
      const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();
      if (!staffDoc.exists) {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }

      const staff = staffDoc.data();
      return res.json({
        success: true,
        user: {
          id: staff.id,
          name: staff.name,
          email: staff.email,
          phone: staff.phone,
          role: staff.role,
          clinicId: staff.clinicId
        }
      });
    }

    const user = userDoc.data();
    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        clinics: user.clinics,
        defaultClinic: user.defaultClinic
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user'
    });
  }
});

// Update password
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const db = getDb();

    const userDoc = await db.collection(collections.users).doc(req.user.uid).get();
    let docRef = userDoc.ref;
    let userData = userDoc.exists ? userDoc.data() : null;

    if (!userData) {
      const staffDoc = await db.collection(collections.staff).doc(req.user.uid).get();
      if (!staffDoc.exists) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }
      docRef = staffDoc.ref;
      userData = staffDoc.data();
    }

    const isValid = await bcrypt.compare(currentPassword, userData.password);
    if (!isValid) {
      return res.status(401).json({ success: false, error: 'Current password is incorrect' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await docRef.update({
      password: hashedPassword,
      updatedAt: FieldValue.serverTimestamp()
    });

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, error: 'Failed to change password' });
  }
});

// Logout (client-side token removal, but we can track it)
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Logout failed' });
  }
});

module.exports = router;
