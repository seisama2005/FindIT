import jwt from 'jsonwebtoken';
import { getDatabase } from '../config/firebase.js';

export async function requireAuth(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Your session is invalid or has expired.' });
  }

  try {
    const user = await getDatabase().collection('users').doc(decoded.id).get();
    const sessionVersion = user.exists && Number.isInteger(user.data().sessionVersion)
      ? user.data().sessionVersion
      : 0;
    if (!user.exists || user.data().active === false ||
        (decoded.sessionVersion ?? 0) !== sessionVersion) {
      return res.status(401).json({ error: 'Your account is unavailable.' });
    }
    req.user = { ...decoded, role: user.data().role || 'user' };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access is required.' });
  }
  return next();
}

export async function requireOwnerOrAdmin(req, res, next) {
  try {
    const db = getDatabase();
    const item = await db.collection('items').doc(req.params.id).get();
    if (!item.exists) {
      return res.status(404).json({ error: 'Item not found.' });
    }
    if (req.user.role !== 'admin' && item.data().ownerId !== req.user.id) {
      return res.status(403).json({ error: 'You can only change your own reports.' });
    }
    req.item = { id: item.id, ...item.data() };
    return next();
  } catch (error) {
    return next(error);
  }
}
