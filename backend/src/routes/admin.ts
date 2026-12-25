import { Router, Request, Response } from 'express';
import prisma from '../db';
import { authenticate, requireAdmin } from '../middleware/auth';
import { startSimulator, stopSimulator } from '../services/simulator';

const router = Router();

// Express 5 params typed as string | string[]
function param(p: string | string[]): string {
  return Array.isArray(p) ? p[0] : p;
}

// All admin routes require authentication + admin role
router.use(authenticate, requireAdmin);

// GET /api/admin/users
router.get('/users', async (_req: Request, res: Response): Promise<void> => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, name: true, role: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ users });
});

// PATCH /api/admin/users/:id/role
router.patch('/users/:id/role', async (req: Request, res: Response): Promise<void> => {
  const { role } = req.body as { role?: string };
  if (!role || !['fan', 'admin'].includes(role)) {
    res.status(400).json({ error: 'Role must be "fan" or "admin"' });
    return;
  }

  const user = await prisma.user.update({
    where: { id: param(req.params.id) },
    data: { role },
    select: { id: true, email: true, name: true, role: true },
  });
  res.json(user);
});

// GET /api/admin/matches
router.get('/matches', async (_req: Request, res: Response): Promise<void> => {
  const matches = await prisma.match.findMany({
    include: {
      homeTeam: true,
      awayTeam: true,
      _count: { select: { deliveries: true, chatMessages: true, predictions: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ matches });
});

// GET /api/admin/stats
router.get('/stats', async (_req: Request, res: Response): Promise<void> => {
  const [users, matches, deliveries, predictions, chatMessages] = await Promise.all([
    prisma.user.count(),
    prisma.match.count(),
    prisma.delivery.count(),
    prisma.prediction.count(),
    prisma.chatMessage.count(),
  ]);
  res.json({ users, matches, deliveries, predictions, chatMessages });
});

// POST /api/admin/simulator
router.post('/simulator', async (req: Request, res: Response): Promise<void> => {
  const { action } = req.body as { action?: string };
  if (action === 'stop') {
    stopSimulator();
    res.json({ status: 'stopped' });
    return;
  }
  startSimulator();
  res.json({ status: 'started' });
});

export default router;
