import { z } from 'zod';

export const createBoardSchema = z.object({
  title: z.string().min(1).max(120),
});

export const updateBoardSchema = z.object({
  title: z.string().min(1).max(120),
});

export const inviteMemberSchema = z.object({
  email: z.string().email().toLowerCase(),
  role: z.enum(['EDITOR', 'VIEWER']).default('EDITOR'),
});

export const updateMemberSchema = z.object({
  role: z.enum(['EDITOR', 'VIEWER']),
});

export const createListSchema = z.object({
  boardId: z.string().uuid(),
  title: z.string().min(1).max(120),
  position: z.number().optional(),
});

export const updateListSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  position: z.number().optional(),
});

export const createCardSchema = z.object({
  listId: z.string().uuid(),
  title: z.string().min(1).max(240),
  description: z.string().max(5000).optional(),
  position: z.number().optional(),
  assignedTo: z.string().uuid().nullable().optional(),
});

export const updateCardSchema = z.object({
  title: z.string().min(1).max(240).optional(),
  description: z.string().max(5000).nullable().optional(),
  assignedTo: z.string().uuid().nullable().optional(),
});

// Moving a card to a (possibly different) list at a new position.
export const moveCardSchema = z.object({
  listId: z.string().uuid(),
  position: z.number(),
});
