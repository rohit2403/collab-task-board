import { prisma } from '../config/prisma.js';
import { assertListAccess, assertCardAccess } from '../services/access.service.js';
import { logActivity } from '../services/activity.service.js';
import { emitToBoard } from '../realtime/emitter.js';

const POSITION_GAP = 1024;

async function nextCardPosition(listId) {
  const last = await prisma.card.findFirst({
    where: { listId },
    orderBy: { position: 'desc' },
  });
  return last ? last.position + POSITION_GAP : POSITION_GAP;
}

const includeAssignee = {
  assignee: { select: { id: true, name: true, email: true } },
};

export async function createCard(req, res) {
  const { listId, title, description, assignedTo } = req.body;
  const list = await assertListAccess(listId, req.user.id, 'EDITOR');

  const position = req.body.position ?? (await nextCardPosition(listId));
  const card = await prisma.card.create({
    data: { listId, title, description, assignedTo: assignedTo ?? null, position },
    include: includeAssignee,
  });

  emitToBoard(list.boardId, 'card:created', { card });
  await logActivity({
    boardId: list.boardId,
    userId: req.user.id,
    action: 'card.created',
    entityId: card.id,
    metadata: { title },
  });
  res.status(201).json({ card });
}

export async function updateCard(req, res) {
  const { id } = req.params;
  const { boardId } = await assertCardAccess(id, req.user.id, 'EDITOR');

  const data = {};
  if (req.body.title !== undefined) data.title = req.body.title;
  if (req.body.description !== undefined) data.description = req.body.description;
  if (req.body.assignedTo !== undefined) data.assignedTo = req.body.assignedTo;

  const card = await prisma.card.update({ where: { id }, data, include: includeAssignee });

  emitToBoard(boardId, 'card:updated', { card });
  res.json({ card });
}

// PATCH /api/cards/:id/move — move to a (possibly different) list + position.
export async function moveCard(req, res) {
  const { id } = req.params;
  const { listId, position } = req.body;

  const { boardId } = await assertCardAccess(id, req.user.id, 'EDITOR');
  // Ensure the destination list belongs to the same board the user can edit.
  const destList = await assertListAccess(listId, req.user.id, 'EDITOR');

  const card = await prisma.card.update({
    where: { id },
    data: { listId, position },
    include: includeAssignee,
  });

  emitToBoard(boardId, 'card:moved', { card, toListId: listId });
  await logActivity({
    boardId: destList.boardId,
    userId: req.user.id,
    action: 'card.moved',
    entityId: id,
    metadata: { listId, position },
  });
  res.json({ card });
}

export async function deleteCard(req, res) {
  const { id } = req.params;
  const { boardId } = await assertCardAccess(id, req.user.id, 'EDITOR');
  await prisma.card.delete({ where: { id } });

  emitToBoard(boardId, 'card:deleted', { cardId: id });
  await logActivity({
    boardId,
    userId: req.user.id,
    action: 'card.deleted',
    entityId: id,
  });
  res.status(204).send();
}
