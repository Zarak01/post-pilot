import express from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (request, response, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: request.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    const unreadCount = await prisma.notification.count({
      where: { userId: request.user.id, readAt: null }
    });
    return response.json({ notifications, unreadCount });
  } catch (error) { return next(error); }
});

router.patch('/read-all', async (request, response, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: request.user.id, readAt: null },
      data: { readAt: new Date() }
    });
    return response.json({ message: 'All notifications marked as read.' });
  } catch (error) { return next(error); }
});

router.patch('/:id/read', async (request, response, next) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { id: request.params.id, userId: request.user.id, readAt: null },
      data: { readAt: new Date() }
    });
    if (!result.count) {
      const exists = await prisma.notification.findFirst({
        where: { id: request.params.id, userId: request.user.id },
        select: { id: true }
      });
      if (!exists) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found.' } });
    }
    return response.json({ message: 'Notification marked as read.' });
  } catch (error) { return next(error); }
});

export default router;
