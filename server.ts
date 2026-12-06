import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkLoginRateLimit,
  clearFailedLogin,
  getPublicAccountOptions,
  issueSessionToken,
  recordFailedLogin,
  requireAuth,
  requireSubjectTeacher,
  revokeSessionToken,
  verifyCredentials,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { getGradebookForUser, saveGradebookChanges } from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers on all responses
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  // Public account list (names & sections only, never passwords or student data)
  app.get('/api/auth/accounts', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ accounts: getPublicAccountOptions() });
  });

  // Authenticate teacher / adviser
  app.post('/api/auth/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body as { accountId?: unknown; password?: unknown };
    const accountId = typeof body?.accountId === 'string' ? body.accountId.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!accountId || !password) {
      res.status(400).json({ error: 'Please select a teacher name and enter the password.' });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const rate = checkLoginRateLimit(clientIp, accountId);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many failed login attempts. Please wait ${rate.retryAfterSec} seconds before trying again.`,
      });
      return;
    }

    const user = verifyCredentials(accountId, password);
    if (!user) {
      recordFailedLogin(clientIp, accountId);
      res.status(401).json({ error: 'Incorrect password for the selected teacher account.' });
      return;
    }

    clearFailedLogin(clientIp, accountId);
    const { token, expiresAt } = issueSessionToken(user);
    res.json({ user, token, expiresAt });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.tokenJti) {
      revokeSessionToken(req.tokenJti);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ user: req.authUser });
  });

  // Protected gradebook fetch (section-isolated for advisers)
  app.get('/api/gradebook', requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const payload = getGradebookForUser(req.authUser);
    res.json(payload);
  });

  // Protected gradebook mutation (strictly Subject Teacher only)
  app.put('/api/gradebook/save', requireAuth, requireSubjectTeacher, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = saveGradebookChanges(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result.payload);
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Application build not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MAPEH 5 Portal server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
