import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

const createCommentSchema = z.object({
  content: z.string().min(1),
  taskId: z.string().uuid(),
});

const updateCommentSchema = z.object({
  content: z.string().min(1),
});

// Get comments for task
router.get('/task/:taskId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');

    const comments = await prisma.comment.findMany({
      where: { taskId: req.params.taskId },
      include: {
        author: { select: { id: true, name: true, avatar: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json(comments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get comments' });
  }
});

// Create comment
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const data = createCommentSchema.parse(req.body);

    // Check task access
    const task = await prisma.task.findFirst({
      where: {
        id: data.taskId,
        project: {
          OR: [
            { ownerId: req.userId },
            { members: { some: { userId: req.userId } } },
          ],
        },
      },
      select: { id: true, title: true, projectId: true },
    });

    if (!task) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const comment = await prisma.comment.create({
      data: {
        content: data.content,
        taskId: data.taskId,
        authorId: req.userId!,
      },
      include: {
        author: { select: { id: true, name: true, avatar: true } },
      },
    });

    // Log activity
    await prisma.activity.create({
      data: {
        type: 'COMMENT_ADDED',
        message: `commented on "${task.title}"`,
        userId: req.userId!,
        projectId: task.projectId,
        taskId: task.id,
      },
    });

    res.status(201).json(comment);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to create comment' });
  }
});

// Update comment
router.put('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');
    const data = updateCommentSchema.parse(req.body);

    // Check ownership
    const existing = await prisma.comment.findFirst({
      where: { id: req.params.id, authorId: req.userId },
    });

    if (!existing) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const comment = await prisma.comment.update({
      where: { id: req.params.id },
      data: { content: data.content },
      include: {
        author: { select: { id: true, name: true, avatar: true } },
      },
    });

    res.json(comment);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to update comment' });
  }
});

// Delete comment
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const prisma: PrismaClient = req.app.get('prisma');

    // Check ownership
    const existing = await prisma.comment.findFirst({
      where: { id: req.params.id, authorId: req.userId },
    });

    if (!existing) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await prisma.comment.delete({ where: { id: req.params.id } });

    res.json({ message: 'Comment deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete comment' });
  }
});

export default router;
