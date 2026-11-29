import { Router } from 'express';
import { prisma, toId } from '../config/prisma.js';
import { wrap, HttpError } from '../middleware/errorHandler.js';
import { requireLogin } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { checkPassword } from '../services/authService.js';
import { logAction } from '../services/workflowEngine.js';
import { listBudgets, budgetFor, editBudget, addHead, history } from '../services/budgetService.js';

//   GET  /api/budgets                    (Admin, Accounts) every budget head: sanctioned, booked, available
//   GET  /api/budgets/lookup?head=...    (anyone signed in) the numbers of one head, to fill the forms ({} if none)
//   GET  /api/budgets/:id/history        (Admin, Accounts) every change, newest first
//   PUT  /api/budgets/edit               (Admin, Accounts) { head, sanctioned, available, note, password }  either amount may be left out
//   POST /api/budgets/heads              (Admin) { head, department }   a new budget head with its department
const router = Router();
const staff = [requireLogin, requireRole('admin', 'a_top', 'a_mid', 'a_low')];

async function needPassword(req) {
  const me = await prisma.user.findUnique({ where: { id: toId(req.user.id) } });
  if (!me || !(await checkPassword(String(req.body?.password || ''), me.passwordHash))) throw new HttpError(401, 'Wrong password.');
}

router.get('/', ...staff, wrap(async (req, res) => res.json(await listBudgets())));

router.get('/lookup', requireLogin, wrap(async (req, res) => res.json((await budgetFor(String(req.query.head || ''))) || {})));

router.get('/:id/history', ...staff, wrap(async (req, res) => res.json(await history(req.params.id))));

router.put('/edit', ...staff, wrap(async (req, res) => {
  await needPassword(req);
  const before = await budgetFor(req.body.head);
  const saved = await editBudget(req.body, req.user.id);
  await logAction(req.user.id, 'budget_changed', req.body.head,
    before && { sanctioned: before.sanctioned, available: before.available }, { sanctioned: saved.sanctioned, available: saved.available });
  res.json(saved);
}));

router.post('/heads', requireLogin, requireRole('admin'), wrap(async (req, res) => {
  const saved = await addHead(req.body);
  await logAction(req.user.id, 'budget_head_added', saved.head, null, { department: saved.department });
  res.json(saved);
}));

export default router;
