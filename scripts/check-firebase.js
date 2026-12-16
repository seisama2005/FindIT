import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { getDatabase } from '../server/config/firebase.js';

async function checkFirestore() {
  const db = getDatabase();
  const reference = db.collection('_findit_connectivity_checks').doc(randomUUID());
  const marker = randomUUID();
  let operationError;
  let cleanupError;
  try {
    await reference.create({ marker, createdAt: new Date().toISOString() });
    const snapshot = await reference.get();
    if (!snapshot.exists || snapshot.data().marker !== marker) {
      throw new Error('Firestore did not return the temporary test record.');
    }
  } catch (error) {
    operationError = error;
  } finally {
    try {
      await reference.delete();
    } catch (error) {
      cleanupError = error;
    }
  }
  if (operationError) throw operationError;
  if (cleanupError) {
    throw Object.assign(new Error('The connectivity test record could not be cleaned up.'), { cause: cleanupError });
  }
}

try {
  await checkFirestore();
  console.info('Firestore connectivity confirmed: temporary write/read succeeded and the test record was deleted.');
} catch (error) {
  const message = /not configured|credentials|GOOGLE_APPLICATION_CREDENTIALS/i.test(error.message)
    ? 'Firestore connectivity failed because credentials are missing or invalid. Configure FIREBASE_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS in .env.'
    : `Firestore connectivity failed (${error.code || error.name || 'unknown error'}). Check the Firebase project and credentials.`;
  console.error(message);
  process.exitCode = 1;
}
