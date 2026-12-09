import express from 'express';
import { prisma } from './lib/prisma.js';

const app = express();
const port = Number(process.env.PORT) || 4000;

app.disable('x-powered-by');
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

app.use((_request, response) => {
  response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`PostPilot API listening on port ${port}`);
});
