import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createRedisClient } from '../config/redis.js';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { getBoardRole } from '../services/access.service.js';
import { setIo, boardRoom } from '../realtime/emitter.js';

// Attaches a Socket.io server to the given HTTP server.
// - Authenticates each socket via a JWT access token.
// - Uses a Redis adapter so events fan out across multiple server instances.
export function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientOrigins, credentials: true },
  });

  // Redis adapter enables horizontal scaling (pub/sub across instances).
  const pubClient = createRedisClient();
  const subClient = pubClient.duplicate();
  io.adapter(createAdapter(pubClient, subClient));

  // Auth handshake: expect { auth: { token } } from the client.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Missing auth token'));
    try {
      const payload = verifyAccessToken(token);
      socket.data.user = { id: payload.sub, email: payload.email };
      return next();
    } catch {
      return next(new Error('Invalid auth token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    // Join a board room only if the user has access to it.
    socket.on('board:join', async (boardId, ack) => {
      try {
        const { board, role } = await getBoardRole(boardId, user.id);
        if (!board || !role) {
          return ack?.({ ok: false, error: 'Access denied' });
        }
        await socket.join(boardRoom(boardId));
        // Let others know someone is viewing (presence).
        socket.to(boardRoom(boardId)).emit('presence:join', {
          userId: user.id,
          email: user.email,
        });
        return ack?.({ ok: true, role });
      } catch (err) {
        return ack?.({ ok: false, error: err.message });
      }
    });

    socket.on('board:leave', (boardId) => {
      socket.leave(boardRoom(boardId));
      socket.to(boardRoom(boardId)).emit('presence:leave', { userId: user.id });
    });

    // Lightweight "user is dragging/typing" cursor broadcast (not persisted).
    socket.on('card:dragging', ({ boardId, cardId }) => {
      socket.to(boardRoom(boardId)).emit('card:dragging', {
        cardId,
        userId: user.id,
        email: user.email,
      });
    });

    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (room.startsWith('board:')) {
          socket.to(room).emit('presence:leave', { userId: user.id });
        }
      }
    });
  });

  setIo(io);
  return io;
}
