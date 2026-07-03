import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { assertBoardAccess } from '../services/access.service.js';
import { logActivity } from '../services/activity.service.js';
import { emitToBoard } from '../realtime/emitter.js';

// GET /api/boards — boards the user owns or is a member of.
export async function listBoards(req, res) {
  const userId = req.user.id;
  const boards = await prisma.board.findMany({
    where: {
      OR: [{ ownerId: userId }, { members: { some: { userId } } }],
    },
    orderBy: { createdAt: 'desc' },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { lists: true, members: true } },
    },
  });
  res.json({ boards });
}

// GET /api/boards/:id — full board with lists + cards.
export async function getBoard(req, res) {
  const { id } = req.params;
  const { role } = await assertBoardAccess(id, req.user.id, 'VIEWER');

  const board = await prisma.board.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      lists: {
        orderBy: { position: 'asc' },
        include: {
          cards: {
            orderBy: { position: 'asc' },
            include: { assignee: { select: { id: true, name: true, email: true } } },
          },
        },
      },
    },
  });

  res.json({ board, role });
}

export async function createBoard(req, res) {
  const { title } = req.body;
  const board = await prisma.board.create({
    data: { title, ownerId: req.user.id },
  });
  await logActivity({
    boardId: board.id,
    userId: req.user.id,
    action: 'board.created',
    entityId: board.id,
    metadata: { title },
  });
  res.status(201).json({ board });
}

export async function updateBoard(req, res) {
  const { id } = req.params;
  await assertBoardAccess(id, req.user.id, 'EDITOR');

  const board = await prisma.board.update({
    where: { id },
    data: { title: req.body.title },
  });

  emitToBoard(id, 'board:updated', { board });
  await logActivity({
    boardId: id,
    userId: req.user.id,
    action: 'board.updated',
    entityId: id,
  });
  res.json({ board });
}

export async function deleteBoard(req, res) {
  const { id } = req.params;
  await assertBoardAccess(id, req.user.id, 'OWNER');
  await prisma.board.delete({ where: { id } });
  emitToBoard(id, 'board:deleted', { boardId: id });
  res.status(204).send();
}

// POST /api/boards/:id/members — invite a user by email.
export async function inviteMember(req, res) {
  const { id } = req.params;
  const { email, role } = req.body;
  await assertBoardAccess(id, req.user.id, 'OWNER');

  const invitee = await prisma.user.findUnique({ where: { email } });
  if (!invitee) throw ApiError.notFound('No user found with that email');

  const board = await prisma.board.findUnique({ where: { id }, select: { ownerId: true } });
  if (board.ownerId === invitee.id) {
    throw ApiError.conflict('User is already the board owner');
  }

  const member = await prisma.boardMember.upsert({
    where: { boardId_userId: { boardId: id, userId: invitee.id } },
    update: { role },
    create: { boardId: id, userId: invitee.id, role },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  emitToBoard(id, 'member:added', { member });
  await logActivity({
    boardId: id,
    userId: req.user.id,
    action: 'member.invited',
    entityId: invitee.id,
    metadata: { email, role },
  });
  res.status(201).json({ member });
}

export async function updateMember(req, res) {
  const { id, userId } = req.params;
  await assertBoardAccess(id, req.user.id, 'OWNER');

  const member = await prisma.boardMember.update({
    where: { boardId_userId: { boardId: id, userId } },
    data: { role: req.body.role },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  emitToBoard(id, 'member:updated', { member });
  res.json({ member });
}

export async function removeMember(req, res) {
  const { id, userId } = req.params;
  await assertBoardAccess(id, req.user.id, 'OWNER');
  await prisma.boardMember.delete({
    where: { boardId_userId: { boardId: id, userId } },
  });
  emitToBoard(id, 'member:removed', { userId });
  res.status(204).send();
}

// GET /api/boards/:id/activity — recent activity feed.
export async function getActivity(req, res) {
  const { id } = req.params;
  await assertBoardAccess(id, req.user.id, 'VIEWER');
  const activities = await prisma.activityLog.findMany({
    where: { boardId: id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  res.json({ activities });
}
