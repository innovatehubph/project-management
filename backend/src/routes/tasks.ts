import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

const createTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  projectId: z.string().uuid(),
  assigneeId: z.string().uuid().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  dueDate: z.string().datetime().optional(),
});

const updateTaskSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  order: z.number().optional(),
});

// Get all tasks for user
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const { projectId, status, assigneeId } = req.query;

    const where: any = {
      project: {
        OR: [
          { ownerId: req.userId },
          { members: { some: { userId: req.userId } } },
        ],
      },
    };

    if (projectId) where.projectId = projectId;
    if (status) where.status = status;
    if (assigneeId) where.assigneeId = assigneeId;

    const tasks = await prisma.task.findMany({
      where,
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, avatar: true } },
        creator: { select: { id: true, name: true, avatar: true } },
        _count: { select: { comments: true } },
      },
      orderBy: [{ status: 'asc' }, { priority: 'desc' }, { order: 'asc' }],
    });

    res.json(tasks);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get tasks' });
  }
});

// Get single task
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const task = await prisma.task.findFirst({
      where: {
        id: req.params.id,
        project: {
          OR: [
            { ownerId: req.userId },
            { members: { some: { userId: req.userId } } },
          ],
        },
      },
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, avatar: true, email: true } },
        creator: { select: { id: true, name: true, avatar: true } },
        comments: {
          include: { author: { select: { id: true, name: true, avatar: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    res.json(task);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get task' });
  }
});

// Create task
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const data = createTaskSchema.parse(req.body);

    // Check project access
    const project = await prisma.project.findFirst({
      where: {
        id: data.projectId,
        OR: [
          { ownerId: req.userId },
          { members: { some: { userId: req.userId } } },
        ],
      },
    });

    if (!project) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Get max order
    const maxOrder = await prisma.task.aggregate({
      where: { projectId: data.projectId, status: 'TODO' },
      _max: { order: true },
    });

    const task = await prisma.task.create({
      data: {
        title: data.title,
        description: data.description,
        projectId: data.projectId,
        assigneeId: data.assigneeId,
        priority: data.priority || 'MEDIUM',
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        creatorId: req.userId!,
        order: (maxOrder._max.order || 0) + 1,
      },
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, avatar: true } },
        creator: { select: { id: true, name: true, avatar: true } },
      },
    });

    // Log activity
    await prisma.activity.create({
      data: {
        type: 'TASK_CREATED',
        message: `created task "${task.title}"`,
        userId: req.userId!,
        projectId: data.projectId,
        taskId: task.id,
      },
    });

    res.status(201).json(task);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// Update task
router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const data = updateTaskSchema.parse(req.body);

    // Check access
    const existing = await prisma.task.findFirst({
      where: {
        id: req.params.id,
        project: {
          OR: [
            { ownerId: req.userId },
            { members: { some: { userId: req.userId } } },
          ],
        },
      },
    });

    if (!existing) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const updateData: any = { ...data };
    if (data.dueDate !== undefined) {
      updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    }

    const task = await prisma.task.update({
      where: { id: req.params.id },
      data: updateData,
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, avatar: true } },
        creator: { select: { id: true, name: true, avatar: true } },
      },
    });

    // Log activity for status change
    if (data.status && data.status !== existing.status) {
      await prisma.activity.create({
        data: {
          type: 'TASK_STATUS_CHANGED',
          message: `moved "${task.title}" to ${data.status.replace('_', ' ')}`,
          userId: req.userId!,
          projectId: task.projectId,
          taskId: task.id,
          metadata: { from: existing.status, to: data.status },
        },
      });
    }

    // Log activity for assignee change
    if (data.assigneeId !== undefined && data.assigneeId !== existing.assigneeId) {
      const assignee = data.assigneeId
        ? await prisma.user.findUnique({ where: { id: data.assigneeId }, select: { name: true } })
        : null;

      await prisma.activity.create({
        data: {
          type: 'TASK_ASSIGNED',
          message: assignee
            ? `assigned "${task.title}" to ${assignee.name}`
            : `unassigned "${task.title}"`,
          userId: req.userId!,
          projectId: task.projectId,
          taskId: task.id,
        },
      });
    }

    res.json(task);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// Delete task
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');

    // Check access
    const existing = await prisma.task.findFirst({
      where: {
        id: req.params.id,
        project: {
          OR: [
            { ownerId: req.userId },
            { members: { some: { userId: req.userId } } },
          ],
        },
      },
    });

    if (!existing) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Log before delete
    await prisma.activity.create({
      data: {
        type: 'TASK_DELETED',
        message: `deleted task "${existing.title}"`,
        userId: req.userId!,
        projectId: existing.projectId,
      },
    });

    await prisma.task.delete({ where: { id: req.params.id } });

    res.json({ message: 'Task deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// Bulk update task order
router.post('/reorder', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const { tasks } = req.body as { tasks: { id: string; order: number; status: string }[] };

    await prisma.$transaction(
      tasks.map((t) =>
        prisma.task.update({
          where: { id: t.id },
          data: { order: t.order, status: t.status as any },
        })
      )
    );

    res.json({ message: 'Tasks reordered' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to reorder tasks' });
  }
});

export default router;
