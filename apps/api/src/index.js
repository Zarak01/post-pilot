import express from 'express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from './lib/prisma.js';
import authRoutes from './routes/auth.js';
import postRoutes from './routes/posts.js';
import socialAccountRoutes from './routes/social-accounts.js';
import historyRoutes from './routes/history.js';
import notificationRoutes from './routes/notifications.js';

const app = express();
const port = Number(process.env.PORT) || 4000;
const allowedOrigin = process.env.WEB_URL || 'http://localhost:5173';
const currentDirectory = dirname(fileURLToPath(import.meta.url));
const webDistDirectory = resolve(currentDirectory, '../../web/dist');

app.disable('x-powered-by');
app.use((request, response, next) => {
  const origin = request.headers.origin;
  let originHost = '';
  try {
    originHost = origin ? new URL(origin).host : '';
  } catch {
    originHost = '';
  }
  if (origin && origin !== allowedOrigin && originHost !== request.get('host')) {
    return response.status(403).json({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'Request origin is not allowed.' } });
  }
  if (origin) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Vary', 'Origin');
  }
  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return response.status(204).end();
  }
  next();
});
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/health', async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    response.status(200).json({
      status: 'ok',
      service: 'postpilot-api',
      checks: { database: 'ok' },
      timestamp: new Date().toISOString()
    });
  } catch {
    response.status(503).json({
      status: 'error',
      service: 'postpilot-api',
      checks: { database: 'unavailable' },
      timestamp: new Date().toISOString()
    });
  }
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/posts', postRoutes);
app.use('/api/v1/social-accounts', socialAccountRoutes);
app.use('/api/v1/history', historyRoutes);
app.use('/api/v1/notifications', notificationRoutes);

app.use(express.static(webDistDirectory));
app.use((request, response, next) => {
  if (request.method === 'GET' && !request.path.startsWith('/api/')) {
    return response.sendFile(resolve(webDistDirectory, 'index.html'));
  }
  next();
});

app.use((_request, response) => {
  response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
});

app.use((error, _request, response, _next) => {
  console.error('PostPilot API request failed:', error?.message || 'Unknown error');
  response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' } });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`PostPilot API listening on port ${port}`);
});
