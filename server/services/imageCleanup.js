import { createHash } from 'node:crypto';
import { getDatabase } from '../config/firebase.js';
import { deleteImage } from './cloudinaryStorage.js';

const retryIntervalMs = 60 * 1000;
const maximumRetryDelayMs = 6 * 60 * 60 * 1000;

export function getCleanupReference(db, publicId) {
  const documentId = createHash('sha256').update(publicId).digest('hex');
  return db.collection('cloudinaryImageCleanup').doc(documentId);
}

export function createCleanupRecord(publicId, reason, now = Date.now()) {
  return {
    publicId,
    reason,
    status: 'pending',
    attempts: 0,
    createdAt: now,
    nextAttemptAt: now,
    lastError: ''
  };
}

export async function queueCloudinaryDeletion(publicId, reason) {
  const db = getDatabase();
  const reference = getCleanupReference(db, publicId);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists || snapshot.data().status !== 'pending') {
      transaction.set(reference, createCleanupRecord(publicId, reason));
    }
  });
  return reference;
}

export async function retryCloudinaryDeletion(reference) {
  const snapshot = await reference.get();
  if (!snapshot.exists || snapshot.data().status === 'completed') return true;

  const record = snapshot.data();
  const now = Date.now();
  if (Number.isFinite(record.nextAttemptAt) && record.nextAttemptAt > now) return false;

  try {
    await deleteImage(record.publicId);
    await reference.update({
      status: 'completed',
      completedAt: Date.now(),
      nextAttemptAt: Number.MAX_SAFE_INTEGER,
      lastError: ''
    });
    return true;
  } catch (error) {
    const attempts = (Number.isInteger(record.attempts) ? record.attempts : 0) + 1;
    const delay = Math.min(retryIntervalMs * (2 ** Math.min(attempts - 1, 8)), maximumRetryDelayMs);
    try {
      await reference.update({
        status: 'pending',
        attempts,
        nextAttemptAt: Date.now() + delay,
        lastError: typeof error.code === 'string' ? error.code : 'CLOUDINARY_CLEANUP_FAILED'
      });
    } catch {
      console.error('Cloudinary cleanup retry could not update its Firestore record.');
    }
    return false;
  }
}

export async function processPendingCloudinaryDeletions(limit = 50) {
  const snapshot = await getDatabase().collection('cloudinaryImageCleanup')
    .where('nextAttemptAt', '<=', Date.now())
    .limit(limit)
    .get();
  let completed = 0;
  for (const document of snapshot.docs) {
    if (document.data().status === 'pending' && await retryCloudinaryDeletion(document.ref)) completed += 1;
  }
  return { checked: snapshot.docs.filter((document) => document.data().status === 'pending').length, completed };
}

export async function cleanupOrphanedUpload(publicId) {
  try {
    await deleteImage(publicId);
    return { deleted: true, queued: false };
  } catch {
    try {
      const reference = await queueCloudinaryDeletion(publicId, 'orphaned-upload');
      const deleted = await retryCloudinaryDeletion(reference);
      return { deleted, queued: true };
    } catch {
      console.error(`Could not track Cloudinary cleanup for uploaded image ${publicId}.`);
      return { deleted: false, queued: false };
    }
  }
}

export const cloudinaryCleanupRetryIntervalMs = retryIntervalMs;
