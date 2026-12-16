import 'dotenv/config';
import app from './app.js';
import { isFirebaseConfigured } from './config/firebase.js';

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.info(`FindIT is listening on http://localhost:${port}`);
  if (!isFirebaseConfigured()) {
    console.warn('Firestore is not configured. Add Firebase credentials to .env before using database features.');
  }
});
