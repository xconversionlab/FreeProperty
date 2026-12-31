import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq, gt, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { authSessions, users } from '../db/schema.ts';
import { hashSessionToken } from '../server/passwords.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
  sessionTokenHash?: string;
}

const ADMIN_ROLES = new Set(['super_admin', 'admin', 'moderator']);

async function resolveSessionUser(token: string): Promise<{ user: DbUser; tokenHash: string } | null> {
  const tokenHash = hashSessionToken(token);
  const rows = await db
    .select({ user: users })
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, new Date())))
    .limit(1);
  if (!rows[0]) return null;
  return { user: rows[0].user, tokenHash };
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<DbUser> {
  try {
    const email = (decoded.email ?? '').toLowerCase().trim();
    const displayName = decoded.name?.trim() || email.split('@')[0] || 'FreeProperty User';
    const bootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] ?? '').toLowerCase().trim();

    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const shouldPromote =
        Boolean(bootstrapEmail) && email === bootstrapEmail && current.role !== 'super_admin';
      const [updated] = await db
        .update(users)
        .set({
          email: email || current.email,
          fullName: current.fullName || displayName,
          avatarUrl: decoded.picture ?? current.avatarUrl,
          role: shouldPromote ? 'super_admin' : current.role,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated;
    }

    const initialRole = Boolean(bootstrapEmail) && email === bootstrapEmail ? 'super_admin' : 'customer';

    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || `${decoded.uid}@users.freeproperty.in`,
        fullName: displayName,
        avatarUrl: decoded.picture ?? null,
        role: initialRole,
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || sql`${users.email}`,
          updatedAt: new Date(),
        },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Unable to synchronize account profile.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    if (token.startsWith('fp_')) {
      const resolved = await resolveSessionUser(token);
      if (!resolved) {
        res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
        return;
      }
      if (resolved.user.accountStatus === 'suspended') {
        res.status(403).json({ error: 'Your account is suspended. Contact support@freeproperty.in.' });
        return;
      }
      req.dbUser = resolved.user;
      req.sessionTokenHash = resolved.tokenHash;
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
    if (req.dbUser.accountStatus === 'suspended') {
      res.status(403).json({ error: 'Your account is suspended. Contact support@freeproperty.in.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Authentication verification error:', error);
    res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    if (token.startsWith('fp_')) {
      const resolved = await resolveSessionUser(token);
      if (resolved && resolved.user.accountStatus !== 'suspended') {
        req.dbUser = resolved.user;
        req.sessionTokenHash = resolved.tokenHash;
      }
    } else {
      const decoded = await adminAuth.verifyIdToken(token);
      const user = await syncFirebaseUser(decoded);
      if (user.accountStatus !== 'suspended') {
        req.firebaseUser = decoded;
        req.dbUser = user;
      }
    }
  } catch {
    // Unauthenticated fallback for public routes when optional token is stale
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.dbUser || !ADMIN_ROLES.has(req.dbUser.role)) {
      res.status(403).json({ error: 'Administrator privileges are required for this action.' });
      return;
    }
    next();
  });
};

export const requireSuperAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.dbUser || (req.dbUser.role !== 'super_admin' && req.dbUser.role !== 'admin')) {
      res.status(403).json({ error: 'Super Admin access is required for this action.' });
      return;
    }
    next();
  });
};
