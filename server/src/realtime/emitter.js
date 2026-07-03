// Holds the Socket.io server instance so REST controllers can broadcast
// real-time events to everyone viewing a given board.
let ioRef = null;

export function setIo(io) {
  ioRef = io;
}

export const boardRoom = (boardId) => `board:${boardId}`;

// Emit an event to all sockets in a board's room.
// `exceptSocketId` lets the originating client skip its own echo when needed.
export function emitToBoard(boardId, event, payload, exceptSocketId = null) {
  if (!ioRef) return;
  const target = ioRef.to(boardRoom(boardId));
  if (exceptSocketId) target.except(exceptSocketId);
  target.emit(event, payload);
}
