import { Router } from 'express';
import { getDatabase } from '../config/firebase.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireAdmin);

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function filterByDate(records, from, to) {
  const start = from ? Date.parse(`${from}T00:00:00.000Z`) : -Infinity;
  const end = to ? Date.parse(`${to}T23:59:59.999Z`) : Infinity;
  return records.filter((record) => {
    const timestamp = Date.parse(record.createdAt || '');
    return Number.isFinite(timestamp) && timestamp >= start && timestamp <= end;
  });
}

function monthlyCounts(items, dateField = 'createdAt') {
  const currentMonth = new Date();
  currentMonth.setUTCDate(1);
  currentMonth.setUTCHours(0, 0, 0, 0);
  const firstMonth = new Date(currentMonth);
  firstMonth.setUTCMonth(firstMonth.getUTCMonth() - 11);
  const counts = new Map();
  for (let index = 0; index < 12; index += 1) {
    const month = new Date(firstMonth);
    month.setUTCMonth(firstMonth.getUTCMonth() + index);
    const key = month.toISOString().slice(0, 7);
    counts.set(key, 0);
  }
  for (const item of items) {
    const key = String(item[dateField] || '').slice(0, 7);
    if (counts.has(key)) counts.set(key, counts.get(key) + 1);
  }
  return [...counts].map(([key, count]) => ({
    month: new Intl.DateTimeFormat('en-PH', { month: 'short', year: '2-digit', timeZone: 'UTC' })
      .format(new Date(`${key}-01T00:00:00.000Z`)),
    count
  }));
}

router.get('/overview', async (req, res, next) => {
  try {
    const { from = '', to = '', itemStatus = '', claimStatus = '' } = req.query;
    if ((from && !validDate(from)) || (to && !validDate(to))) {
      return res.status(400).json({ error: 'Date filters must use a valid YYYY-MM-DD date.' });
    }
    if (from && to && from > to) {
      return res.status(400).json({ error: 'The start date must be on or before the end date.' });
    }
    if (itemStatus && !['active', 'claim_approved', 'returned', 'removed'].includes(itemStatus)) {
      return res.status(400).json({ error: 'Choose a valid item status filter.' });
    }
    if (claimStatus && !['pending', 'approved', 'rejected', 'returned'].includes(claimStatus)) {
      return res.status(400).json({ error: 'Choose a valid claim status filter.' });
    }
    const db = getDatabase();
    const [items, claims, users] = await Promise.all([
      db.collection('items').get(), db.collection('claims').get(), db.collection('users').get()
    ]);
    const allItemRecords = items.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    let itemRecords = allItemRecords.slice();
    let claimRecords = claims.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    if (from || to) {
      itemRecords = filterByDate(itemRecords, from, to);
      claimRecords = filterByDate(claimRecords, from, to);
    }
    if (itemStatus) itemRecords = itemRecords.filter((item) => item.status === itemStatus);
    if (claimStatus) claimRecords = claimRecords.filter((claim) => claim.status === claimStatus);
    const claimStatuses = ['pending', 'approved', 'rejected', 'returned'].map((status) => ({
      status,
      count: claimRecords.filter((claim) => claim.status === status).length
    }));
    let returnedItems = allItemRecords.filter((item) => item.status === 'returned');
    if (itemStatus && itemStatus !== 'returned') returnedItems = [];
    if (from || to) {
      returnedItems = returnedItems.filter((item) => {
        const timestamp = Date.parse(item.updatedAt || '');
        const start = from ? Date.parse(`${from}T00:00:00.000Z`) : -Infinity;
        const end = to ? Date.parse(`${to}T23:59:59.999Z`) : Infinity;
        return Number.isFinite(timestamp) && timestamp >= start && timestamp <= end;
      });
    }
    return res.json({
      stats: {
        lost: itemRecords.filter((item) => item.type === 'lost').length,
        found: itemRecords.filter((item) => item.type === 'found').length,
        pendingClaims: claimRecords.filter((claim) => claim.status === 'pending').length,
        approvedClaims: claimRecords.filter((claim) => claim.status === 'approved').length,
        returned: returnedItems.length,
        users: users.size,
        claimStatuses,
        monthlyReports: monthlyCounts(itemRecords),
        monthlyReturned: monthlyCounts(returnedItems, 'updatedAt')
      },
      items: itemRecords.map(({ imagePublicId, ...item }) => item),
      claims: claimRecords,
      users: users.docs.map((doc) => {
        const { passwordHash, ...safeUser } = doc.data();
        return { id: doc.id, ...safeUser };
      })
    });
  } catch (error) {
    return next(error);
  }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
    }
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'active must be true or false.' });
    const ref = getDatabase().collection('users').doc(req.params.id);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found.' });
    await ref.update({ active: req.body.active, updatedAt: new Date().toISOString() });
    return res.json({ id: doc.id, active: req.body.active });
  } catch (error) {
    return next(error);
  }
});

export default router;
