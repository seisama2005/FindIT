import { Router } from 'express';
import multer from 'multer';
import { getDatabase } from '../config/firebase.js';
import { requireAuth, requireOwnerOrAdmin } from '../middleware/auth.js';
import { validateItem } from '../services/validation.js';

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

function publicItem(item, id) {
  const { ownerId, verificationDetails, ...safeItem } = item;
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

router.post('/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' });
  if (!hasValidImageSignature(req.file)) {
    return res.status(400).json({ error: 'The uploaded file content does not match an allowed image type.' });
  }
  return res.status(503).json({
    error: 'Remote image storage is disabled on the Firebase Spark plan. The browser preview is local and is not saved.'
  });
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

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = validateItem(req.body);
    const now = new Date().toISOString();
    const ref = getDatabase().collection('items').doc();
    const reference = `FIT-${ref.id.toUpperCase()}`;
    await ref.set({
      ...data,
      ownerId: req.user.id,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      reference
    });
    return res.status(201).json({ item: publicItem({ ...data, status: 'active', createdAt: now, reference }, ref.id) });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', requireAuth, requireOwnerOrAdmin, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
    if (!body) return res.status(400).json({ error: 'Report data must be a JSON object.' });
    if (Object.hasOwn(body, 'verificationDetails') && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only administrators can change private verification details.' });
    }
    const db = getDatabase();
    const ref = db.collection('items').doc(req.params.id);
    const item = await db.runTransaction(async (transaction) => {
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
      const updatedAt = new Date().toISOString();
      transaction.update(ref, { ...data, updatedAt });
      return publicItem({ ...data, status: current.status, updatedAt }, req.params.id);
    });
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', requireAuth, requireOwnerOrAdmin, async (req, res, next) => {
  try {
    const db = getDatabase();
    const ref = db.collection('items').doc(req.params.id);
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
      transaction.update(ref, { status: 'removed', updatedAt: new Date().toISOString() });
    });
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
      return publicItem({ ...current, status, updatedAt }, snapshot.id);
    });
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

export default router;
