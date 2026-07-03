import request from 'supertest';
import { createApp } from '../src/app.js';
import { resetDb } from './setup.js';

const app = createApp();

async function makeUser(suffix) {
  const res = await request(app).post('/api/auth/register').send({
    email: `board.${suffix}@example.com`,
    password: 'supersecret123',
    name: `User ${suffix}`,
  });
  return { token: res.body.accessToken, user: res.body.user };
}

const auth = (t) => ({ Authorization: `Bearer ${t}` });

beforeEach(async () => {
  await resetDb();
});

describe('Board / list / card flow', () => {
  test('owner can create a board, list, and card', async () => {
    const { token } = await makeUser('owner');

    const boardRes = await request(app)
      .post('/api/boards')
      .set(auth(token))
      .send({ title: 'My Board' });
    expect(boardRes.status).toBe(201);
    const boardId = boardRes.body.board.id;

    const listRes = await request(app)
      .post('/api/lists')
      .set(auth(token))
      .send({ boardId, title: 'To Do' });
    expect(listRes.status).toBe(201);
    const listId = listRes.body.list.id;

    const cardRes = await request(app)
      .post('/api/cards')
      .set(auth(token))
      .send({ listId, title: 'First task' });
    expect(cardRes.status).toBe(201);

    const getRes = await request(app).get(`/api/boards/${boardId}`).set(auth(token));
    expect(getRes.status).toBe(200);
    expect(getRes.body.role).toBe('OWNER');
    expect(getRes.body.board.lists).toHaveLength(1);
    expect(getRes.body.board.lists[0].cards).toHaveLength(1);
  });

  test('non-members cannot access a board', async () => {
    const owner = await makeUser('owner2');
    const outsider = await makeUser('outsider');

    const boardRes = await request(app)
      .post('/api/boards')
      .set(auth(owner.token))
      .send({ title: 'Private' });
    const boardId = boardRes.body.board.id;

    const res = await request(app).get(`/api/boards/${boardId}`).set(auth(outsider.token));
    expect(res.status).toBe(403);
  });

  test('a VIEWER cannot create cards', async () => {
    const owner = await makeUser('owner3');
    const viewer = await makeUser('viewer');

    const boardRes = await request(app)
      .post('/api/boards')
      .set(auth(owner.token))
      .send({ title: 'Shared' });
    const boardId = boardRes.body.board.id;

    const listRes = await request(app)
      .post('/api/lists')
      .set(auth(owner.token))
      .send({ boardId, title: 'To Do' });
    const listId = listRes.body.list.id;

    await request(app)
      .post(`/api/boards/${boardId}/members`)
      .set(auth(owner.token))
      .send({ email: viewer.user.email, role: 'VIEWER' });

    const cardRes = await request(app)
      .post('/api/cards')
      .set(auth(viewer.token))
      .send({ listId, title: 'Should fail' });
    expect(cardRes.status).toBe(403);
  });

  test('a card can be moved between lists', async () => {
    const { token } = await makeUser('mover');
    const boardId = (
      await request(app).post('/api/boards').set(auth(token)).send({ title: 'B' })
    ).body.board.id;
    const listA = (
      await request(app).post('/api/lists').set(auth(token)).send({ boardId, title: 'A' })
    ).body.list.id;
    const listB = (
      await request(app).post('/api/lists').set(auth(token)).send({ boardId, title: 'B' })
    ).body.list.id;
    const cardId = (
      await request(app).post('/api/cards').set(auth(token)).send({ listId: listA, title: 'X' })
    ).body.card.id;

    const moveRes = await request(app)
      .patch(`/api/cards/${cardId}/move`)
      .set(auth(token))
      .send({ listId: listB, position: 512 });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.card.listId).toBe(listB);
  });
});
