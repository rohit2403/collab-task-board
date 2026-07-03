import { prisma } from '../config/prisma.js';
import { assertBoardAccess, assertListAccess } from '../services/access.service.js';
import { logActivity } from '../services/activity.service.js';
import { emitToBoard } from '../realtime/emitter.js';

const POSITION_GAP = 1024;

// Places a new item after the current last item in a collection.
async function nextPosition(model, where) {
  const last = await model.findFirst({ where, orderBy: { position: 'desc' } });
  return last ? last.position + POSITION_GAP : POSITION_GAP;
}

export async function createList(req, res) {
  const { boardId, title } = req.body;
  await assertBoardAccess(boardId, req.user.id, 'EDITOR');

  const position = req.body.position ?? (await nextPosition(prisma.list, { boardId }));
  const list = await prisma.list.create({
    data: { boardId, title, position },
  });

  emitToBoard(boardId, 'list:created', { list });
  await logActivity({
    boardId,
    userId: req.user.id,
    action: 'list.created',
    entityId: list.id,
    metadata: { title },
  });
  res.status(201).json({ list });
}

export async function updateList(req, res) {
  const { id } = req.params;
  const list = await assertListAccess(id, req.user.id, 'EDITOR');

  const updated = await prisma.list.update({
    where: { id },
    data: {
      ...(req.body.title !== undefined ? { title: req.body.title } : {}),
      ...(req.body.position !== undefined ? { position: req.body.position } : {}),
    },
  });

  emitToBoard(list.boardId, 'list:updated', { list: updated });
  res.json({ list: updated });
}

export async function deleteList(req, res) {
  const { id } = req.params;
  const list = await assertListAccess(id, req.user.id, 'EDITOR');
  await prisma.list.delete({ where: { id } });

  emitToBoard(list.boardId, 'list:deleted', { listId: id });
  await logActivity({
    boardId: list.boardId,
    userId: req.user.id,
    action: 'list.deleted',
    entityId: id,
  });
  res.status(204).send();
}
