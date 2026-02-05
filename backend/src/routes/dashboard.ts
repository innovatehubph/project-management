import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// Get dashboard stats
router.get('/stats', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');

    // Get user's projects
    const projects = await prisma.project.findMany({
      where: {
        OR: [
          { ownerId: req.userId },
          { members: { some: { userId: req.userId } } },
        ],
      },
      select: { id: true },
    });

    const projectIds = projects.map((p) => p.id);

    // Get task counts by status
    const taskCounts = await prisma.task.groupBy({
      by: ['status'],
      where: { projectId: { in: projectIds } },
      _count: true,
    });

    // Get task counts by priority
    const priorityCounts = await prisma.task.groupBy({
      by: ['priority'],
      where: { projectId: { in: projectIds } },
      _count: true,
    });

    // Get my tasks
    const myTasksCount = await prisma.task.count({
      where: { assigneeId: req.userId },
    });

    // Get overdue tasks
    const overdueCount = await prisma.task.count({
      where: {
        projectId: { in: projectIds },
        dueDate: { lt: new Date() },
        status: { not: 'DONE' },
      },
    });

    // Get upcoming deadlines (next 7 days)
    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);

    const upcomingTasks = await prisma.task.findMany({
      where: {
        projectId: { in: projectIds },
        dueDate: {
          gte: new Date(),
          lte: sevenDaysFromNow,
        },
        status: { not: 'DONE' },
      },
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, avatar: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 10,
    });

    // Format stats
    const statusMap: Record<string, number> = {
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      DONE: 0,
    };
    taskCounts.forEach((tc) => {
      statusMap[tc.status] = tc._count;
    });

    const priorityMap: Record<string, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      URGENT: 0,
    };
    priorityCounts.forEach((pc) => {
      priorityMap[pc.priority] = pc._count;
    });

    const totalTasks = Object.values(statusMap).reduce((a, b) => a + b, 0);

    res.json({
      projects: projects.length,
      totalTasks,
      myTasks: myTasksCount,
      overdue: overdueCount,
      tasksByStatus: statusMap,
      tasksByPriority: priorityMap,
      upcomingDeadlines: upcomingTasks,
      completionRate: totalTasks > 0 ? Math.round((statusMap.DONE / totalTasks) * 100) : 0,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Get recent activity across all projects
router.get('/activity', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const limit = parseInt(req.query.limit as string) || 20;

    // Get user's projects
    const projects = await prisma.project.findMany({
      where: {
        OR: [
          { ownerId: req.userId },
          { members: { some: { userId: req.userId } } },
        ],
      },
      select: { id: true },
    });

    const projectIds = projects.map((p) => p.id);

    const activities = await prisma.activity.findMany({
      where: { projectId: { in: projectIds } },
      include: {
        user: { select: { id: true, name: true, avatar: true } },
        project: { select: { id: true, name: true, color: true } },
        task: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json(activities);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get activity' });
  }
});

export default router;
