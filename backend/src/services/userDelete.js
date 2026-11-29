import fs from 'fs/promises';
import path from 'path';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { logAction } from './workflowEngine.js';

// The Admin deletes a user and every record of theirs:
//   - the indents they created, with their history, files, orders, reminders and budget entries
//   - their steps and files on other people's indents
// Not allowed: deleting yourself, the last Admin, or someone who still holds other people's indents
// (those have to be rerouted first, or they would be stuck with nobody).
// Form limits they once set are kept and moved to the Admin who deletes them.
export async function deleteUser(targetId, actor) {
  const id = Number(targetId);
  const me = Number(actor.id);
  if (id === me) throw new HttpError(400, 'You cannot delete your own account.');
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'admin' && (await prisma.user.count({ where: { role: 'admin', status: 'active' } })) <= 1 && user.status === 'active') {
    throw new HttpError(400, 'This is the last Admin. Make someone else Admin first.');
  }
  const holding = await prisma.indent.findMany({ where: { holderId: id, createdById: { not: id } }, select: { number: true } });
  if (holding.length) {
    throw new HttpError(409, `${holding.length} indent(s) are waiting with this user (${holding.slice(0, 5).map((i) => i.number).join(', ')}${holding.length > 5 ? ' ...' : ''}). Reroute them first from All indents.`);
  }

  const files = [];
  const counts = await prisma.$transaction(async (tx) => {
    const own = (await tx.indent.findMany({ where: { createdById: id }, select: { id: true } })).map((i) => i.id);
    const ownFiles = await tx.attachment.findMany({ where: { OR: [{ indentId: { in: own } }, { uploadedById: id }] }, select: { filePath: true } });
    files.push(...ownFiles.map((f) => f.filePath));

    // their own indents and everything hanging on them
    await tx.budgetEntry.deleteMany({ where: { indentId: { in: own } } });
    await tx.attachment.deleteMany({ where: { indentId: { in: own } } });
    await tx.reminder.deleteMany({ where: { indentId: { in: own } } });
    await tx.indentHistory.deleteMany({ where: { indentId: { in: own } } });
    await tx.purchaseOrder.deleteMany({ where: { indentId: { in: own } } });
    await tx.indent.deleteMany({ where: { id: { in: own } } });

    // what they did on other people's indents
    const steps = await tx.indentHistory.deleteMany({ where: { actorId: id } });
    await tx.attachment.deleteMany({ where: { uploadedById: id } });
    await tx.poExtension.deleteMany({ where: { requestedById: id } });
    await tx.poExtension.updateMany({ where: { decidedById: id }, data: { decidedById: null } });
    await tx.budgetEntry.updateMany({ where: { actorId: id }, data: { actorId: null } });
    await tx.formLimit.updateMany({ where: { createdById: id }, data: { createdById: me } });

    await tx.user.delete({ where: { id } }); // reminders, approval rights: removed with the user; audit log keeps the entry without the name
    await logAction(me, 'user_deleted', user.email, { name: user.name, role: user.role, indents: own.length }, null, tx);
    return { indents: own.length, steps: steps.count };
  });

  // the stored files go after the database change worked
  for (const f of files) await fs.unlink(path.resolve(env.uploadDir, f)).catch(() => {});
  return { ok: true, ...counts, files: files.length };
}
