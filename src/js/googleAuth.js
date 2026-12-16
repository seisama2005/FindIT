import { getApps, initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  GoogleAuthProvider,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

const appName = 'findit-google-auth';

export async function getGoogleIdToken(config) {
  const app = getApps().find((entry) => entry.name === appName) ?? initializeApp(config, appName);
  const auth = getAuth(app);
  await setPersistence(auth, inMemoryPersistence);

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const idToken = await result.user.getIdToken();
  await signOut(auth);
  return idToken;
}
