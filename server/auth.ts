import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { AccountOption, AuthUser, SectionId, UserRole } from '../src/types/gradebook.ts';

interface InternalAccount extends AccountOption {
  salt: string;
  passwordHash: Buffer;
}

interface SessionPayload {
  jti: string;
  sub: string;
  displayName: string;
  roleLabel: string;
  role: UserRole;
  section: SectionId | 'ALL';
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  tokenJti?: string;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 8;

const SESSION_SECRET: Buffer = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

const revokedTokenIds = new Set<string>();
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function hashPassword(plain: string, salt: string): Buffer {
  return crypto.scryptSync(plain, salt, 64);
}

function createAccount(
  id: string,
  displayName: string,
  roleLabel: string,
  role: UserRole,
  section: SectionId | 'ALL',
  rawPassword: string,
): InternalAccount {
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(rawPassword, salt);
  return {
    id,
    displayName,
    roleLabel,
    role,
    section,
    salt,
    passwordHash,
  };
}

// Passwords come from environment overrides if provided, otherwise the school-configured passwords.
// Plaintext values are immediately hashed with random per-boot salts and never stored or exposed.
const ACCOUNTS: InternalAccount[] = [
  createAccount(
    'subject-teacher',
    'Mr. Vega',
    'MAPEH 5 Subject Teacher (Full Access)',
    'subject_teacher',
    'ALL',
    process.env.SUBJECT_TEACHER_PASSWORD || 'Gradefive127957',
  ),
  createAccount(
    'mrs-bagongon',
    'Mrs. Bagongon',
    'Adviser · 5-Einstein',
    'adviser',
    'EINSTEIN',
    process.env.ADVISER_PASSWORD_EINSTEIN || 'EINSTEIN',
  ),
  createAccount(
    'mrs-cane',
    'Mrs. Cane',
    'Adviser · 5-Archimedes',
    'adviser',
    'ARCHIMEDES',
    process.env.ADVISER_PASSWORD_ARCHIMEDES || 'ARCHIMEDES',
  ),
  createAccount(
    'mrs-balcos',
    'Mrs. Balcos',
    'Adviser · 5-Mendel',
    'adviser',
    'MENDEL',
    process.env.ADVISER_PASSWORD_MENDEL || 'MENDEL',
  ),
  createAccount(
    'ms-labado',
    'Ms. Labado',
    'Adviser · 5-Aristotle',
    'adviser',
    'ARISTOTLE',
    process.env.ADVISER_PASSWORD_ARISTOTLE || 'ARISTOTLE',
  ),
  createAccount(
    'ms-trinidad',
    'Ms. Trinidad',
    'Adviser · 5-Galileo',
    'adviser',
    'GALILEO',
    process.env.ADVISER_PASSWORD_GALILEO || 'GALILEO',
  ),
];

const accountsById = new Map<string, InternalAccount>(ACCOUNTS.map((a) => [a.id, a]));

export function getPublicAccountOptions(): AccountOption[] {
  return ACCOUNTS.map(({ id, displayName, roleLabel, role, section }) => ({
    id,
    displayName,
    roleLabel,
    role,
    section,
  }));
}

function getRateLimitKey(ip: string, accountId: string): string {
  return `${ip}::${accountId}`;
}

export function checkLoginRateLimit(ip: string, accountId: string): { allowed: boolean; retryAfterSec?: number } {
  const key = getRateLimitKey(ip, accountId);
  const entry = failedAttempts.get(key);
  const now = Date.now();
  if (!entry) return { allowed: true };
  if (now > entry.resetAt) {
    failedAttempts.delete(key);
    return { allowed: true };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordFailedLogin(ip: string, accountId: string): void {
  const key = getRateLimitKey(ip, accountId);
  const now = Date.now();
  const existing = failedAttempts.get(key);
  if (!existing || now > existing.resetAt) {
    failedAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearFailedLogin(ip: string, accountId: string): void {
  failedAttempts.delete(getRateLimitKey(ip, accountId));
}

export function verifyCredentials(accountId: string, password: string): AuthUser | null {
  const account = accountsById.get(accountId);
  if (!account || typeof password !== 'string' || password.length === 0 || password.length > 128) {
    return null;
  }
  const candidate = hashPassword(password, account.salt);
  if (candidate.length !== account.passwordHash.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(candidate, account.passwordHash)) {
    return null;
  }
  return {
    id: account.id,
    displayName: account.displayName,
    roleLabel: account.roleLabel,
    role: account.role,
    section: account.section,
  };
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function issueSessionToken(user: AuthUser): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload: SessionPayload = {
    jti: crypto.randomUUID(),
    sub: user.id,
    displayName: user.displayName,
    roleLabel: user.roleLabel,
    role: user.role,
    section: user.section,
    iat: now,
    exp: expiresAt,
  };
  return { token: signToken(payload), expiresAt };
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.jti !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) {
      return null;
    }
    const account = accountsById.get(parsed.sub);
    if (!account) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(jti: string): void {
  revokedTokenIds.add(jti);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.authUser = {
    id: session.sub,
    displayName: session.displayName,
    roleLabel: session.roleLabel,
    role: session.role,
    section: session.section,
  };
  req.tokenJti = session.jti;
  next();
}

export function requireSubjectTeacher(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'subject_teacher') {
    res.status(403).json({ error: 'Only the MAPEH subject teacher is authorized to modify or save scores.' });
    return;
  }
  next();
}
