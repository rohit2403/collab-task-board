import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { issueTokens } from '../utils/tokens.js';
import {
  buildAuthorizeUrl,
  consumeState,
  fetchProfileForCode,
  configuredProviders,
} from '../services/oauth.service.js';

// GET /api/auth/providers — lets the SPA know which social buttons to show.
export async function listProviders(_req, res) {
  res.json({ providers: configuredProviders() });
}

// GET /api/auth/oauth/:provider — redirect the browser to the provider.
export async function startOAuth(req, res) {
  const url = await buildAuthorizeUrl(req.params.provider);
  res.redirect(url);
}

// Redirect back to the SPA, passing tokens (or an error) via the URL hash.
// Using the hash keeps tokens out of server logs and the Referer header.
function redirectToClient(res, params) {
  const hash = new URLSearchParams(params).toString();
  res.redirect(`${env.oauthSuccessRedirect}#${hash}`);
}

// GET /api/auth/oauth/:provider/callback — the provider redirects here.
export async function oauthCallback(req, res) {
  const { provider } = req.params;
  const { code, state, error } = req.query;

  if (error) return redirectToClient(res, { error: String(error) });
  if (!code || !state) return redirectToClient(res, { error: 'missing_code_or_state' });

  // Validate the state we stored before redirecting (CSRF protection).
  const expectedProvider = await consumeState(String(state));
  if (expectedProvider !== provider) {
    return redirectToClient(res, { error: 'invalid_state' });
  }

  try {
    const profile = await fetchProfileForCode(provider, String(code));

    // Link by email: reuse an existing account if the email already exists,
    // otherwise create a new social account.
    const existing = await prisma.user.findUnique({ where: { email: profile.email } });
    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            provider: existing.provider ?? profile.provider,
            providerId: existing.providerId ?? profile.providerId,
            avatarUrl: existing.avatarUrl ?? profile.avatarUrl,
          },
        })
      : await prisma.user.create({
          data: {
            email: profile.email,
            name: profile.name,
            avatarUrl: profile.avatarUrl,
            provider: profile.provider,
            providerId: profile.providerId,
          },
        });

    const tokens = await issueTokens(user);
    return redirectToClient(res, tokens);
  } catch (err) {
    return redirectToClient(res, { error: err.message ?? 'oauth_failed' });
  }
}
