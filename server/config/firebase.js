import { existsSync } from 'node:fs';
import path from 'node:path';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

let firestore;
let initializationError;

try {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  let credential;

  if (credentialsPath && (!path.isAbsolute(credentialsPath) || !existsSync(credentialsPath))) {
    throw new Error('GOOGLE_APPLICATION_CREDENTIALS must point to an existing absolute service-account file path.');
  }

  if (serviceAccountJson) {
    credential = cert(JSON.parse(serviceAccountJson));
  } else if (process.env.FIRESTORE_EMULATOR_HOST) {
    credential = undefined;
  } else if (projectId || credentialsPath) {
    credential = applicationDefault();
  }

  if (projectId || serviceAccountJson || credentialsPath) {
    const app = getApps()[0] ?? initializeApp({
      ...(projectId ? { projectId } : {}),
      ...(credential ? { credential } : {})
    });
    firestore = getFirestore(app);
  }
} catch (error) {
  initializationError = error;
}

export function getDatabase() {
  if (initializationError) {
    throw new Error(`Firebase configuration is invalid: ${initializationError.message}`);
  }
  if (!firestore) {
    throw new Error('Firestore is not configured. Set Firebase credentials in .env.');
  }
  return firestore;
}

export function isFirebaseConfigured() {
  return Boolean(firestore) && !initializationError;
}
