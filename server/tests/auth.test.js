import request from 'supertest';
import { createApp } from '../src/app.js';
import { resetDb } from './setup.js';

const app = createApp();

const user = {
  email: 'test.user@example.com',
  password: 'supersecret123',
  name: 'Test User',
};

beforeEach(async () => {
  await resetDb();
});

describe('Auth flow', () => {
  test('registers a new user and returns tokens', async () => {
    const res = await request(app).post('/api/auth/register').send(user);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: user.email, name: user.name });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
  });

  test('rejects duplicate registration', async () => {
    await request(app).post('/api/auth/register').send(user);
    const res = await request(app).post('/api/auth/register').send(user);
    expect(res.status).toBe(409);
  });

  test('rejects invalid registration payload', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: '123', name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  test('logs in with correct credentials', async () => {
    await request(app).post('/api/auth/register').send(user);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
  });

  test('rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send(user);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrongpassword' });
    expect(res.status).toBe(401);
  });

  test('refreshes tokens and rotates the refresh token', async () => {
    const reg = await request(app).post('/api/auth/register').send(user);
    const res = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.refreshToken).not.toBe(reg.body.refreshToken);

    // Old refresh token should now be revoked.
    const reuse = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken });
    expect(reuse.status).toBe(401);
  });

  test('GET /me requires a valid access token', async () => {
    const reg = await request(app).post('/api/auth/register').send(user);

    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const authed = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(authed.status).toBe(200);
    expect(authed.body.user.email).toBe(user.email);
  });
});
