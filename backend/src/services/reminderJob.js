// Owner: Sujeet. node-cron job, runs every day at 9:00.
//  1. An indent that has waited N+ days with someone: email that person.
//  2. A purchase order that is overdue, or due within N days: email the indenter.
// Every email is saved in the Reminder table, so nobody gets the same reminder more than once every N days.
// The Admin sets the numbers of days in the Control panel (Setting "reminders", see settingsService.js).
import cron from 'node-cron';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { sendTemplate, link } from './emailService.js';
import { dstr } from '../../../shared/utils.js';
import { getSetting } from './settingsService.js';

const DAY = 24 * 60 * 60 * 1000;

// did we already send this kind of reminder in the last "repeat" days?
async function alreadySent(where, repeatDays) {
  return prisma.reminder.findFirst({ where: { ...where, sentAt: { gte: new Date(Date.now() - repeatDays * DAY) } } });
}

export async function runReminders() {
  const now = new Date();
  const { firstAfterDays, repeatDays, poDueDays } = await getSetting('reminders');
  let sent = 0;

  // 1. indents that wait too long
  const waiting = await prisma.indent.findMany({
    where: { stage: { notIn: ['DRAFT', 'RETURNED', 'DONE', 'REJECTED', 'CANCELLED'] }, holderId: { not: null }, updatedAt: { lte: new Date(now - firstAfterDays * DAY) } },
  });
  for (const i of waiting) {
    if (await alreadySent({ indentId: i.id, kind: 'pending_action' }, repeatDays)) continue;
    const holder = await prisma.user.findUnique({ where: { id: i.holderId } });
    if (!holder) continue;
    const days = Math.floor((now - i.updatedAt) / DAY);
    await sendTemplate(holder.email, 'reminder_pending', { name: holder.name, indentNo: i.number, title: (i.data.indenter || {}).title || '', days, link: link('/indents/' + i.id) });
    await prisma.reminder.create({ data: { userId: holder.id, indentId: i.id, kind: 'pending_action', sendAt: now, sentAt: now } });
    sent += 1;
  }

  // 2. purchase orders that are late or almost due
  const orders = await prisma.purchaseOrder.findMany({ where: { status: 'open', dueDate: { lte: new Date(now.getTime() + poDueDays * DAY) } } });
  for (const o of orders) {
    if (await alreadySent({ orderId: o.id, kind: 'po_due' }, repeatDays)) continue;
    const indent = await prisma.indent.findUnique({ where: { id: o.indentId } });
    const owner = indent && (await prisma.user.findUnique({ where: { id: indent.createdById } }));
    if (!owner) continue;
    const late = o.dueDate < now;
    await sendTemplate(owner.email, late ? 'po_overdue' : 'po_due_soon',
      { name: owner.name, indentNo: indent.number, po: o.poNumber, dueDate: dstr(o.dueDate.toISOString()), link: link('/orders') });
    await prisma.reminder.create({ data: { userId: owner.id, indentId: indent.id, orderId: o.id, kind: 'po_due', sendAt: now, sentAt: now } });
    sent += 1;
  }
  console.log(`Reminder job finished: ${sent} email(s).`);
  return { sent };
}

export function startReminderJob() {
  if (!env.cronEnabled) return console.log('Reminder job is switched off (CRON_ENABLED=false).');
  cron.schedule('0 9 * * *', () => runReminders().catch((e) => console.error('Reminder job failed:', e.message)));
  console.log('Reminder job scheduled for 9:00 every day.');
}
