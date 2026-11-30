import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { toId } from '../config/prisma.js';
import { wrap, HttpError } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { requireLogin } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { listApiUsers, roleFromKey, statusFromApi, departmentId, giveFirstPassword, tellDeclined, newPassword, checkPassword, isCollegeEmail } from '../services/authService.js';
import { deleteUser } from '../services/userDelete.js';
import { listCurrentLimits, addLimit } from '../services/limitService.js';
import { logAction } from '../services/workflowEngine.js';
import { getSetting, saveReminderSettings } from '../services/settingsService.js';
import { MAIL_TYPES, SAMPLE, templates, saveTemplate, resetTemplate, renderTemplate } from '../services/emailService.js';

//   GET  /api/admin/users          every user (also the ones waiting for approval)
//   PUT  /api/admin/users/:id      { status, role, dept, desig }   authorise, block, decline, change role
//   PUT  /api/admin/users/new      { name, email, dept, role }     the Admin creates a user directly
//   GET  /api/admin/limits         the limit in force now, per form and rule (any signed-in user may read it)
//   POST /api/admin/limits         { formCode, rule, amount, reason, effectiveFrom }  adds a NEW row, never edits
//   GET  /api/admin/settings/reminders   { firstAfterDays, repeatDays, poDueDays }
//   PUT  /api/admin/settings/reminders   same body; whole days from 1 to 60
//   GET    /api/admin/mails          every mail type: { type, label, to, vars, subject, body, edited, defaults }
//   PUT    /api/admin/mails/:type    { subject, body }   the Admin's own text for that mail
//   DELETE /api/admin/mails/:type    back to the default text
//   POST   /api/admin/mails/preview  { subject, body }   the mail with example values: { subject, html }
//   POST   /api/admin/lists        { list, value }       add a dropdown value
//   DELETE /api/admin/lists/:list/:value                 remove one
const router = Router();
const admin = [requireLogin, requireRole('admin')];

router.get('/users', ...admin, wrap(async (req, res) => res.json(await listApiUsers())));

router.put('/users/:id', ...admin, wrap(async (req, res) => {
  const { status, role, dept, desig, name, email } = req.body;

  // the Admin creates a user directly (active at once, first password is emailed)
  if (req.params.id === 'new') {
    if (!name || !email) throw new HttpError(400, 'Fill in the name and the email.');
    const mail = email.includes('@') ? email.toLowerCase() : email.toLowerCase() + '@iitrpr.ac.in';
    if (!isCollegeEmail(mail)) throw new HttpError(400, 'Only @iitrpr.ac.in emails can be added.');
    if (await prisma.user.findUnique({ where: { email: mail } })) throw new HttpError(409, 'This email is already registered.');
    const row = await prisma.user.create({
      data: { name, email: mail, role: roleFromKey(role), designation: desig || null, departmentId: await departmentId(prisma, dept), status: 'active', passwordHash: null },
    });
    await giveFirstPassword(row);
    await logAction(req.user.id, 'user_created', mail, null, { role });
    return res.json({ ok: true });
  }

  const row = await prisma.user.findUnique({ where: { id: toId(req.params.id) } });
  if (!row) throw new HttpError(404, 'User not found');
  const change = {};
  if (status) change.status = statusFromApi(status);
  if (role) change.role = roleFromKey(role);
  if (desig !== undefined) change.designation = desig || null;
  if (dept !== undefined) change.departmentId = await departmentId(prisma, dept);
  if (row.id === Number(req.user.id) && change.status && change.status !== 'active') throw new HttpError(400, 'You cannot block yourself.');
  const saved = await prisma.user.update({ where: { id: row.id }, data: change });
  if (row.status !== 'active' && saved.status === 'active') await giveFirstPassword(saved);
  if (row.status === 'pending' && saved.status === 'blocked') await tellDeclined(saved);
  await logAction(req.user.id, 'user_changed', row.email, { status: row.status, role: row.role }, change);
  res.json({ ok: true });
}));

router.get('/limits', requireLogin, wrap(async (req, res) => res.json(await listCurrentLimits())));

const limitSchema = z.object({
  formCode: z.string().min(1), rule: z.string().min(1), amount: z.number().positive('Enter an amount above zero.'),
  reason: z.string().optional(), effectiveFrom: z.string().optional(),
});
router.post('/limits', ...admin, validate(limitSchema), wrap(async (req, res) => {
  await addLimit(req.body, req.user.id);
  await logAction(req.user.id, 'limit_added', req.body.formCode + ' / ' + req.body.rule, null, req.body);
  res.json({ ok: true });
}));

// a new password for a user: emailed, or (backup when email fails) typed by the Admin
router.put('/users/:id/password', ...admin, wrap(async (req, res) => {
  const row = await prisma.user.findUnique({ where: { id: toId(req.params.id) } });
  if (!row) throw new HttpError(404, 'User not found');
  const out = await newPassword(row, req.body && req.body.password);
  await logAction(req.user.id, 'password_reset', row.email, null, { byHand: !!out.set });
  res.json(out);
}));

// delete a user and all their records (the Admin confirms with their password)
router.delete('/users/:id', ...admin, wrap(async (req, res) => {
  const me = await prisma.user.findUnique({ where: { id: toId(req.user.id) } });
  if (!me || !(await checkPassword(String(req.body?.password || ''), me.passwordHash))) throw new HttpError(401, 'Wrong password.');
  res.json(await deleteUser(req.params.id, req.user));
}));

// the emails the system sends
router.get('/mails', ...admin, wrap(async (req, res) => {
  const all = await templates();
  res.json(Object.entries(all).map(([type, t]) => ({
    type, label: t.label, to: t.to, vars: t.vars, subject: t.subject, body: t.body, edited: t.edited,
    defaults: { subject: MAIL_TYPES[type].subject, body: MAIL_TYPES[type].body },
  })));
}));
router.post('/mails/preview', ...admin, wrap(async (req, res) => {
  const [subject, html] = renderTemplate({ subject: String(req.body.subject || ''), body: String(req.body.body || '') }, SAMPLE);
  res.json({ subject, html });
}));
router.put('/mails/:type', ...admin, wrap(async (req, res) => {
  try {
    await saveTemplate(req.params.type, req.body || {});
  } catch (e) {
    throw new HttpError(400, e.message);
  }
  await logAction(req.user.id, 'mail_changed', req.params.type, null, req.body);
  res.json({ ok: true });
}));
router.delete('/mails/:type', ...admin, wrap(async (req, res) => {
  await resetTemplate(req.params.type);
  await logAction(req.user.id, 'mail_reset', req.params.type, null, null);
  res.json({ ok: true });
}));

// reminder timings (days)
router.get('/settings/reminders', ...admin, wrap(async (req, res) => res.json(await getSetting('reminders'))));
router.put('/settings/reminders', ...admin, wrap(async (req, res) => {
  const before = await getSetting('reminders');
  let saved;
  try {
    saved = await saveReminderSettings(req.body || {});
  } catch (e) {
    throw new HttpError(400, e.message);
  }
  await logAction(req.user.id, 'reminders_changed', 'reminders', before, saved);
  res.json(saved);
}));

router.post('/lists', ...admin, wrap(async (req, res) => {
  const { list, value } = req.body;
  if (!list || !value) throw new HttpError(400, 'Give the list and the value.');
  const found = await prisma.listItem.findFirst({ where: { list, value } });
  if (!found) await prisma.listItem.create({ data: { list, value } });
  res.json({ ok: true });
}));

router.delete('/lists/:list/:value', ...admin, wrap(async (req, res) => {
  await prisma.listItem.deleteMany({ where: { list: req.params.list, value: req.params.value } });
  res.json({ ok: true });
}));

export default router;
