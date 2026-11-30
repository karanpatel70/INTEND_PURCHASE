// Deletes every user whose email is NOT @iitrpr.ac.in, with all their records
// (same as the "Delete user" button on the Users page). Admin accounts are never deleted here.
//
//   node prisma/removeOutsideUsers.js          shows who would be deleted
//   node prisma/removeOutsideUsers.js --apply  deletes them
import { PrismaClient } from '@prisma/client';
import { deleteUser } from '../src/services/userDelete.js';
import { isCollegeEmail } from '../src/services/authService.js';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

const all = await prisma.user.findMany({ orderBy: { id: 'asc' } });
const outside = all.filter((u) => !isCollegeEmail(u.email));
const admins = outside.filter((u) => u.role === 'admin');
let todo = outside.filter((u) => u.role !== 'admin');
const actor = all.find((u) => u.role === 'admin' && u.status === 'active' && isCollegeEmail(u.email));

console.log(`${todo.length} user(s) outside @iitrpr.ac.in:`);
todo.forEach((u) => console.log(`  ${u.email}  (${u.name}, ${u.role})`));
if (admins.length) console.log(`Not touched (Admin accounts, change their email by hand): ${admins.map((u) => u.email).join(', ')}`);

if (!apply) {
  console.log(todo.length ? 'Run again with --apply to delete them.' : 'Nothing to delete.');
} else if (!actor) {
  console.log('No active @iitrpr.ac.in Admin found to record the deletes. Nothing deleted.');
} else {
  // a user who still holds someone else's indent cannot go first; deleting the owners first frees them
  let left = [];
  for (let round = 0; round < 5 && todo.length; round += 1) {
    left = [];
    for (const u of todo) {
      try {
        const r = await deleteUser(u.id, { id: actor.id });
        console.log(`Deleted ${u.email}: ${r.indents} indent(s), ${r.files} file(s)`);
      } catch (err) {
        left.push(u);
        if (round === 4 || left.length === todo.length) console.log(`Kept ${u.email}: ${err.message}`);
      }
    }
    if (left.length === todo.length) break;
    todo = left;
  }
  console.log(left.length ? `${left.length} could not be deleted (see above).` : 'Done.');
}
await prisma.$disconnect();
process.exit(0);
