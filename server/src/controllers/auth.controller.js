import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import {
  issueTokens,
  verifyRefreshToken,
  isRefreshTokenValid,
  revokeRefreshToken,
  persistRefreshToken,
  signAccessToken,
  signRefreshToken,
} from '../utils/tokens.js';

const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  avatarUrl: u.avatarUrl ?? null,
  provider: u.provider ?? null,
  createdAt: u.createdAt,
});

export async function register(req, res) {
  const { email, password, name } = req.body;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw ApiError.conflict('Email is already registered');

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { email, passwordHash, name },
  });

  const tokens = await issueTokens(user);
  res.status(201).json({ user: publicUser(user), ...tokens });
}

export async function login(req, res) {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { email } });
  // Constant-ish response to avoid leaking which part failed.
  if (!user) throw ApiError.unauthorized('Invalid email or password');

  // OAuth-only account (no local password set).
  if (!user.passwordHash) {
    throw ApiError.badRequest(
      `This account uses ${user.provider ?? 'social'} sign-in. Continue with ${user.provider ?? 'your provider'} instead.`
    );
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw ApiError.unauthorized('Invalid email or password');

  const tokens = await issueTokens(user);
  res.json({ user: publicUser(user), ...tokens });
}

// Rotates refresh tokens: old jti is revoked, a fresh pair is issued.
export async function refresh(req, res) {
  const { refreshToken } = req.body;

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const valid = await isRefreshTokenValid(payload.jti, payload.sub);
  if (!valid) throw ApiError.unauthorized('Refresh token has been revoked');

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw ApiError.unauthorized('User no longer exists');

  // Rotate.
  await revokeRefreshToken(payload.jti);
  const accessToken = signAccessToken(user);
  const { token: newRefresh, jti } = signRefreshToken(user);
  await persistRefreshToken(user.id, jti);

  res.json({ accessToken, refreshToken: newRefresh });
}

export async function logout(req, res) {
  const { refreshToken } = req.body;
  try {
    const payload = verifyRefreshToken(refreshToken);
    await revokeRefreshToken(payload.jti);
  } catch {
    // Ignore — logging out with an invalid token is a no-op.
  }
  res.status(204).send();
}

export async function me(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw ApiError.notFound('User not found');
  res.json({ user: publicUser(user) });
}
