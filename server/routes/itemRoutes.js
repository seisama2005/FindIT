import { Router } from 'express';
import multer from 'multer';
import { getDatabase } from '../config/firebase.js';
import { requireAuth, requireOwnerOrAdmin } from '../middleware/auth.js';
import { validateItem } from '../services/validation.js';
import { deleteImage, uploadImage } from '../services/cloudinaryStorage.js';
import {
  cleanupOrphanedUpload,
  createCleanupRecord,
  getCleanupReference,
  retryCloudinaryDeletion
} from '../services/imageCleanup.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      return callback(Object.assign(new Error('Upload a JPG, PNG, WebP, or GIF image.'), { statusCode: 400 }));
    }
    return callback(null, true);
  }
});

function hasValidImageSignature(file) {
  const { buffer, mimetype } = file;
  if (mimetype === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimetype === 'image/gif') return ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'));
  if (mimetype === 'image/webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function getItemBody(req) {
  if (!req.is('multipart/form-data')) {
    return req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
  }
  if (typeof req.body?.item !== 'string') {
    throw Object.assign(new Error('Multipart requests must include an item JSON field.'), { statusCode: 400 });
  }
  try {
    const body = JSON.parse(req.body.item);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid item object.');
    return body;
  } catch {
    throw Object.assign(new Error('The item field must contain a valid JSON object.'), { statusCode: 400 });
  }
}

function assertServerOwnedImageFields(body) {
  if (Object.hasOwn(body, 'imagePublicId') || Object.hasOwn(body, 'imageUrl')) {
    throw Object.assign(new Error('Image references are assigned by the server.'), { statusCode: 400 });
  }
}

function validateUploadedFile(file) {
  if (file && !hasValidImageSignature(file)) {
    throw Object.assign(new Error('The uploaded file content does not match an allowed image type.'), { statusCode: 400 });
  }
}

async function rollbackUploadedImage(asset, cause) {
  if (!asset) return cause;
  const cleanup = await cleanupOrphanedUpload(asset.imagePublicId);
  if (cleanup.deleted) return cause;
  return Object.assign(new Error(cleanup.queued
    ? 'The report could not be saved. Uploaded image cleanup is queued for retry.'
    : 'The report could not be saved and image cleanup could not be recorded. Contact an administrator.'), {
    statusCode: 503,
    cause
  });
}

async function attemptQueuedDeletion(publicId) {
  if (!publicId) return false;
  try {
    const reference = getCleanupReference(getDatabase(), publicId);
    return !await retryCloudinaryDeletion(reference);
  } catch {
    console.error('Cloudinary image cleanup remains queued after a retry error.');
    return true;
  }
}

function publicItem(item, id) {
  const { ownerId, verificationDetails, imagePublicId, ...safeItem } = item;
  return id === undefined ? safeItem : { id, ...safeItem };
}

router.get('/', async (req, res, next) => {
  try {
    const db = getDatabase();
    const snapshot = await db.collection('items').get();
    let items = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((item) => item.status !== 'removed');
    const { q = '', type, category, location, status, sort = 'newest', page = '1', limit = '9' } = req.query;
    const query = String(q).trim().toLowerCase();
    if (query) items = items.filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query));
    if (type) items = items.filter((item) => item.type === type);
    if (category) items = items.filter((item) => item.category === category);
    if (location) items = items.filter((item) => item.location.toLowerCase().includes(String(location).toLowerCase()));
    if (status) items = items.filter((item) => item.status === status);
    if (req.query.from) items = items.filter((item) => Date.parse(item.date) >= Date.parse(String(req.query.from)));
    if (req.query.to) items = items.filter((item) => Date.parse(item.date) <= Date.parse(`${req.query.to}T23:59:59.999Z`));
    const direction = sort === 'oldest' ? 1 : -1;
    items.sort((a, b) => direction * (Date.parse(a.createdAt || a.date) - Date.parse(b.createdAt || b.date)));

    const total = items.length;
    const pageSize = Math.min(30, Math.max(1, Number(limit) || 9));
    const pageNumber = Math.max(1, Number(page) || 1);
    items = items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
      .map((item) => publicItem(item));
    return res.json({ items, page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) });
  } catch (error) {
    return next(error);
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const snapshot = await getDatabase().collection('items').where('ownerId', '==', req.user.id).get();
    const items = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      .map((item) => publicItem(item, item.id))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const doc = await getDatabase().collection('items').doc(req.params.id).get();
    if (!doc.exists || doc.data().status === 'removed') return res.status(404).json({ error: 'Item not found.' });
    return res.json({ item: publicItem(doc.data(), doc.id) });
  } catch (error) {
    return next(error);
  }
});

router.post('/', requireAuth, upload.single('image'), async (req, res, next) => {
  let asset;
  try {
    const body = getItemBody(req);
    if (!body) return res.status(400).json({ error: 'Report data must be a JSON object.' });
    assertServerOwnedImageFields(body);
    const data = validateItem(body);
    validateUploadedFile(req.file);
    if (req.file) asset = await uploadImage(req.file);
    const now = new Date().toISOString();
    const db = getDatabase();
    const ref = db.collection('items').doc();
    const reference = `FIT-${ref.id.toUpperCase()}`;
    const record = {
      ...data,
      imageUrl: asset?.imageUrl || data.imageUrl,
      imagePublicId: asset?.imagePublicId || null,
      ownerId: req.user.id,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      reference
    };
    try {
      await ref.set(record);
    } catch (error) {
      return next(await rollbackUploadedImage(asset, error));
    }
    return res.status(201).json({ item: publicItem(record, ref.id) });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', requireAuth, requireOwnerOrAdmin, upload.single('image'), async (req, res, next) => {
  let asset;
  try {
    const body = getItemBody(req);
    if (!body) return res.status(400).json({ error: 'Report data must be a JSON object.' });
    assertServerOwnedImageFields(body);
    if (Object.hasOwn(body, 'verificationDetails') && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only administrators can change private verification details.' });
    }
    validateUploadedFile(req.file);
    if (req.file) asset = await uploadImage(req.file);
    const db = getDatabase();
    const ref = db.collection('items').doc(req.params.id);
    let replacedPublicId;
    let item;
    try {
      item = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) {
          throw Object.assign(new Error('Item not found.'), { statusCode: 404 });
        }
        const current = snapshot.data();
        if (req.user.role !== 'admin' && current.ownerId !== req.user.id) {
          throw Object.assign(new Error('You can only change your own reports.'), { statusCode: 403 });
        }
        if (current.status !== 'active') {
          throw Object.assign(new Error('Only active reports can be edited.'), { statusCode: 409 });
        }
        if (body.type !== undefined && body.type !== current.type) {
          throw Object.assign(new Error('A report type cannot be changed after it is created.'), { statusCode: 409 });
        }
        const data = validateItem({ ...current, ...body });
        const imagePublicId = asset?.imagePublicId || current.imagePublicId || null;
        const imageUrl = asset?.imageUrl || data.imageUrl;
        const updatedAt = new Date().toISOString();
        transaction.update(ref, { ...data, imageUrl, imagePublicId, updatedAt });
        if (asset && current.imagePublicId && current.imagePublicId !== imagePublicId) {
          replacedPublicId = current.imagePublicId;
          transaction.set(
            getCleanupReference(db, replacedPublicId),
            createCleanupRecord(replacedPublicId, 'item-image-replaced')
          );
        }
        return publicItem({
          ...data,
          imageUrl,
          status: current.status,
          updatedAt
        }, req.params.id);
      });
    } catch (error) {
      return next(await rollbackUploadedImage(asset, error));
    }
    const cleanupPending = await attemptQueuedDeletion(replacedPublicId);
    return res.json({ item, ...(cleanupPending ? { cleanupPending: true } : {}) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', requireAuth, requireOwnerOrAdmin, async (req, res, next) => {
  try {
    const db = getDatabase();
    const ref = db.collection('items').doc(req.params.id);
    let imagePublicId;
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) {
        throw Object.assign(new Error('Item not found.'), { statusCode: 404 });
      }
      const current = snapshot.data();
      if (req.user.role !== 'admin' && current.ownerId !== req.user.id) {
        throw Object.assign(new Error('You can only change your own reports.'), { statusCode: 403 });
      }
      if (current.status !== 'active') {
        throw Object.assign(new Error('Only active reports can be removed.'), { statusCode: 409 });
      }
      imagePublicId = current.imagePublicId || null;
      transaction.update(ref, { status: 'removed', updatedAt: new Date().toISOString() });
      if (imagePublicId) {
        transaction.set(
          getCleanupReference(db, imagePublicId),
          createCleanupRecord(imagePublicId, 'item-removed')
        );
      }
    });
    if (await attemptQueuedDeletion(imagePublicId)) {
      return res.status(202).json({
        message: 'Report removed; image cleanup is queued for retry.',
        cleanupPending: true
      });
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access is required.' });
    const status = req.body?.status;
    if (!['active', 'returned', 'removed'].includes(status)) {
      return res.status(400).json({ error: 'Choose active, returned, or removed.' });
    }
    const db = getDatabase();
    const ref = db.collection('items').doc(req.params.id);
    let imagePublicId;
    const item = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) {
        throw Object.assign(new Error('Item not found.'), { statusCode: 404 });
      }
      const current = snapshot.data();
      if (current.status === 'claim_approved' ||
          (current.status !== 'active' && status !== current.status)) {
        throw Object.assign(new Error(`An item with status ${current.status} cannot be changed directly to ${status}.`), { statusCode: 409 });
      }
      const updatedAt = new Date().toISOString();
      transaction.update(ref, { status, updatedAt });
      if (status === 'removed' && current.imagePublicId) {
        imagePublicId = current.imagePublicId;
        transaction.set(
          getCleanupReference(db, imagePublicId),
          createCleanupRecord(imagePublicId, 'item-removed')
        );
      }
      return publicItem({ ...current, status, updatedAt }, snapshot.id);
    });
    if (await attemptQueuedDeletion(imagePublicId)) {
      return res.status(202).json({ item, cleanupPending: true });
    }
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

export default router;
