import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from '../config/firebase.js';
import { requireAuth } from '../middleware/auth.js';
import { imageUpload, validateUploadedFile } from '../middleware/imageUpload.js';
import { cleanupOrphanedUpload } from '../services/imageCleanup.js';
import { uploadImage } from '../services/cloudinaryStorage.js';
import {
  getPasswordResetEmailConfig,
  sendEmailVerificationCode,
  sendPasswordResetEmail
} from '../services/passwordResetEmail.js';

const router = Router();
const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password recovery requests. Please try again later.' }
});
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset attempts. Please try again later.' }
});
const emailVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many email verification attempts. Please try again later.' }
});
const resendVerificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification email requests. Please try again later.' }
});
const googleLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many Google sign-in attempts. Please try again later.' }
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' }
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Please try again later.' }
});

function assertJwtSecret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24) {
    throw Object.assign(new Error('Set JWT_SECRET to at least 24 characters in .env.'), { statusCode: 503 });
  }
}

function createToken(user) {
  assertJwtSecret();
  return jwt.sign({
    id: user.id,
    email: user.email,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0
  }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

const passwordResetResponse = {
  message: 'If that email is registered, reset instructions can be sent when email delivery is available.'
};
const emailVerificationResponse = {
  message: 'If an account exists for that email and still needs verification, a verification code can be sent.'
};
const verificationCodeLifetime = 10 * 60 * 1000;
const verificationCodeAttempts = 5;

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function hashOpaqueToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

function createVerificationCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function hashVerificationCode(email, code) {
  assertJwtSecret();
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(`${email}:${code}`)
    .digest('hex');
}

function matchesVerificationCode(email, code, storedHash) {
  if (typeof storedHash !== 'string' || !/^[a-f0-9]{64}$/.test(storedHash)) return false;
  const expected = Buffer.from(hashVerificationCode(email, code), 'hex');
  const actual = Buffer.from(storedHash, 'hex');
  return timingSafeEqual(expected, actual);
}

router.get('/google-config', (req, res) => {
  const config = {
    apiKey: process.env.FIREBASE_WEB_API_KEY,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN,
    projectId: process.env.FIREBASE_PROJECT_ID,
    appId: process.env.FIREBASE_WEB_APP_ID
  };
  const missing = [
    ['FIREBASE_WEB_API_KEY', config.apiKey],
    ['FIREBASE_AUTH_DOMAIN', config.authDomain],
    ['FIREBASE_PROJECT_ID', config.projectId],
    ['FIREBASE_WEB_APP_ID', config.appId]
  ].filter(([, value]) => !value?.trim()).map(([name]) => name);
  if (missing.length) {
    return res.status(503).json({
      error: `Google sign-in is not configured. Set ${missing.join(', ')} in .env.`
    });
  }
  return res.json({ config });
});

router.post('/google', googleLoginLimiter, async (req, res, next) => {
  try {
    assertJwtSecret();
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    if (typeof body.idToken !== 'string' || body.idToken.length < 20 || body.idToken.length > 10000) {
      return res.status(400).json({ error: 'A valid Google sign-in token is required.' });
    }

    const db = getDatabase();
    let decoded;
    try {
      decoded = await getAuth().verifyIdToken(body.idToken, true);
    } catch (error) {
      if (['auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired',
        'auth/id-token-revoked', 'auth/user-disabled'].includes(error.code)) {
        return res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
      }
      throw error;
    }

    if (decoded.firebase?.sign_in_provider !== 'google.com' ||
        decoded.email_verified !== true || typeof decoded.email !== 'string') {
      return res.status(401).json({ error: 'Use a verified Google account to sign in.' });
    }

    const email = decoded.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
    }
    const userId = createHash('sha256').update(email).digest('hex');
    const userRef = db.collection('users').doc(userId);
    const account = await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(userRef);
      if (existing.exists) {
        const record = existing.data();
        if (record.active === false) return null;
        if (record.emailVerified !== true) {
          transaction.update(userRef, {
            emailVerified: true,
            emailVerifiedAt: new Date().toISOString()
          });
        }
        return {
          id: existing.id,
          name: record.name,
          email: record.email,
          role: record.role || 'user',
          sessionVersion: Number.isInteger(record.sessionVersion) ? record.sessionVersion : 0
        };
      }

      const record = {
        name: typeof decoded.name === 'string' && decoded.name.trim()
          ? decoded.name.trim().slice(0, 100)
          : email.split('@')[0].slice(0, 100),
        email,
        role: 'user',
        createdAt: new Date().toISOString(),
        sessionVersion: 0,
        active: true,
        emailVerified: true,
        emailVerifiedAt: new Date().toISOString(),
        googleUid: decoded.uid
      };
      transaction.create(userRef, record);
      return { id: userId, name: record.name, email, role: record.role, sessionVersion: 0 };
    });

    if (!account) return res.status(403).json({ error: 'This account is unavailable.' });
    const user = { id: account.id, name: account.name, email: account.email, role: account.role };
    return res.json({ token: createToken(account), user });
  } catch (error) {
    return next(error);
  }
});

router.post('/forgot-password', passwordResetRequestLimiter, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    if (!isValidEmail(body.email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    getPasswordResetEmailConfig();
    const email = body.email.trim().toLowerCase();
    const matches = await getDatabase().collection('users').where('email', '==', email).limit(1).get();
    if (matches.empty || matches.docs[0].data().active === false) {
      return res.json(passwordResetResponse);
    }

    const user = matches.docs[0];
    const token = createOpaqueToken();
    const tokenHash = hashOpaqueToken(token);
    const now = Date.now();
    const resetRef = getDatabase().collection('passwordResets').doc(user.id);
    await resetRef.set({
      userId: user.id,
      tokenHash,
      createdAt: now,
      expiresAt: now + 30 * 60 * 1000,
      used: false
    });

    try {
      await sendPasswordResetEmail(email, token);
    } catch {
      console.error('Password reset email delivery failed.');
      try {
        await resetRef.update({ used: true, usedAt: Date.now() });
      } catch {
        console.error('Could not invalidate an undelivered password reset token.');
      }
    }
    return res.json(passwordResetResponse);
  } catch (error) {
    return next(error);
  }
});

router.post('/verify-email', emailVerificationLimiter, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    if (!isValidEmail(body.email) || typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) {
      return res.status(400).json({ error: 'Enter the email address and six-digit verification code.' });
    }

    const db = getDatabase();
    const email = body.email.trim().toLowerCase();
    const userId = hashOpaqueToken(email);
    const verificationRef = db.collection('emailVerifications').doc(userId);
    const now = Date.now();
    const result = await db.runTransaction(async (transaction) => {
      const verification = await transaction.get(verificationRef);
      if (!verification.exists) return 'invalid';
      const verificationData = verification.data();
      if (verificationData.used || !Number.isFinite(verificationData.expiresAt) ||
          verificationData.expiresAt <= now || verificationData.attempts >= verificationCodeAttempts) {
        return 'invalid';
      }

      const userRef = db.collection('users').doc(verificationData.userId);
      const user = await transaction.get(userRef);
      if (!user.exists || user.data().active === false || user.data().emailVerified !== false) {
        return 'invalid';
      }
      if (!matchesVerificationCode(email, body.code, verificationData.codeHash)) {
        const attempts = (Number.isInteger(verificationData.attempts) ? verificationData.attempts : 0) + 1;
        transaction.update(verificationRef, {
          attempts,
          ...(attempts >= verificationCodeAttempts ? { used: true, usedAt: now } : {})
        });
        return 'invalid';
      }

      transaction.update(userRef, {
        emailVerified: true,
        emailVerifiedAt: new Date(now).toISOString()
      });
      transaction.update(verificationRef, { used: true, usedAt: now });
      return 'verified';
    });

    if (result !== 'verified') return res.status(400).json({ error: 'This verification code is invalid or expired.' });
    return res.json({ message: 'Email verified. You can now sign in.' });
  } catch (error) {
    return next(error);
  }
});

router.post('/resend-verification', resendVerificationLimiter, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    if (!isValidEmail(body.email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    getPasswordResetEmailConfig();
    const email = body.email.trim().toLowerCase();
    const matches = await getDatabase().collection('users').where('email', '==', email).limit(1).get();
    if (matches.empty) return res.json(emailVerificationResponse);
    const user = matches.docs[0];
    const record = user.data();
    if (record.active === false || record.emailVerified !== false) {
      return res.json(emailVerificationResponse);
    }

    const code = createVerificationCode();
    const now = Date.now();
    const verificationRef = getDatabase().collection('emailVerifications').doc(user.id);
    await verificationRef.set({
      userId: user.id,
      codeHash: hashVerificationCode(email, code),
      createdAt: now,
      expiresAt: now + verificationCodeLifetime,
      attempts: 0,
      used: false
    });
    try {
      await sendEmailVerificationCode(email, code);
    } catch {
      console.error('Email verification delivery failed.');
      try {
        await verificationRef.update({ used: true, usedAt: Date.now() });
      } catch {
        console.error('Could not invalidate an undelivered email verification code.');
      }
    }
    return res.json(emailVerificationResponse);
  } catch (error) {
    return next(error);
  }
});

router.post('/reset-password', passwordResetLimiter, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const { token, password, confirmPassword } = body;
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token) ||
        typeof password !== 'string' || Buffer.byteLength(password, 'utf8') < 8 ||
        Buffer.byteLength(password, 'utf8') > 72 ||
        typeof confirmPassword !== 'string' || password !== confirmPassword) {
      return res.status(400).json({
        error: 'Enter a valid reset link and matching passwords between 8 and 72 bytes.'
      });
    }

    const tokenHash = hashOpaqueToken(token);
    const db = getDatabase();
    const matches = await db.collection('passwordResets').where('tokenHash', '==', tokenHash).limit(1).get();
    if (matches.empty) return res.status(400).json({ error: 'This password reset link is invalid or expired.' });

    const resetRef = matches.docs[0].ref;
    const passwordHash = await bcrypt.hash(password, 12);
    const now = Date.now();
    const result = await db.runTransaction(async (transaction) => {
      const reset = await transaction.get(resetRef);
      if (!reset.exists) return false;
      const resetData = reset.data();
      if (resetData.tokenHash !== tokenHash || resetData.used ||
          !Number.isFinite(resetData.expiresAt) || resetData.expiresAt <= now) return false;

      const userRef = db.collection('users').doc(resetData.userId);
      const user = await transaction.get(userRef);
      if (!user.exists || user.data().active === false) return false;
      transaction.update(userRef, {
        passwordHash,
        sessionVersion: (Number.isInteger(user.data().sessionVersion) ? user.data().sessionVersion : 0) + 1,
        passwordUpdatedAt: new Date(now).toISOString()
      });
      transaction.update(resetRef, { used: true, usedAt: now });
      return true;
    });

    if (!result) return res.status(400).json({ error: 'This password reset link is invalid or expired.' });
    return res.json({ message: 'Password updated. Log in using your new password.' });
  } catch (error) {
    return next(error);
  }
});

router.post('/register', registrationLimiter, async (req, res, next) => {
  try {
    assertJwtSecret();
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const passwordBytes = Buffer.byteLength(password, 'utf8');
    if (name.length < 2 || name.length > 100 ||
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        passwordBytes < 8 || passwordBytes > 72) {
      return res.status(400).json({
        error: 'Enter your name, a valid email, and a password between 8 and 72 bytes.'
      });
    }
    getPasswordResetEmailConfig();
    const db = getDatabase();
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.collection('users').where('email', '==', normalizedEmail).limit(1).get();
    if (!existing.empty) return res.status(409).json({ error: 'An account with that email already exists.' });

    const user = {
      name: name.trim().slice(0, 100),
      email: normalizedEmail,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'user',
      createdAt: new Date().toISOString(),
      sessionVersion: 0,
      active: true,
      emailVerified: false
    };
    const userId = hashOpaqueToken(normalizedEmail);
    const ref = db.collection('users').doc(userId);
    const verificationRef = db.collection('emailVerifications').doc(userId);
    const code = createVerificationCode();
    const now = Date.now();
    try {
      await db.runTransaction(async (transaction) => {
        const existingUser = await transaction.get(ref);
        if (existingUser.exists) {
          throw Object.assign(new Error('An account with that email already exists.'), { statusCode: 409 });
        }
        transaction.set(ref, user);
        transaction.set(verificationRef, {
          userId,
          codeHash: hashVerificationCode(normalizedEmail, code),
          createdAt: now,
          expiresAt: now + verificationCodeLifetime,
          attempts: 0,
          used: false
        });
      });
    } catch (error) {
      if (error.statusCode === 409) return res.status(409).json({ error: error.message });
      throw error;
    }
    try {
      await sendEmailVerificationCode(normalizedEmail, code);
    } catch {
      console.error('Registration verification email delivery failed.');
      try {
        await verificationRef.update({ used: true, usedAt: Date.now() });
      } catch {
        console.error('Could not invalidate an undelivered registration verification code.');
      }
      return res.status(503).json({
        error: 'Your account was created, but the verification email could not be sent. Check email configuration, then request another code.'
      });
    }
    return res.status(201).json({
      message: 'Account created. Check your email and verify your address before signing in.'
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    assertJwtSecret();
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const db = getDatabase();
    const matches = await db.collection('users').where('email', '==', email).limit(1).get();
    if (matches.empty) return res.status(401).json({ error: 'Email or password is incorrect.' });
    const doc = matches.docs[0];
    const record = doc.data();
    if (record.active === false || typeof record.passwordHash !== 'string' ||
        !await bcrypt.compare(password, record.passwordHash)) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    if (record.emailVerified === false) {
      return res.status(403).json({ error: 'Verify your email address before signing in. You can request a new verification code.' });
    }
    const user = {
      id: doc.id,
      name: record.name,
      email: record.email,
      role: record.role || 'user',
      sessionVersion: Number.isInteger(record.sessionVersion) ? record.sessionVersion : 0
    };
    return res.json({ token: createToken(user), user });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const doc = await getDatabase().collection('users').doc(req.user.id).get();
    if (!doc.exists || doc.data().active === false) return res.status(401).json({ error: 'Account is unavailable.' });
    const { name, email, role, photoUrl = '' } = doc.data();
    return res.json({ user: { id: doc.id, name, email, role, photoUrl } });
  } catch (error) {
    return next(error);
  }
});

router.get('/directory', requireAuth, async (req, res, next) => {
  try {
    const snapshot = await getDatabase().collection('users').get();
    const users = snapshot.docs.map((doc) => {
      const { name, active, photoUrl } = doc.data();
      return {
        name: typeof name === 'string' && name.trim() ? name.trim() : 'Unnamed account',
        active: active !== false,
        photoUrl: typeof photoUrl === 'string' ? photoUrl : ''
      };
    }).sort((left, right) => left.name.localeCompare(right.name));
    return res.json({ users });
  } catch (error) {
    return next(error);
  }
});

router.patch('/me', requireAuth, imageUpload.single('image'), async (req, res, next) => {
  let asset;
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 100) {
      return res.status(400).json({ error: 'Enter a name of no more than 100 characters.' });
    }
    if (Object.hasOwn(req.body || {}, 'photoPublicId')) {
      return res.status(400).json({ error: 'Profile photo references are assigned by the server.' });
    }
    validateUploadedFile(req.file);
    const ref = getDatabase().collection('users').doc(req.user.id);
    const doc = await ref.get();
    if (!doc.exists || doc.data().active === false) return res.status(401).json({ error: 'Account is unavailable.' });
    const previous = doc.data();
    if (req.file) asset = await uploadImage(req.file);
    const update = { name, updatedAt: new Date().toISOString() };
    if (asset) {
      update.photoUrl = asset.imageUrl;
      update.photoPublicId = asset.imagePublicId;
    }
    try {
      await ref.update(update);
    } catch (error) {
      if (asset) {
        const cleanup = await cleanupOrphanedUpload(asset.imagePublicId);
        if (!cleanup.deleted) {
          return res.status(503).json({
            error: cleanup.queued
              ? 'Account changes failed. The uploaded photo cleanup is queued for retry.'
              : 'Account changes failed and the uploaded photo cleanup could not be recorded. Contact an administrator.'
          });
        }
      }
      throw error;
    }

    let cleanupPending = false;
    let cleanupScheduled = false;
    if (asset && previous.photoPublicId && previous.photoPublicId !== asset.imagePublicId) {
      const cleanup = await cleanupOrphanedUpload(previous.photoPublicId);
      cleanupPending = !cleanup.deleted;
      cleanupScheduled = cleanup.queued;
    }
    return res.json({
      user: {
        id: doc.id,
        name,
        email: previous.email,
        role: previous.role || 'user',
        photoUrl: asset?.imageUrl || previous.photoUrl || ''
      },
      cleanupPending,
      cleanupScheduled
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
