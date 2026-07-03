import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { ApiError } from '../utils/ApiError.js';

const STATE_PREFIX = 'oauth:state:';
const STATE_TTL_SECONDS = 600; // 10 minutes

// Provider definitions. Each knows how to build its authorize URL, exchange a
// code for an access token, and fetch a normalized user profile.
const PROVIDERS = {
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    config: () => env.oauth.google,
    async fetchProfile(accessToken) {
      const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw ApiError.badRequest('Failed to fetch Google profile');
      const p = await res.json();
      return {
        providerId: p.sub,
        email: p.email,
        name: p.name || p.email,
        avatarUrl: p.picture ?? null,
      };
    },
  },
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    config: () => env.oauth.github,
    async fetchProfile(accessToken) {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'collab-task-board',
      };
      const userRes = await fetch('https://api.github.com/user', { headers });
      if (!userRes.ok) throw ApiError.badRequest('Failed to fetch GitHub profile');
      const u = await userRes.json();

      // GitHub may not expose a public email; fetch the primary verified one.
      let email = u.email;
      if (!email) {
        const emailRes = await fetch('https://api.github.com/user/emails', { headers });
        if (emailRes.ok) {
          const emails = await emailRes.json();
          email = (emails.find((e) => e.primary && e.verified) ?? emails[0])?.email;
        }
      }
      if (!email) throw ApiError.badRequest('GitHub account has no accessible email');

      return {
        providerId: String(u.id),
        email,
        name: u.name || u.login,
        avatarUrl: u.avatar_url ?? null,
      };
    },
  },
};

export function getProvider(name) {
  const provider = PROVIDERS[name];
  if (!provider) throw ApiError.notFound(`Unknown OAuth provider: ${name}`);
  return provider;
}

export function isProviderConfigured(name) {
  const p = PROVIDERS[name];
  if (!p) return false;
  const { clientId, clientSecret } = p.config();
  return Boolean(clientId && clientSecret);
}

export function configuredProviders() {
  return Object.keys(PROVIDERS).filter(isProviderConfigured);
}

function redirectUri(name) {
  return `${env.serverUrl}/api/auth/oauth/${name}/callback`;
}

// Create a random state, remember it in Redis (bound to the provider) for CSRF
// protection, and return the provider's authorize URL to redirect the user to.
export async function buildAuthorizeUrl(name) {
  const provider = getProvider(name);
  if (!isProviderConfigured(name)) {
    throw ApiError.badRequest(`${name} sign-in is not configured on the server`);
  }
  const { clientId } = provider.config();
  const state = crypto.randomBytes(16).toString('hex');
  await redis.set(`${STATE_PREFIX}${state}`, name, 'EX', STATE_TTL_SECONDS);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(name),
    response_type: 'code',
    scope: provider.scope,
    state,
  });
  return `${provider.authorizeUrl}?${params.toString()}`;
}

export async function consumeState(state) {
  if (!state) return null;
  const key = `${STATE_PREFIX}${state}`;
  const provider = await redis.get(key);
  if (provider) await redis.del(key);
  return provider;
}

// Exchange the authorization code for an access token.
async function exchangeCode(name, code) {
  const provider = getProvider(name);
  const { clientId, clientSecret } = provider.config();
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri(name),
  });

  const res = await fetch(provider.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  if (!res.ok) throw ApiError.badRequest('OAuth token exchange failed');
  const data = await res.json();
  if (!data.access_token) throw ApiError.badRequest('OAuth provider returned no access token');
  return data.access_token;
}

// Full server-side handshake: code -> access token -> normalized profile.
export async function fetchProfileForCode(name, code) {
  const provider = getProvider(name);
  const accessToken = await exchangeCode(name, code);
  const profile = await provider.fetchProfile(accessToken);
  return { ...profile, provider: name };
}
