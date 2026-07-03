import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';

const REFRESH_PREFIX = 'refresh:';

// Convert "7d" / "15m" style strings to seconds for Redis TTL.
function ttlToSeconds(exp) {
  const match = /^(\d+)([smhd])$/.exec(exp);
  if (!match) return 60 * 60 * 24 * 7;
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return value * multipliers[unit];
}

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpiresIn,
  });
}

export function signRefreshToken(user) {
  // jti lets us track/revoke individual refresh tokens in Redis.
  const jti = crypto.randomUUID();
  const token = jwt.sign({ sub: user.id, jti }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpiresIn,
  });
  return { token, jti };
}

export async function persistRefreshToken(userId, jti) {
  const ttl = ttlToSeconds(env.jwt.refreshExpiresIn);
  await redis.set(`${REFRESH_PREFIX}${jti}`, userId, 'EX', ttl);
}

export async function isRefreshTokenValid(jti, userId) {
  const stored = await redis.get(`${REFRESH_PREFIX}${jti}`);
  return stored === userId;
}

export async function revokeRefreshToken(jti) {
  await redis.del(`${REFRESH_PREFIX}${jti}`);
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.accessSecret);
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.jwt.refreshSecret);
}

// Issues a fresh access+refresh pair and stores the refresh jti.
export async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const { token: refreshToken, jti } = signRefreshToken(user);
  await persistRefreshToken(user.id, jti);
  return { accessToken, refreshToken };
}
