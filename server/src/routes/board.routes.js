import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import {
  listBoards,
  getBoard,
  createBoard,
  updateBoard,
  deleteBoard,
  inviteMember,
  updateMember,
  removeMember,
  getActivity,
} from '../controllers/board.controller.js';
import {
  createBoardSchema,
  updateBoardSchema,
  inviteMemberSchema,
  updateMemberSchema,
} from '../validators/board.validators.js';

const router = Router();

router.use(requireAuth);

router.get('/', asyncHandler(listBoards));
router.post('/', validate(createBoardSchema), asyncHandler(createBoard));
router.get('/:id', asyncHandler(getBoard));
router.patch('/:id', validate(updateBoardSchema), asyncHandler(updateBoard));
router.delete('/:id', asyncHandler(deleteBoard));

router.get('/:id/activity', asyncHandler(getActivity));

router.post('/:id/members', validate(inviteMemberSchema), asyncHandler(inviteMember));
router.patch('/:id/members/:userId', validate(updateMemberSchema), asyncHandler(updateMember));
router.delete('/:id/members/:userId', asyncHandler(removeMember));

export default router;
