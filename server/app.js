import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/authRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import claimRoutes from './routes/claimRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { isFirebaseConfigured } from './config/firebase.js';
import { requestLogger } from './middleware/logger.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const app = express();
const currentDir = path.dirname(fileURLToPath(import.meta.url));

app.use(requestLogger);
app.use(express.json({ limit: '2mb' }));
app.get('/', (req, res) => res.sendFile(path.resolve(currentDir, '..', 'index.html')));
app.use('/src', express.static(path.resolve(currentDir, '..', 'src')));
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', database: isFirebaseConfigured() ? 'configured' : 'not-configured' });
});
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', notFound);
app.use(errorHandler);

export default app;
