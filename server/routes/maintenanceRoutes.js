import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { processPendingCloudinaryDeletions } from '../services/imageCleanup.js';

const router = Router();

router.get('/cloudinary-cleanup', async (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ error: 'Scheduled cleanup is not configured.' });

  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(req.get('authorization') || '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  try {
    return res.json(await processPendingCloudinaryDeletions());
  } catch (error) {
    return next(error);
  }
});

export default router;
