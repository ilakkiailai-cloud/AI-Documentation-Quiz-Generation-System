import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import { updateUserName } from '../../src/db/users.ts';

const router = Router();

router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }

  try {
    const updated = await updateUserName(userId, name);
    if (!updated) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    res.json({
      user: {
        id: updated.id,
        uid: updated.uid,
        name: updated.name,
        email: updated.email,
        created_at: updated.createdAt.toISOString(),
      },
      message: 'Profile updated successfully.',
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to update profile.',
    });
  }
});

export default router;
