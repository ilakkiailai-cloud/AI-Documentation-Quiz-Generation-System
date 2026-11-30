import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from './lib/firebase-admin.ts';
import { getOrCreateUser } from '../src/db/users.ts';

export interface AuthUser {
  id: number;
  uid: string;
  name: string;
  email: string;
  created_at: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(idToken);
  } catch (error) {
    console.warn(
      'Firebase token verification failed:',
      error instanceof Error ? error.message : 'Invalid token'
    );
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
    return;
  }

  try {
    const syncedUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || '',
      typeof decodedToken.name === 'string' ? decodedToken.name : undefined
    );

    req.user = {
      id: syncedUser.id,
      uid: syncedUser.uid,
      name: syncedUser.name,
      email: syncedUser.email,
      created_at: syncedUser.createdAt.toISOString(),
    };
    next();
  } catch (error) {
    console.error('Database user sync error:', error);
    res.status(503).json({
      error: 'Workspace database is waking up. Please try your request again in a moment.',
    });
  }
}
