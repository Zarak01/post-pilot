import express from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
const SUPPORTED_PLATFORMS = ['linkedin', 'instagram', 'facebook', 'x'];

function publicAccount(account) {
  return {
    id: account.id,
    platform: account.platform,
    displayName: account.displayName,
    status: account.status,
    scopes: account.scopes,
    connectedAt: account.connectedAt,
    tokenExpiresAt: account.tokenExpiresAt,
    disconnectedAt: account.disconnectedAt
  };
}

router.use(requireAuth);

router.get('/', async (request, response, next) => {
  try {
    const accounts = await prisma.socialAccount.findMany({
      where: { userId: request.user.id },
      orderBy: [{ platform: 'asc' }, { connectedAt: 'desc' }],
      select: {
        id: true, platform: true, displayName: true, status: true, scopes: true,
        connectedAt: true, tokenExpiresAt: true, disconnectedAt: true
      }
    });
    return response.json({ accounts: accounts.map(publicAccount), supportedPlatforms: SUPPORTED_PLATFORMS });
  } catch (error) { return next(error); }
});

router.delete('/:id', async (request, response, next) => {
  try {
    const id = typeof request.params.id === 'string' ? request.params.id : '';
    if (!id || id.length > 128) {
      return response.status(400).json({ error: { code: 'INVALID_ACCOUNT_ID', message: 'A valid social account ID is required.' } });
    }
    const account = await prisma.socialAccount.findFirst({
      where: { id, userId: request.user.id },
      select: { id: true, platform: true, status: true }
    });
    if (!account) {
      return response.status(404).json({ error: { code: 'ACCOUNT_NOT_FOUND', message: 'That social account was not found.' } });
    }
    if (account.status !== 'DISCONNECTED') {
      await prisma.socialAccount.update({
        where: { id: account.id },
        data: { status: 'DISCONNECTED', disconnectedAt: new Date(), accessTokenEnc: null, refreshTokenEnc: null }
      });
      await prisma.activityLog.create({
        data: { userId: request.user.id, action: 'SOCIAL_ACCOUNT_DISCONNECTED', entity: 'SocialAccount', entityId: account.id, metadata: { platform: account.platform } }
      });
    }
    return response.status(204).end();
  } catch (error) { return next(error); }
});

export default router;
