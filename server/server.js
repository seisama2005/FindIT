import 'dotenv/config';
import app from './app.js';
import { isFirebaseConfigured } from './config/firebase.js';
import {
  cloudinaryCleanupRetryIntervalMs,
  processPendingCloudinaryDeletions
} from './services/imageCleanup.js';

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.info(`FindIT is listening on http://localhost:${port}`);
  if (!isFirebaseConfigured()) {
    console.warn('Firestore is not configured. Add Firebase credentials to .env before using database features.');
    return;
  }

  const retryImageCleanup = () => {
    processPendingCloudinaryDeletions().catch(() => {
      console.error('Cloudinary image cleanup retry pass failed.');
    });
  };
  retryImageCleanup();
  const cleanupInterval = setInterval(retryImageCleanup, cloudinaryCleanupRetryIntervalMs);
  cleanupInterval.unref();
});
