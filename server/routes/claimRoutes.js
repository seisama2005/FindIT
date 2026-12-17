import { Router } from 'express';
import { createHash } from 'node:crypto';
import { getDatabase } from '../config/firebase.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validateClaim } from '../services/validation.js';

const router = Router();

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
    if (!itemId.trim()) return res.status(400).json({ error: 'itemId is required.' });
    const db = getDatabase();
    const itemRef = db.collection('items').doc(itemId);
    const claimData = validateClaim(body);
    const claimantDoc = await db.collection('users').doc(req.user.id).get();
    const claimantName = typeof claimantDoc.data()?.name === 'string' && claimantDoc.data().name.trim()
      ? claimantDoc.data().name.trim()
      : 'Campus user';
    const claimId = createHash('sha256').update(`${itemId}:${req.user.id}`).digest('hex');
    const claimRef = db.collection('claims').doc(claimId);
    const created = await db.runTransaction(async (transaction) => {
      const item = await transaction.get(itemRef);
      if (!item.exists || item.data().type !== 'found') {
        throw Object.assign(new Error('This found item is not available for claims.'), { statusCode: 404 });
      }
      if (item.data().status !== 'active') {
        throw Object.assign(new Error('This found item is no longer available for claims.'), { statusCode: 409 });
      }
      if (item.data().ownerId === req.user.id) {
        throw Object.assign(new Error('You cannot submit a claim for your own report.'), { statusCode: 403 });
      }
      const existingClaim = await transaction.get(claimRef);
      if (existingClaim.exists && existingClaim.data().status !== 'rejected') {
        throw Object.assign(new Error('You already have a claim for this item.'), { statusCode: 409 });
      }
      const createdAt = new Date().toISOString();
      const claim = {
        ...claimData,
        itemId,
        itemName: item.data().name,
        itemReference: item.data().reference || `FIT-${itemId.slice(0, 8).toUpperCase()}`,
        itemImageUrl: typeof item.data().imageUrl === 'string' ? item.data().imageUrl : '',
        ownerId: item.data().ownerId,
        userId: req.user.id,
        claimantName,
        status: 'pending',
        createdAt,
        updatedAt: createdAt,
        statusHistory: [
          { status: 'submitted', at: createdAt },
          { status: 'pending', at: createdAt }
        ]
      };
      transaction.set(claimRef, claim);
      const notificationRef = db.collection('notifications').doc();
      transaction.set(notificationRef, {
        userId: item.data().ownerId,
        type: 'claim_received',
        claimId,
        itemId,
        itemName: item.data().name,
        itemReference: claim.itemReference,
        message: `${claimantName} submitted a claim for ${item.data().name}.`,
        read: false,
        createdAt,
        updatedAt: createdAt
      });
      return { id: claimId, itemName: item.data().name, itemReference: claim.itemReference, createdAt };
    });
    return res.status(201).json({ claim: { ...created, itemId, status: 'pending' } });
  } catch (error) {
    return next(error);
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const snapshot = await getDatabase().collection('claims').where('userId', '==', req.user.id).get();
    const claims = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return res.json({ claims });
  } catch (error) {
    return next(error);
  }
});

router.get('/received', requireAuth, async (req, res, next) => {
  try {
    const db = getDatabase();
    const [claimSnapshot, itemSnapshot] = await Promise.all([
      db.collection('claims').get(),
      db.collection('items').where('ownerId', '==', req.user.id).get()
    ]);
    const ownedItemIds = new Set(itemSnapshot.docs
      .filter((doc) => doc.data().type === 'found')
      .map((doc) => doc.id));
    const claims = await Promise.all(claimSnapshot.docs
      .filter((doc) => ownedItemIds.has(doc.data().itemId))
      .map(async (doc) => {
        const claim = doc.data();
        const [itemDoc, claimantDoc] = await Promise.all([
          db.collection('items').doc(claim.itemId).get(),
          db.collection('users').doc(claim.userId).get()
        ]);
        const item = itemDoc.data() || {};
        const claimantName = typeof claimantDoc.data()?.name === 'string' && claimantDoc.data().name.trim()
          ? claimantDoc.data().name.trim()
          : claim.claimantName || 'Campus user';
        return {
          id: doc.id,
          itemId: claim.itemId,
          itemName: item.name || claim.itemName || 'Found item',
          itemReference: item.reference || claim.itemReference || `FIT-${claim.itemId.slice(0, 8).toUpperCase()}`,
          itemImageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : claim.itemImageUrl || '',
          claimantName,
          explanation: claim.explanation,
          details: claim.details || '',
          imageUrl: claim.imageUrl || '',
          status: claim.status,
          createdAt: claim.createdAt,
          updatedAt: claim.updatedAt,
          statusHistory: claim.statusHistory || []
        };
      }));
    claims.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    return res.json({ claims });
  } catch (error) {
    return next(error);
  }
});

router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const snapshot = await getDatabase().collection('notifications')
      .where('userId', '==', req.user.id).get();
    const notifications = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    return res.json({ notifications });
  } catch (error) {
    return next(error);
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    const db = getDatabase();
    const ref = db.collection('notifications').doc(req.params.id);
    const snapshot = await ref.get();
    if (!snapshot.exists) return res.status(404).json({ error: 'Notification not found.' });
    if (snapshot.data().userId !== req.user.id) {
      return res.status(403).json({ error: 'You cannot update another user\'s notification.' });
    }
    await ref.update({ read: true, updatedAt: new Date().toISOString() });
    return res.json({ notification: { id: snapshot.id, ...snapshot.data(), read: true } });
  } catch (error) {
    return next(error);
  }
});

router.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const snapshot = await getDatabase().collection('claims').get();
    return res.json({ claims: snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const status = req.body?.status;
    if (!['approved', 'rejected', 'returned'].includes(status)) {
      return res.status(400).json({ error: 'Choose approved, rejected, or returned.' });
    }
    const db = getDatabase();
    const claimRef = db.collection('claims').doc(req.params.id);
    const updatedClaim = await db.runTransaction(async (transaction) => {
      const claimSnapshot = await transaction.get(claimRef);
      if (!claimSnapshot.exists) {
        throw Object.assign(new Error('Claim not found.'), { statusCode: 404 });
      }

      const claim = claimSnapshot.data();
      const itemRef = db.collection('items').doc(claim.itemId);
      const itemSnapshot = await transaction.get(itemRef);
      if (!itemSnapshot.exists) {
        throw Object.assign(new Error('The item linked to this claim no longer exists.'), { statusCode: 404 });
      }

      const item = itemSnapshot.data();
      let validTransition;
      if (status === 'approved' || status === 'rejected') {
        if (item.ownerId !== req.user.id) {
          throw Object.assign(new Error('Only the person who posted this found item can manage this claim.'), { statusCode: 403 });
        }
        validTransition = status === 'approved'
          ? claim.status === 'pending' && item.status === 'active'
          : claim.status === 'pending';
      } else {
        if (req.user.role !== 'admin') {
          throw Object.assign(new Error('Administrator access is required.'), { statusCode: 403 });
        }
        validTransition = claim.status === 'approved' && item.status === 'claim_approved';
      }
      if (!validTransition) {
        throw Object.assign(new Error(`A ${claim.status} claim cannot be changed to ${status} while the item is ${item.status}.`), { statusCode: 409 });
      }

      const updatedAt = new Date().toISOString();
      const history = Array.isArray(claim.statusHistory) && claim.statusHistory.length
        ? claim.statusHistory
        : [
            { status: 'submitted', at: claim.createdAt },
            { status: 'pending', at: claim.createdAt }
          ];
      const update = {
        status,
        updatedAt,
        statusHistory: [...history, { status, at: updatedAt, changedBy: req.user.id }]
      };
      transaction.update(claimRef, update);
      if (status === 'approved') {
        transaction.update(itemRef, { status: 'claim_approved', updatedAt });
      } else if (status === 'returned') {
        transaction.update(itemRef, { status: 'returned', updatedAt });
      }
      if (status === 'approved' || status === 'rejected') {
        const notificationRef = db.collection('notifications').doc();
        transaction.set(notificationRef, {
          userId: claim.userId,
          type: status === 'approved' ? 'claim_approved' : 'claim_rejected',
          claimId: claimSnapshot.id,
          itemId: claim.itemId,
          itemName: claim.itemName || item.name,
          itemReference: claim.itemReference || item.reference || `FIT-${claim.itemId.slice(0, 8).toUpperCase()}`,
          message: status === 'approved'
            ? `Your claim for ${claim.itemName || item.name} was approved.`
            : `Your claim for ${claim.itemName || item.name} was rejected.`,
          read: false,
          createdAt: updatedAt,
          updatedAt
        });
      }
      return { id: claimSnapshot.id, ...claim, ...update };
    });
    return res.json({ claim: updatedClaim });
  } catch (error) {
    return next(error);
  }
});

export default router;
