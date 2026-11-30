import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import { getUserDashboardStats, getUserRecentActivity } from '../../src/db/repositories.ts';

const router = Router();
router.use(requireAuth);

router.get('/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await getUserDashboardStats(req.user!.id);
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load dashboard statistics.',
    });
  }
});

router.get('/recent-activity', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await getUserRecentActivity(req.user!.id);
    res.json(data);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load recent activity.',
    });
  }
});

export default router;
