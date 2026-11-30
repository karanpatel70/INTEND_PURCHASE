import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma, toId } from '../config/prisma.js';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { ROLES } from '../../../shared/roles.js';
import { sendTemplate, link } from './emailService.js';

// The database has a Role (indenter, acc_top ...). The frontend has a role key (ind, a_top ...). This table joins them.
const ROLE_TO_KEY = { admin: 'admin', registrar: 'reg', hod: 'hod', indenter: 'ind', acc_top: 'a_top', acc_mid: 'a_mid', acc_low: 'a_low', pur_top: 'p_top', pur_mid: 'p_mid', pur_low: 'p_low' };
const KEY_TO_ROLE = Object.fromEntries(Object.entries(ROLE_TO_KEY).map(([role, key]) => [key, role]));
export const roleFromKey = (key) => KEY_TO_ROLE[key] || 'indenter';

const STATUS_TO_API = { active: 'authorised', pending: 'pending', blocked: 'blocked' };
export const statusFromApi = (s) => ({ authorised: 'active', pending: 'pending', blocked: 'blocked', declined: 'blocked' }[s]);

//passwords and tokens
export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const checkPassword = (plain, hash) => (hash ? bcrypt.compare(plain, hash) : false);
export const signToken = (user) => jwt.sign({ id: Number(user.id) }, env.jwtSecret, { expiresIn: '8h' });
// 6 capital letters/digits, without look-alikes (O/0, I/1), e.g. "K7M3QX"
const PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomPassword = () => Array.from(crypto.randomBytes(6), (b) => PW_CHARS[b % PW_CHARS.length]).join('');
export const COLLEGE_DOMAIN = '@iitrpr.ac.in';
export const isCollegeEmail = (e) => String(e || '').toLowerCase().endsWith(COLLEGE_DOMAIN);
export const isSixChar = (s) => /^[A-Z0-9]{6}$/.test(String(s || ''));

// { id, email, name, desig, dept, tiers, status, roleLabel }   (same as src/mocks/users.js)
export function toApiUser(row, deptName = '') {
  const key = ROLE_TO_KEY[row.role];
  const status = STATUS_TO_API[row.status];
  return {
    id: String(row.id),
    email: row.email,
    name: row.name,
    desig: row.designation || '',
    dept: deptName,
    // a waiting user has no tiers: they cannot do anything until the Admin gives a role
    tiers: status === 'authorised' ? ROLES[key].tiers : [],
    status,
    role: key, // the role saved for them (for a waiting user: the role they asked for)
    roleLabel: status === 'authorised' ? ROLES[key].label : ROLES.none.label,
  };
}

// department names live in ListItem, so we load them once and look them up by id
async function deptNames(db) {
  const rows = await db.listItem.findMany({ where: { list: 'department' } });
  return Object.fromEntries(rows.map((r) => [r.id, r.value]));
}

export async function getApiUser(id, db = prisma) {
  const row = await db.user.findUnique({ where: { id: toId(id) } });
  if (!row) return null;
  const depts = await deptNames(db);
  return toApiUser(row, depts[row.departmentId] || '');
}

export async function listApiUsers(db = prisma, where = {}) {
  const rows = await db.user.findMany({ where, orderBy: { name: 'asc' } });
  const depts = await deptNames(db);
  return rows.map((r) => toApiUser(r, depts[r.departmentId] || ''));
}

// finds a department in the lists, or adds it
export async function departmentId(db, name) {
  if (!name) return null;
  let item = await db.listItem.findFirst({ where: { list: 'department', value: name } });
  if (!item) item = await db.listItem.create({ data: { list: 'department', value: name } });
  return item.id;
}

//login
export async function checkLogin(email, password) {
  let mail = String(email || '').trim().toLowerCase();
  if (mail && !mail.includes('@')) mail += '@iitrpr.ac.in'; // "rohit.m" is enough
  const row = await prisma.user.findUnique({ where: { email: mail } });

  // One message for "no such email" and "wrong password", so nobody can find out which emails exist.
  if (!row || !(await checkPassword(password || '', row.passwordHash))) {
    throw new HttpError(401, 'Wrong email or password.');
  }
  // only college accounts may use the system (an Admin is let in, so the system can never be locked out)
  if (!isCollegeEmail(row.email) && row.role !== 'admin') throw new HttpError(403, 'Only @iitrpr.ac.in accounts can use this system.');
  return startSession(row);
}

async function startSession(row) {
  if (row.status === 'pending') throw new HttpError(403, 'This account is waiting for Admin approval.');
  if (row.status === 'blocked') throw new HttpError(403, 'This account is blocked. Contact the Admin.');
  const user = await getApiUser(row.id);
  return { token: signToken(row), user };
}

// ---------- password reset ----------
// A new 6-character password. `chosen` = typed by the Admin (the backup when email does not work);
// otherwise one is made and emailed. Returns { emailed } so the screen can say if the mail went out.
export async function newPassword(row, chosen) {
  if (chosen !== undefined && chosen !== null && chosen !== '') {
    const pw = String(chosen).trim().toUpperCase();
    if (!isSixChar(pw)) throw new HttpError(400, 'The password must be exactly 6 capital letters or digits.');
    await prisma.user.update({ where: { id: row.id }, data: { passwordHash: await hashPassword(pw) } });
    return { emailed: false, set: true };
  }
  const temp = randomPassword();
  if (!isCollegeEmail(row.email)) throw new HttpError(400, `${row.email} is not a real college mailbox, so no email can reach it. Set a password by hand instead.`);
  const sent = await sendTemplate(row.email, 'password_reset', { name: row.name, email: row.email, password: temp, link: link('/') });
  if (sent !== true) throw new HttpError(502, `The email could not be sent (${sent || 'unknown reason'}), so the password was not changed. The Admin can set one by hand.`);
  await prisma.user.update({ where: { id: row.id }, data: { passwordHash: await hashPassword(temp) } });
  return { emailed: true, to: row.email };
}

//SignUp 
// The new user is saved as "pending". The Admin gets an email, then authorises them and gives a role.
export async function registerUser(form) {
  let email = String(form.email || '').trim().toLowerCase();
  if (!email.includes('@')) email += '@iitrpr.ac.in';
  if (!email.endsWith('@iitrpr.ac.in')) throw new HttpError(400, 'Use your IIT Ropar email.');
  if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(409, 'This email is already registered.');
  // the role they asked for is saved, so the Admin sees it filled in (never Admin; "not sure" = Indenter)
  const wanted = form.req && form.req !== 'admin' && KEY_TO_ROLE[form.req] ? KEY_TO_ROLE[form.req] : 'indenter';
  await prisma.user.create({
    data: {
      name: form.name.trim(),
      email,
      designation: form.desig || null,
      departmentId: await departmentId(prisma, form.dept),
      passwordHash: form.password ? await hashPassword(form.password) : null,
      role: wanted,
      status: 'pending',
    },
  });
  const admins = await prisma.user.findMany({ where: { role: 'admin', status: 'active' } });
  for (const a of admins) await sendTemplate(a.email, 'signup_admin', { name: a.name, person: form.name, email, role: ROLES[form.req] ? ROLES[form.req].label : 'not given', link: link('/admin/users') });
  return { ok: true, email: email.split('@')[0] };
}

// Called when the Admin approves a user (or creates one). Always emails "account approved";
// if they never chose a password, one is made and sent in the same mail.
export async function giveFirstPassword(row) {
  let temp = '';
  if (!row.passwordHash) {
    temp = randomPassword();
    await prisma.user.update({ where: { id: row.id }, data: { passwordHash: await hashPassword(temp) } });
  }
  await sendTemplate(row.email, 'account_approved', { name: row.name, email: row.email, password: temp, link: link('/login') });
}

// Called when the Admin declines a sign-up request.
export async function tellDeclined(row) {
  await sendTemplate(row.email, 'account_declined', { name: row.name, email: row.email });
}
