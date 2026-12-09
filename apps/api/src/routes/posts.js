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
