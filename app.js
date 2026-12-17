import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './server/routes/authRoutes.js';
import itemRoutes from './server/routes/itemRoutes.js';
import claimRoutes from './server/routes/claimRoutes.js';
import adminRoutes from './server/routes/adminRoutes.js';
import maintenanceRoutes from './server/routes/maintenanceRoutes.js';
import { isFirebaseConfigured } from './server/config/firebase.js';
import { requestLogger } from './server/middleware/logger.js';
import { errorHandler, notFound } from './server/middleware/errorHandler.js';

const app = express();
const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const staticRoot = process.env.VERCEL ? path.join(projectRoot, 'public') : projectRoot;

app.use(requestLogger);
app.use(express.json({ limit: '2mb' }));
app.get('/', express.static(staticRoot, { index: 'index.html' }));
app.use('/src', express.static(path.join(staticRoot, 'src')));
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', database: isFirebaseConfigured() ? 'configured' : 'not-configured' });
});
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api', notFound);
app.use(errorHandler);

export default app;
