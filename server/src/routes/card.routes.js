import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import {
  createCard,
  updateCard,
  moveCard,
  deleteCard,
} from '../controllers/card.controller.js';
import {
  createCardSchema,
  updateCardSchema,
  moveCardSchema,
} from '../validators/board.validators.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(createCardSchema), asyncHandler(createCard));
router.patch('/:id', validate(updateCardSchema), asyncHandler(updateCard));
router.patch('/:id/move', validate(moveCardSchema), asyncHandler(moveCard));
router.delete('/:id', asyncHandler(deleteCard));

export default router;
