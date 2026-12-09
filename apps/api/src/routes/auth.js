import { randomBytes } from 'node:crypto';
import express from 'express';
import argon2 from 'argon2';
import { rateLimit } from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { clearSessionCookie, hashSessionToken, requireAuth, sessionCookie } from '../middleware/auth.js';

const router = express.Router();
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const passwordOptions = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' } }
});

function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function startSession(userId, response) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await prisma.session.create({
    data: { userId, tokenHash: hashSessionToken(token), expiresAt }
  });
  response.setHeader('Set-Cookie', sessionCookie(token, SESSION_TTL_SECONDS));
}

router.post('/register', authLimiter, async (request, response, next) => {
  try {
    const firstName = typeof request.body?.firstName === 'string' ? request.body.firstName.trim() : '';
    const lastName = typeof request.body?.lastName === 'string' ? request.body.lastName.trim() : '';
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = request.body?.password;
    if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80 || !validEmail(email) || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Provide your first name, surname, a valid email, and a password between 12 and 128 characters.' } });
    }

    const passwordHash = await argon2.hash(password, passwordOptions);
    const user = await prisma.user.create({
      data: { firstName, lastName, email, passwordHash },
      select: { id: true, firstName: true, lastName: true, email: true, timezone: true }
    });
    await startSession(user.id, response);
    return response.status(201).json({ user });
  } catch (error) {
    if (error?.code === 'P2002') {
      return response.status(409).json({ error: { code: 'EMAIL_IN_USE', message: 'An account with this email already exists.' } });
    }
    return next(error);
  }
});

router.post('/login', authLimiter, async (request, response, next) => {
  try {
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = request.body?.password;
    if (!validEmail(email) || typeof password !== 'string' || password.length > 128) {
      return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Enter a valid email and password.' } });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user ? await argon2.verify(user.passwordHash, password).catch(() => false) : false;
    if (!valid) {
      return response.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } });
    }

    await startSession(user.id, response);
    return response.json({ user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, timezone: user.timezone } });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAuth, (request, response) => response.json({ user: request.user }));

router.patch('/profile', requireAuth, async (request, response, next) => {
  try {
    const firstName = typeof request.body?.firstName === 'string' ? request.body.firstName.trim() : '';
    const lastName = typeof request.body?.lastName === 'string' ? request.body.lastName.trim() : '';
    if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
      return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'First name and surname are required (maximum 80 characters each).' } });
    }
    const user = await prisma.user.update({
      where: { id: request.user.id },
      data: { firstName, lastName },
      select: { id: true, firstName: true, lastName: true, email: true, timezone: true }
    });
    return response.json({ user });
  } catch (error) { return next(error); }
});

router.post('/logout', async (request, response, next) => {
  try {
    const cookie = (request.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('pp_session='));
    if (cookie) {
      const token = decodeURIComponent(cookie.slice('pp_session='.length));
      if (token.length <= 256) {
        await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
      }
    }
    response.setHeader('Set-Cookie', clearSessionCookie());
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
});

export default router;
