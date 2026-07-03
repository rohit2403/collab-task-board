import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import {
  register,
  login,
  refresh,
  logout,
  me,
} from '../controllers/auth.controller.js';
import {
  listProviders,
  startOAuth,
  oauthCallback,
} from '../controllers/oauth.controller.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
} from '../validators/auth.validators.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(register));
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(login));
router.post('/refresh', validate(refreshSchema), asyncHandler(refresh));
router.post('/logout', validate(refreshSchema), asyncHandler(logout));
router.get('/me', requireAuth, asyncHandler(me));

// ---- Social login (OAuth 2.0) ----
router.get('/providers', asyncHandler(listProviders));
router.get('/oauth/:provider', asyncHandler(startOAuth));
router.get('/oauth/:provider/callback', asyncHandler(oauthCallback));

export default router;
