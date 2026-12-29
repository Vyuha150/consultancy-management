/**
 * Session and access control for API routes.
 * The session is an HMAC-signed, HTTP-only cookie holding the user id and expiry.
 * The user is re-read from the database on every request, so role changes and
 * locked accounts take effect immediately.
 */

import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import crypto from 'crypto';
import { ObjectId } from 'mongodb';
import { getDatabase } from './mongodb';

const COOKIE = 'edulead_session';
const MAX_AGE = 7 * 24 * 60 * 60;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const ROLES = [
  'SUPER_ADMIN', 'ADMIN', 'TELECALLER', 'COUNSELOR',
  'SOCIAL_MEDIA', 'FIELD_MARKETING', 'AGENT_MANAGER', 'AI_OPERATOR'
];
export const ADMINS = ['SUPER_ADMIN', 'ADMIN'];
export const DASHBOARD_ROLES = [...ADMINS, 'AI_OPERATOR'];
export const isAdmin = (user: SessionUser) => ADMINS.includes(user.role);

// SESSION_SECRET is optional: without it the key is derived from the database URI,
// which is already a server-only secret.
const key = () =>
  crypto.createHash('sha256')
    .update('edulead-session:' + (process.env.SESSION_SECRET || process.env.MONGODB_URI))
    .digest();

const sign = (payload: string) =>
  crypto.createHmac('sha256', key()).update(payload).digest('base64url');

const cookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
  (process.env.VERCEL ? '; Secure' : '');

// The password hash is part of the signature, so changing a password ends the user's other sessions
export function startSession(res: NextApiResponse, userId: string, passwordHash: string) {
  const payload = `${userId}.${Math.floor(Date.now() / 1000) + MAX_AGE}`;
  res.setHeader('Set-Cookie', cookie(`${payload}.${sign(payload + passwordHash)}`, MAX_AGE));
}

export function endSession(res: NextApiResponse) {
  res.setHeader('Set-Cookie', cookie('', 0));
}

export const isBlocked = (user: any) => user.isLocked === true || user.status === 'INACTIVE';

async function readSession(req: NextApiRequest): Promise<SessionUser | null> {
  const [userId, expiry, signature] = (req.cookies[COOKIE] || '').split('.');
  if (!userId || !expiry || !signature || !ObjectId.isValid(userId)) return null;

  const db = await getDatabase();
  const user = await db.collection('users').findOne({ _id: new ObjectId(userId) });
  if (!user || isBlocked(user)) return null;

  const expected = Buffer.from(sign(`${userId}.${expiry}${user.password}`));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  if (!(Number(expiry) > Date.now() / 1000)) return null;
  return { id: userId, name: user.name, email: user.email, role: user.role };
}

type AuthedHandler = (req: NextApiRequest, res: NextApiResponse, user: SessionUser) => unknown;

// Every parameter that is used to build an ObjectId
const ID_FIELDS = ['id', 'assignmentId', 'profileId', 'userId', 'sheetId', 'rowId', 'uploadId', 'campaignId', 'docId'];

/**
 * Require a signed-in user. `roles` is the list of allowed roles, or a map from
 * HTTP method to that list ('*' covers the remaining methods).
 */
export function withAuth(handler: AuthedHandler, roles?: string[] | Record<string, string[]>): NextApiHandler {
  return async (req, res) => {
    let user: SessionUser | null;
    try {
      user = await readSession(req);
    } catch (error) {
      console.error('Session check error:', error);
      return res.status(500).json({ error: 'Could not reach the database' });
    }
    if (!user) return res.status(401).json({ error: 'Please sign in' });

    const allowed = Array.isArray(roles) ? roles : roles?.[req.method || ''] || roles?.['*'];
    if (allowed && !allowed.includes(user.role)) {
      return res.status(403).json({ error: 'You do not have access to this' });
    }

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    for (const source of [req.query, body]) {
      for (const field of ID_FIELDS) {
        const value = source[field];
        if (value && (typeof value !== 'string' || !/^[0-9a-f]{24}$/i.test(value))) {
          return res.status(400).json({ error: `Invalid ${field}` });
        }
      }
    }
    return handler(req, res, user);
  };
}
