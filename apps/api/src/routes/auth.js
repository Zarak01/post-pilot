import { createHash, randomBytes } from 'node:crypto';
import express from 'express';
import argon2 from 'argon2';
import { rateLimit } from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { clearSessionCookie, hashSessionToken, requireAuth, sessionCookie } from '../middleware/auth.js';

const router = express.Router();
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const passwordOptions = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 3, standardHeaders: 'draft-8', legacyHeaders: false });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 3, standardHeaders: 'draft-8', legacyHeaders: false });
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

router.post('/forgot-password', resetLimiter, async (request, response, next) => {
  try {
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    if (!validEmail(email)) return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Enter a valid email address.' } });
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.WEB_URL) {
      return response.status(503).json({ error: { code: 'EMAIL_NOT_CONFIGURED', message: 'Password recovery email is not configured yet. Please try again later.' } });
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const rawToken = randomBytes(32).toString('base64url');
      const tokenHash = createHash('sha256').update(rawToken).digest('hex');
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) } });
      const resetUrl = new URL('/', process.env.WEB_URL);
      resetUrl.searchParams.set('resetToken', rawToken);
      const mail = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [user.email], subject: 'Reset your PostPilot password', html: '<p>We received a request to reset your PostPilot password.</p><p><a href="' + resetUrl.toString() + '">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>' })
      });
      if (!mail.ok) {
        await prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
        throw new Error('Password recovery email could not be sent.');
      }
    }
    return response.json({ message: 'If an account exists for that email, a password reset link will be sent.' });
  } catch (error) { return next(error); }
});

router.post('/reset-password', resetLimiter, async (request, response, next) => {
  try {
    const token = typeof request.body?.token === 'string' ? request.body.token : '';
    const password = request.body?.password;
    if (token.length < 32 || token.length > 128 || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Use a valid reset link and a password between 12 and 128 characters.' } });
    }
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.expiresAt <= new Date()) {
      if (record) await prisma.passwordResetToken.delete({ where: { id: record.id } });
      return response.status(400).json({ error: { code: 'INVALID_RESET_TOKEN', message: 'This password reset link is invalid or has expired. Request a new one.' } });
    }
    const passwordHash = await argon2.hash(password, passwordOptions);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
      prisma.session.deleteMany({ where: { userId: record.userId } })
    ]);
    return response.json({ message: 'Password updated. Please sign in with your new password.' });
  } catch (error) { return next(error); }
});


router.post('/forgot-password', resetLimiter, async (request, response, next) => {
  try {
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    if (!validEmail(email)) return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Enter a valid email address.' } });
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.WEB_URL) {
      return response.status(503).json({ error: { code: 'EMAIL_NOT_CONFIGURED', message: 'Password recovery email is not configured yet. Please try again later.' } });
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const rawToken = randomBytes(32).toString('base64url');
      const tokenHash = createHash('sha256').update(rawToken).digest('hex');
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) }
      });
      const resetUrl = new URL('/', process.env.WEB_URL);
      resetUrl.searchParams.set('resetToken', rawToken);
      const mail = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [user.email],
          subject: 'Reset your PostPilot password',
          html: '<p>We received a request to reset your PostPilot password.</p><p><a href="' + resetUrl.toString() + '">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>'
        })
      });
      if (!mail.ok) {
        await prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
        throw new Error('Password recovery email could not be sent.');
      }
    }
    return response.json({ message: 'If an account exists for that email, a password reset link will be sent.' });
  } catch (error) { return next(error); }
});

router.post('/reset-password', resetLimiter, async (request, response, next) => {
  try {
    const token = typeof request.body?.token === 'string' ? request.body.token : '';
    const password = request.body?.password;
    if (token.length < 32 || token.length > 128 || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Use a valid reset link and a password between 12 and 128 characters.' } });
    }
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.expiresAt <= new Date()) {
      if (record) await prisma.passwordResetToken.delete({ where: { id: record.id } });
      return response.status(400).json({ error: { code: 'INVALID_RESET_TOKEN', message: 'This password reset link is invalid or has expired. Request a new one.' } });
    }
    const passwordHash = await argon2.hash(password, passwordOptions);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
      prisma.session.deleteMany({ where: { userId: record.userId } })
    ]);
    return response.json({ message: 'Password updated. Please sign in with your new password.' });
  } catch (error) { return next(error); }
});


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
