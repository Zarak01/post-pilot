import express from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
const PLATFORMS = new Set(['linkedin', 'instagram', 'facebook', 'x']);

function validatePost(body) {
  if (!body || typeof body.coreContent !== 'string' || !body.coreContent.trim() || body.coreContent.length > 30000) {
    return 'Content is required and must be no longer than 30,000 characters.';
  }
  if (body.title !== undefined && body.title !== null && (typeof body.title !== 'string' || body.title.length > 100)) {
    return 'Title must be 100 characters or fewer.';
  }
  if (body.variants !== undefined) {
    if (!Array.isArray(body.variants) || body.variants.length > 4) return 'Provide no more than four platform variants.';
    const seen = new Set();
    for (const variant of body.variants) {
      if (!variant || !PLATFORMS.has(variant.platform) || typeof variant.content !== 'string' || !variant.content.trim() || variant.content.length > 30000 || seen.has(variant.platform)) {
        return 'Each variant must have a unique supported platform and non-empty content.';
      }
      seen.add(variant.platform);
    }
  }
  return null;
}

function validTimezone(value) {
  if (typeof value !== 'string' || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

router.use(requireAuth);

router.get('/', async (request, response, next) => {
  try {
    const posts = await prisma.post.findMany({
      where: { userId: request.user.id },
      include: { variants: true },
      orderBy: { updatedAt: 'desc' },
      take: 100
    });
    return response.json({ posts });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (request, response, next) => {
  try {
    const validationError = validatePost(request.body);
    if (validationError) return response.status(400).json({ error: { code: 'INVALID_INPUT', message: validationError } });
    const { title, coreContent, variants = [] } = request.body;
    const post = await prisma.post.create({
      data: {
        userId: request.user.id,
        title: title?.trim() || null,
        coreContent: coreContent.trim(),
        variants: { create: variants.map(({ platform, content }) => ({ platform, content: content.trim() })) }
      },
      include: { variants: true }
    });
    return response.status(201).json({ post });
  } catch (error) {
    return next(error);
  }
});

// Save a future publishing time. This records the schedule only; the worker and
// official platform integrations must be configured before anything can publish.
router.patch('/:id/schedule', async (request, response, next) => {
  try {
    const { scheduledAt, timezone } = request.body || {};
    const scheduledDate = typeof scheduledAt === 'string' ? new Date(scheduledAt) : null;
    if (!scheduledDate || Number.isNaN(scheduledDate.getTime()) || scheduledDate <= new Date()) {
      return response.status(400).json({ error: { code: 'INVALID_SCHEDULE', message: 'Choose a valid date and time in the future.' } });
    }
    if (!validTimezone(timezone)) {
      return response.status(400).json({ error: { code: 'INVALID_TIMEZONE', message: 'Choose a valid time zone.' } });
    }

    const existing = await prisma.post.findFirst({
      where: { id: request.params.id, userId: request.user.id },
      include: { variants: true }
    });
    if (!existing) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Post not found.' } });
    if (!existing.variants.length) {
      return response.status(400).json({ error: { code: 'NO_TARGETS', message: 'Choose at least one platform before scheduling this post.' } });
    }
    if (!['DRAFT', 'SCHEDULED'].includes(existing.status)) {
      return response.status(409).json({ error: { code: 'INVALID_STATUS', message: 'Only drafts or scheduled posts can be changed.' } });
    }

    // Saving an unchanged schedule should not create duplicate activity or notifications.
    const scheduleUnchanged = existing.status === 'SCHEDULED'
      && existing.scheduledAt?.getTime() === scheduledDate.getTime()
      && existing.timezone === timezone;
    if (scheduleUnchanged) {
      return response.json({ post: existing, message: 'This schedule is already saved. Automatic publishing is not active yet.' });
    }

    const isReschedule = existing.status === 'SCHEDULED';
    const post = await prisma.$transaction(async (tx) => {
      const updated = await tx.post.update({
        where: { id: existing.id },
        data: { status: 'SCHEDULED', scheduledAt: scheduledDate, timezone },
        include: { variants: true }
      });
      await tx.activityLog.create({
        data: {
          userId: request.user.id,
          action: isReschedule ? 'POST_RESCHEDULED' : 'POST_SCHEDULED',
          entity: 'Post',
          entityId: existing.id,
          metadata: { scheduledAt: scheduledDate.toISOString(), timezone }
        }
      });
      await tx.notification.create({
        data: {
          userId: request.user.id,
          type: isReschedule ? 'POST_RESCHEDULED' : 'POST_SCHEDULED',
          title: isReschedule ? 'Post rescheduled' : 'Post scheduled',
          message: (updated.title || 'Your post') + (isReschedule ? ' was rescheduled for ' : ' is scheduled for ') + scheduledDate.toISOString() + ' (' + timezone + ').'
        }
      });
      return updated;
    });
    return response.json({ post, message: 'Schedule saved. Automatic publishing is not active yet.' });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/unschedule', async (request, response, next) => {
  try {
    const existing = await prisma.post.findFirst({
      where: { id: request.params.id, userId: request.user.id },
      select: { id: true, status: true }
    });
    if (!existing) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Post not found.' } });
    if (existing.status !== 'SCHEDULED') {
      return response.status(409).json({ error: { code: 'NOT_SCHEDULED', message: 'This post is not currently scheduled.' } });
    }
    const post = await prisma.$transaction(async (tx) => {
      const updated = await tx.post.update({
        where: { id: existing.id },
        data: { status: 'DRAFT', scheduledAt: null },
        include: { variants: true }
      });
      await tx.activityLog.create({
        data: { userId: request.user.id, action: 'POST_UNSCHEDULED', entity: 'Post', entityId: existing.id }
      });
      await tx.notification.create({
        data: { userId: request.user.id, type: 'POST_UNSCHEDULED', title: 'Schedule cancelled', message: (updated.title || 'Your post') + ' was returned to drafts.' }
      });
      return updated;
    });
    return response.json({ post, message: 'Post returned to drafts.' });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (request, response, next) => {
  try {
    const post = await prisma.post.findFirst({
      where: { id: request.params.id, userId: request.user.id },
      include: { variants: true }
    });
    if (!post) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Post not found.' } });
    return response.json({ post });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', async (request, response, next) => {
  try {
    const validationError = validatePost(request.body);
    if (validationError) return response.status(400).json({ error: { code: 'INVALID_INPUT', message: validationError } });
    const existing = await prisma.post.findFirst({ where: { id: request.params.id, userId: request.user.id }, select: { id: true } });
    if (!existing) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Post not found.' } });

    const { title, coreContent, variants = [] } = request.body;
    const post = await prisma.$transaction(async (tx) => {
      await tx.postVariant.deleteMany({ where: { postId: existing.id } });
      return tx.post.update({
        where: { id: existing.id },
        data: {
          title: title?.trim() || null,
          coreContent: coreContent.trim(),
          variants: { create: variants.map(({ platform, content }) => ({ platform, content: content.trim() })) }
        },
        include: { variants: true }
      });
    });
    return response.json({ post });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (request, response, next) => {
  try {
    const result = await prisma.post.deleteMany({ where: { id: request.params.id, userId: request.user.id } });
    if (!result.count) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Post not found.' } });
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
});

export default router;
