// One-time repair for "Booked" showing a negative amount on the Budgets page.
// Booked = money booked by indents - money given back. It goes below 0 only when an indent has
// "released" entries with no matching "booked" one (for example after budget rows were removed by hand).
// This finds, per indent and budget, any money given back that was never booked, and removes that extra.
//
//   node prisma/fixBudgets.js          shows what it would change
//   node prisma/fixBudgets.js --apply  changes it
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

const rows = await prisma.budgetEntry.findMany({ where: { kind: { in: ['booked', 'released'] } }, orderBy: { id: 'asc' } });
const held = {}; // "budgetId|indentId" -> { net, released: [entries] }
for (const r of rows) {
  const k = `${r.budgetId}|${r.indentId}`;
  const h = (held[k] ||= { net: 0, released: [] });
  h.net += (r.kind === 'booked' ? 1 : -1) * Number(r.amount);
  if (r.kind === 'released') h.released.push(r);
}

let fixed = 0;
for (const [k, h] of Object.entries(held)) {
  let extra = -h.net;
  if (extra < 0.005) continue;
  const [budgetId, indentId] = k.split('|');
  console.log(`Budget ${budgetId}, indent ${indentId}: ₹${extra.toFixed(2)} given back but never booked`);
  // remove the newest "released" entries first until nothing extra is left
  for (const r of [...h.released].reverse()) {
    if (extra < 0.005) break;
    const amount = Number(r.amount);
    if (amount <= extra + 0.004) {
      if (apply) await prisma.budgetEntry.delete({ where: { id: r.id } });
      extra -= amount;
    } else {
      if (apply) await prisma.budgetEntry.update({ where: { id: r.id }, data: { amount: amount - extra } });
      extra = 0;
    }
  }
  fixed += 1;
}

console.log(fixed ? `${fixed} problem(s) ${apply ? 'fixed' : 'found. Run again with --apply to fix them'}.` : 'Nothing to fix: every budget is consistent.');
if (fixed && apply) console.log('Check "Available" on the Budgets page afterwards: an earlier manual correction may need to be undone with Edit budget.');
await prisma.$disconnect();
