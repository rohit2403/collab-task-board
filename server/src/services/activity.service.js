import { prisma } from '../config/prisma.js';

// Fire-and-forget activity logging. Never blocks the request path.
export async function logActivity({ boardId, userId, action, entityId, metadata }) {
  try {
    await prisma.activityLog.create({
      data: { boardId, userId, action, entityId, metadata },
    });
  } catch (err) {
    console.error('[activity] failed to log:', err.message);
  }
}
