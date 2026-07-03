import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { createList, updateList, deleteList } from '../controllers/list.controller.js';
import { createListSchema, updateListSchema } from '../validators/board.validators.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(createListSchema), asyncHandler(createList));
router.patch('/:id', validate(updateListSchema), asyncHandler(updateList));
router.delete('/:id', asyncHandler(deleteList));

export default router;
