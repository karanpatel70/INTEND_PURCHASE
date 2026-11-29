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
// 6 letters/digits, without look-alikes (0/O, 1/l/I), e.g. "K7m3Qx"
const PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export const randomPassword = () => Array.from(crypto.randomBytes(6), (b) => PW_CHARS[b % PW_CHARS.length]).join('');
export const isSixChar = (s) => /^[A-Za-z0-9]{6}$/.test(String(s || ''));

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
  // with Google sign-in on, the password only signs in the Admin. Everyone else uses Google.
  if (env.googleClientId && row.role !== 'admin') throw new HttpError(403, 'Use "Sign in with Google" with your IIT Ropar account.');
  return startSession(row);
}

async function startSession(row) {
  if (row.status === 'pending') throw new HttpError(403, 'This account is waiting for Admin approval.');
  if (row.status === 'blocked') throw new HttpError(403, 'This account is blocked. Contact the Admin.');
  const user = await getApiUser(row.id);
  return { token: signToken(row), user };
}

// ---------- Google sign-in ----------
// Google gives the browser a signed "ID token". Google's tokeninfo endpoint checks the signature for us;
// we then check it was made for our app, the email is verified and it is an IIT Ropar email.
async function verifyGoogle(credential) {
  if (!env.googleClientId) throw new HttpError(400, 'Google sign-in is not set up yet.');
  let info;
  try {
    const res = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(credential || '')));
    info = await res.json();
    if (!res.ok) throw new Error(info.error_description || 'bad token');
  } catch (err) {
    throw new HttpError(401, 'Google sign-in failed. Please try again.');
  }
  const email = String(info.email || '').toLowerCase();
  if (info.aud !== env.googleClientId || String(info.email_verified) !== 'true') throw new HttpError(401, 'Google sign-in failed. Please try again.');
  if (!email.endsWith('@' + env.allowedDomain)) throw new HttpError(403, `Only @${env.allowedDomain} accounts can use this system.`);
  return { email, name: info.name || email.split('@')[0] };
}

// Signed in with Google: a known user gets a session; a new one gets a short-lived ticket to fill the sign-up form.
export async function googleLogin(credential) {
  const g = await verifyGoogle(credential);
  const row = await prisma.user.findUnique({ where: { email: g.email } });
  if (row) return startSession(row);
  const signup = jwt.sign({ purpose: 'signup', email: g.email, name: g.name }, env.jwtSecret, { expiresIn: '30m' });
  return { needsRegister: true, signup, email: g.email, name: g.name };
}

function signupEmail(ticket) {
  try {
    const t = jwt.verify(String(ticket || ''), env.jwtSecret);
    if (t.purpose === 'signup' && t.email) return t.email;
  } catch { /* falls through */ }
  throw new HttpError(401, 'Your sign-up session has expired. Click "Sign in with Google" again.');
}

// ---------- approval password ----------
// A new 6-character approval password. `chosen` = typed by the Admin (the backup when email does not work);
// otherwise one is made and emailed. Returns { emailed } so the screen can say if the mail went out.
export async function newPassword(row, chosen) {
  if (chosen !== undefined && chosen !== null && chosen !== '') {
    if (!isSixChar(chosen)) throw new HttpError(400, 'The password must be exactly 6 letters or digits.');
    await prisma.user.update({ where: { id: row.id }, data: { passwordHash: await hashPassword(chosen) } });
    return { emailed: false, set: true };
  }
  const temp = randomPassword();
  const emailed = await sendTemplate(row.email, 'password_reset', { name: row.name, email: row.email, password: temp, link: link('/') });
  if (!emailed) throw new HttpError(502, 'The email could not be sent, so the password was not changed. The Admin can set one by hand.');
  await prisma.user.update({ where: { id: row.id }, data: { passwordHash: await hashPassword(temp) } });
  return { emailed: true };
}

//SignUp 
// The new user is saved as "pending". The Admin gets an email, then authorises them and gives a role.
export async function registerUser(form) {
  // with Google sign-in on, the email comes from Google (the ticket), never from the form, and no password is chosen
  const google = !!env.googleClientId;
  let email = google ? signupEmail(form.signup) : String(form.email || '').trim().toLowerCase();
  if (google) form = { ...form, password: '' };
  if (!email) throw new HttpError(400, 'Enter your college email.');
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
