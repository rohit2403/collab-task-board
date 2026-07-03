import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';

const ROLE_RANK = { VIEWER: 1, EDITOR: 2, OWNER: 3 };

// Returns the user's effective role on a board, or null if not a member/owner.
export async function getBoardRole(boardId, userId) {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { id: true, ownerId: true },
  });
  if (!board) return { board: null, role: null };
  if (board.ownerId === userId) return { board, role: 'OWNER' };

  const membership = await prisma.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId } },
    select: { role: true },
  });
  return { board, role: membership?.role ?? null };
}

// Throws ApiError unless the user has at least `minRole` on the board.
export async function assertBoardAccess(boardId, userId, minRole = 'VIEWER') {
  const { board, role } = await getBoardRole(boardId, userId);
  if (!board) throw ApiError.notFound('Board not found');
  if (!role) throw ApiError.forbidden('You are not a member of this board');
  if (ROLE_RANK[role] < ROLE_RANK[minRole]) {
    throw ApiError.forbidden(`Requires ${minRole} role`);
  }
  return { board, role };
}

// Resolves the boardId that owns a given list, then checks access.
export async function assertListAccess(listId, userId, minRole = 'VIEWER') {
  const list = await prisma.list.findUnique({
    where: { id: listId },
    select: { id: true, boardId: true },
  });
  if (!list) throw ApiError.notFound('List not found');
  await assertBoardAccess(list.boardId, userId, minRole);
  return list;
}

// Resolves the boardId that owns a given card, then checks access.
export async function assertCardAccess(cardId, userId, minRole = 'VIEWER') {
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: { id: true, listId: true, list: { select: { boardId: true } } },
  });
  if (!card) throw ApiError.notFound('Card not found');
  await assertBoardAccess(card.list.boardId, userId, minRole);
  return { ...card, boardId: card.list.boardId };
}
