import { prisma } from '../config/prisma.js';
import { HttpError } from '../middleware/errorHandler.js';
import { inr } from '../../../shared/utils.js';

// Budgets, one per budget head (the "Budget head" dropdown).
//   sanctioned  set by the Admin or Accounts (null = not set yet: nothing is filled in automatically)
//   booked      money taken by indents: Accounts AR/DR/JR approving the Accounts section books it
//   available   sanctioned - booked + adjustments (Admin/Accounts may correct the available amount directly)
// Every change is a BudgetEntry row, so the history can be shown.

const num = (v) => (v === null || v === undefined ? null : Number(v));

// Each budget head has a Budget row. Heads added before budgets existed get one here, and their department
// is guessed from the name: "Departmental grant, CSE" -> CSE. Others are institute-wide (no department).
async function ensureBudgets(db = prisma) {
  const heads = await db.listItem.findMany({ where: { list: 'budgetHead' } });
  const have = new Set((await db.budget.findMany({ select: { head: true } })).map((b) => b.head));
  const depts = await db.listItem.findMany({ where: { list: 'department' } });
  for (const h of heads.filter((x) => !have.has(x.value))) {
    const tail = h.value.split(',').pop().trim();
    const dept = h.value.includes(',') ? depts.find((d) => d.value === tail) : null;
    await db.budget.create({ data: { head: h.value, departmentId: dept ? dept.id : null } });
  }
}

// money booked now and the corrections of "available", per budget: { budgetId: { booked, adjusted } }
async function bookedByBudget(db = prisma) {
  const rows = await db.budgetEntry.groupBy({ by: ['budgetId', 'kind'], where: { kind: { in: ['booked', 'released', 'adjust'] } }, _sum: { amount: true } });
  const out = {};
  for (const r of rows) {
    const o = (out[r.budgetId] ||= { booked: 0, adjusted: 0 });
    const v = Number(r._sum.amount || 0);
    if (r.kind === 'adjust') o.adjusted += v;
    else o.booked += r.kind === 'booked' ? v : -v;
  }
  return out;
}

const view = (b, m = { booked: 0, adjusted: 0 }) => {
  const s = num(b.sanctioned);
  return {
    id: b.id, head: b.head, department: b.department ? b.department.value : '', sanctioned: s,
    booked: m.booked, available: s === null ? null : s - m.booked + m.adjusted, updatedAt: b.updatedAt,
  };
};

// every budget head that is still in the dropdown, with its numbers
export async function listBudgets() {
  await ensureBudgets();
  const heads = new Set((await prisma.listItem.findMany({ where: { list: 'budgetHead' } })).map((h) => h.value));
  const rows = await prisma.budget.findMany({ include: { department: true }, orderBy: { head: 'asc' } });
  const booked = await bookedByBudget();
  return rows.filter((b) => heads.has(b.head)).map((b) => view(b, booked[b.id]));
}

// the numbers of one head (used to fill the forms); null when the head has no budget row
export async function budgetFor(head, db = prisma) {
  if (!head) return null;
  await ensureBudgets(db);
  const b = await db.budget.findUnique({ where: { head }, include: { department: true } });
  if (!b) return null;
  return view(b, (await bookedByBudget(db))[b.id]);
}

// Change the sanctioned amount and/or the available amount of one head. A new available amount is saved
// as an adjustment (available = sanctioned - booked + adjustments), so the history shows it.
export async function editBudget({ head, sanctioned, available, note }, actorId) {
  await ensureBudgets();
  const b = await prisma.budget.findUnique({ where: { head } });
  if (!b) throw new HttpError(404, 'Unknown budget head.');
  const before = await budgetFor(head);
  const hasS = sanctioned !== undefined && sanctioned !== null && sanctioned !== '';
  const hasA = available !== undefined && available !== null && available !== '';
  if (hasS && !(Number(sanctioned) >= 0)) throw new HttpError(400, 'Enter the sanctioned amount (0 or more).');
  if (hasA && Number.isNaN(Number(available))) throw new HttpError(400, 'Enter the available amount.');
  if (hasA && !hasS && before.sanctioned === null) throw new HttpError(400, 'Set the sanctioned amount first.');
  await prisma.$transaction(async (tx) => {
    let availableNow = before.available;
    if (hasS && Number(sanctioned) !== before.sanctioned) {
      const value = Number(sanctioned);
      await tx.budget.update({ where: { id: b.id }, data: { sanctioned: value } });
      await tx.budgetEntry.create({
        data: { budgetId: b.id, kind: 'sanction', amount: value, actorId: Number(actorId),
          note: [before.sanctioned === null ? '' : `was ${inr(before.sanctioned)}`, note || ''].filter(Boolean).join(' · ') || null },
      });
      availableNow = (availableNow ?? 0) + value - (before.sanctioned ?? 0);
    }
    const delta = hasA ? Number(available) - (availableNow ?? 0) : 0;
    if (Math.abs(delta) > 0.004) {
      await tx.budgetEntry.create({
        data: { budgetId: b.id, kind: 'adjust', amount: delta, actorId: Number(actorId),
          note: [`available set to ${inr(Number(available))} (was ${inr(availableNow ?? 0)})`, note || ''].filter(Boolean).join(' · ') },
      });
    }
  });
  return budgetFor(head);
}

// a new budget head for the dropdown, with its department (empty = institute-wide)
export async function addHead({ head, department }) {
  const name = String(head || '').trim();
  if (!name) throw new HttpError(400, 'Give the name of the budget head.');
  const dept = department ? await prisma.listItem.findFirst({ where: { list: 'department', value: department } }) : null;
  if (department && !dept) throw new HttpError(400, 'Unknown department.');
  if (!(await prisma.listItem.findFirst({ where: { list: 'budgetHead', value: name } }))) {
    await prisma.listItem.create({ data: { list: 'budgetHead', value: name } });
  }
  await prisma.budget.upsert({ where: { head: name }, update: { departmentId: dept ? dept.id : null }, create: { head: name, departmentId: dept ? dept.id : null } });
  return budgetFor(name);
}

export async function history(budgetId) {
  const entries = await prisma.budgetEntry.findMany({ where: { budgetId: Number(budgetId) }, orderBy: { id: 'desc' } });
  const people = await prisma.user.findMany({ where: { id: { in: entries.map((e) => e.actorId).filter(Boolean) } } });
  const indents = await prisma.indent.findMany({ where: { id: { in: entries.map((e) => e.indentId).filter(Boolean) } } });
  return entries.map((e) => ({
    id: e.id, kind: e.kind, amount: Number(e.amount), note: e.note || '', at: e.at,
    by: people.find((p) => p.id === e.actorId)?.name || '',
    indent: indents.find((i) => i.id === e.indentId)?.number || (e.indentId ? `#${e.indentId} (deleted)` : ''),
  }));
}

// ---------- used by the workflow (inside its transaction) ----------
// money this indent holds now, per budget
async function heldBy(db, indentId) {
  const rows = await db.budgetEntry.findMany({ where: { indentId: Number(indentId), kind: { in: ['booked', 'released'] } } });
  const out = {};
  for (const r of rows) out[r.budgetId] = (out[r.budgetId] || 0) + (r.kind === 'booked' ? 1 : -1) * Number(r.amount);
  return out;
}

// Gives back whatever the indent holds (cancelled, rejected, deleted, sent back before Accounts ...).
export async function releaseIndent(db, indentId, actorId, why) {
  const held = await heldBy(db, indentId);
  for (const [budgetId, amount] of Object.entries(held)) {
    if (amount > 0.004) {
      await db.budgetEntry.create({ data: { budgetId: Number(budgetId), kind: 'released', amount, indentId: Number(indentId), actorId: actorId ? Number(actorId) : null, note: why } });
    }
  }
}

// Accounts approved: the indent takes "amount" from its budget head (anything it held before is given back first).
export async function bookIndent(db, indentId, head, amount, actorId) {
  const value = Number(amount) || 0;
  if (!head || value <= 0) return;
  await ensureBudgets(db);
  const b = await db.budget.findUnique({ where: { head } });
  if (!b) return;
  await releaseIndent(db, indentId, actorId, 'Booked again after a change');
  await db.budgetEntry.create({ data: { budgetId: b.id, kind: 'booked', amount: value, indentId: Number(indentId), actorId: Number(actorId), note: 'Accounts approved the indent' } });
}
