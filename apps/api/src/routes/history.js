import express from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

// Returns only publishing targets belonging to the signed-in user's posts.
router.get('/', async (request, response, next) => {
  try {
    const targets = await prisma.postTarget.findMany({
      where: { post: { userId: request.user.id } },
      include: {
        post: { select: { id: true, title: true, coreContent: true, scheduledAt: true } },
        socialAccount: { select: { platform: true, displayName: true } },
        attempts: { orderBy: { startedAt: 'desc' }, take: 10 }
      },
      orderBy: { updatedAt: 'desc' },
      take: 100
    });
    return response.json({ history: targets });
  } catch (error) { return next(error); }
});

export default router;
