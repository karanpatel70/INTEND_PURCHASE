import { Router } from 'express';
import { prisma, toId } from '../config/prisma.js';
import { wrap, HttpError } from '../middleware/errorHandler.js';
import { requireLogin } from '../middleware/auth.js';
import { checkPassword } from '../services/authService.js';
import { orderView } from '../services/indentView.js';
import { addHistory } from '../services/workflowEngine.js';
import { sendTemplate, link } from '../services/emailService.js';
import { dstr } from '../../../shared/utils.js';
import { releaseIndent } from '../services/budgetService.js';
import { getSetting, savePoHeader } from '../services/settingsService.js';


//   GET  /api/orders              Purchase staff see all, an indenter sees only the orders of their own indents
//   POST /api/orders/:id/extend   { newDate, reason, password }   :id is the INDENT id (same as the frontend)
//   POST /api/orders/:id/deliver  { remarks, password }
//   POST /api/orders/:id/cancel   { reason, password }
// extend / deliver: Purchase staff, or the indenter of that order. cancel: Purchase staff only.
// Everyone must type their password again.
//   GET /api/orders/header   the saved PO letter header (to fill a new PO form)
//   PUT /api/orders/header   save it (Admin or Purchase)
const router = Router();
const day = (d) => new Date(d).toISOString().slice(0, 10);
const isPurchase = (u) => u.tiers.some((t) => t[0] === 'p');

// the PO letter header: read by anyone signed in (to fill a PO form), saved by the Admin or Purchase
router.get('/header', requireLogin, wrap(async (req, res) => res.json(await getSetting('poHeader'))));
router.put('/header', requireLogin, wrap(async (req, res) => {
  if (!isPurchase(req.user) && !req.user.tiers.includes('admin')) throw new HttpError(403, 'Only the Admin or the Purchase section can change the PO header.');
  try {
    res.json(await savePoHeader(req.body || {}));
  } catch (e) {
    throw new HttpError(400, e.message);
  }
}));

router.get('/', requireLogin, wrap(async (req, res) => {
  const orders = await prisma.purchaseOrder.findMany({ orderBy: { id: 'desc' } });
  const indents = await prisma.indent.findMany({ where: { id: { in: orders.map((o) => o.indentId) } } });
  const rows = [];
  for (const o of orders) {
    const i = indents.find((x) => x.id === o.indentId);
    if (!i) continue;
    if (!isPurchase(req.user) && String(i.createdById) !== req.user.id) continue;
    rows.push({
      id: String(i.id), no: i.number, title: (i.data.indenter || {}).title || '', po: o.poNumber, stage: i.stage,
      vendor: o.vendor, date: day(o.orderDate), byDate: day(o.dueDate), order: orderView(o),
    });
  }
  res.json(rows);
}));

// shared steps of the three actions: who may do it, password again, the order must still be open
async function openOrder(req, { indenterToo = false } = {}) {
  const order = await prisma.purchaseOrder.findUnique({ where: { indentId: toId(req.params.id) } });
  if (!order) throw new HttpError(404, 'Order not found');
  const indent = await prisma.indent.findUnique({ where: { id: order.indentId } });
  const mine = String(indent.createdById) === String(req.user.id);
  if (!isPurchase(req.user) && !(indenterToo && mine)) {
    throw new HttpError(403, indenterToo ? 'Only the Purchase section or the indenter of this order can do this.' : 'Only the Purchase section can do this.');
  }
  const row = await prisma.user.findUnique({ where: { id: Number(req.user.id) } });
  if (!(await checkPassword(req.body.password || '', row.passwordHash))) throw new HttpError(401, 'Wrong password.');
  if (order.status !== 'open') throw new HttpError(400, 'This order is already closed.');
  return { order, indent };
}

// type = po_extended | po_delivered | po_cancelled: the mail the indenter gets
async function save(order, indent, req, { status, due, patch, text, kind, remark, type }) {
  const data = { ...(order.data || { ext: [] }), ...patch };
  await prisma.purchaseOrder.update({ where: { id: order.id }, data: { status: status || order.status, dueDate: due || order.dueDate, data } });
  await addHistory(prisma, { indentId: indent.id, actorId: req.user.id, action: 'order', fromStage: 'DONE', toStage: 'DONE', kind, text, remark });
  // the indenter gets the mail; when the indenter did it, the Purchase staff who signed the PO get it instead
  const owner = await prisma.user.findUnique({ where: { id: indent.createdById } });
  let to = owner && String(owner.id) !== String(req.user.id) ? [owner] : [];
  if (owner && String(owner.id) === String(req.user.id)) {
    const s = ((indent.data && indent.data._meta && indent.data._meta.signs) || {}).po || {};
    const ids = ['p_top', 'p_mid', 'p_low'].map((k) => s[k] && s[k].pid).filter(Boolean).map(Number);
    to = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } } }) : await prisma.user.findMany({ where: { role: 'pur_top', status: 'active' } });
  }
  for (const p of to) {
    await sendTemplate(p.email, type, {
      name: p.name, indentNo: indent.number, po: order.poNumber, by: req.user.name, remark: remark || '',
      dueDate: dstr(new Date(due || order.dueDate).toISOString()), link: link('/orders'),
    });
  }
}

router.post('/:id/extend', requireLogin, wrap(async (req, res) => {
  const { order, indent } = await openOrder(req, { indenterToo: true });
  const { newDate, reason } = req.body;
  if (!newDate || !reason) throw new HttpError(400, 'Give the new date and the reason.');
  if (new Date(newDate) <= new Date(order.dueDate)) throw new HttpError(400, 'The new date must be after the current delivery date.');
  const ext = [...((order.data || {}).ext || []), { from: day(order.dueDate), to: newDate, reason, by: req.user.id, t: new Date().toISOString() }];
  await save(order, indent, req, { due: new Date(newDate), patch: { ext }, kind: 'y', text: `Extended the delivery of ${order.poNumber} to ${newDate}`, remark: reason, type: 'po_extended' });
  res.json({ ok: true });
}));

router.post('/:id/deliver', requireLogin, wrap(async (req, res) => {
  const { order, indent } = await openOrder(req, { indenterToo: true });
  await save(order, indent, req, { status: 'delivered', patch: { deliveredOn: day(new Date()) }, kind: 'g', text: 'Marked the order as delivered', remark: req.body.remarks, type: 'po_delivered' });
  res.json({ ok: true });
}));

router.post('/:id/cancel', requireLogin, wrap(async (req, res) => {
  const { order, indent } = await openOrder(req);
  if (!req.body.reason) throw new HttpError(400, 'Give a reason for cancelling.');
  const cancel = { reason: req.body.reason, by: req.user.id, t: new Date().toISOString() };
  await save(order, indent, req, { status: 'cancelled', patch: { cancel }, kind: 'r', text: `Cancelled purchase order ${order.poNumber}`, remark: req.body.reason, type: 'po_cancelled' });
  await releaseIndent(prisma, indent.id, req.user.id, `Purchase order ${order.poNumber} cancelled`); // the money goes back to the budget
  res.json({ ok: true });
}));

export default router;
