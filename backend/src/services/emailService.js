import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';

const transporter = env.smtpHost
  ? nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    })
  : null;

// Never throws. A broken mail server must not stop an approval from being saved.
export async function sendMail(to, subject, html) {
  try {
    if (!transporter) {
      console.log(`[email not sent: SMTP not set] To: ${to} | ${subject}`);
      return 'SMTP is not set in backend/.env on this server';
    }
    await transporter.sendMail({ from: env.mailFrom, to, subject, html });
    console.log(`[email sent] To: ${to} | ${subject}`);
    return true;
  } catch (err) {
    console.error('Email failed:', err.message);
    return 'mail server said: ' + err.message;
  }
}

export const link = (path) => `${env.frontendUrl}${path}`;

// ---------------------------------------------------------------- the mail types
// Each type has a default subject and text. The Admin can change them on the Emails page (saved in the
// Setting "mailTemplates"). Words in {curly brackets} are filled in when the mail is sent. A line whose
// {words} are all empty is left out (e.g. "Remark: {remark}" when there is no remark).
// {link} on its own line becomes a button that opens the page in the app.
const INDENT_VARS = ['name', 'indentNo', 'title', 'by', 'remark', 'link'];
export const MAIL_TYPES = {
  indent_waiting: {
    label: 'Indent waiting for action', to: 'The person the indent was sent to',
    vars: [...INDENT_VARS, 'step'],
    subject: 'Indent {indentNo} is waiting for your action',
    body: 'Dear {name},\n\nIndent {indentNo} ({title}) has been sent to you by {by} and is waiting for your action.\nStage: {step}\nRemark: {remark}\n\n{link}',
  },
  indent_progress: {
    label: 'Indent moved on (to the indenter)', to: 'The indenter',
    vars: [...INDENT_VARS, 'step', 'holder'],
    subject: 'Indent {indentNo} is now at: {step}',
    body: 'Dear {name},\n\nYour indent {indentNo} ({title}) was moved on by {by}.\nNow at: {step}\nWith: {holder}\nRemark: {remark}\n\n{link}',
  },
  indent_returned: {
    label: 'Indent sent back for changes', to: 'The person it was sent back to (usually the indenter)',
    vars: INDENT_VARS,
    subject: 'Indent {indentNo} has been sent back for changes',
    body: 'Dear {name},\n\nIndent {indentNo} ({title}) has been sent back to you by {by} for changes.\nWhat to change: {remark}\n\nPlease make the changes and submit it again.\n\n{link}',
  },
  indent_rejected: {
    label: 'Indent rejected', to: 'The indenter',
    vars: INDENT_VARS,
    subject: 'Indent {indentNo} has been rejected',
    body: 'Dear {name},\n\nYour indent {indentNo} ({title}) has been rejected by {by}.\nReason: {remark}\n\n{link}',
  },
  indent_cancelled: {
    label: 'Indent cancelled', to: 'The person who had the indent when it was cancelled',
    vars: INDENT_VARS,
    subject: 'Indent {indentNo} has been cancelled',
    body: 'Dear {name},\n\nIndent {indentNo} ({title}) has been cancelled by {by}. No action is needed from you any more.\nReason: {remark}\n\n{link}',
  },
  indent_completed: {
    label: 'Purchase order generated', to: 'The indenter',
    vars: [...INDENT_VARS, 'po'],
    subject: 'Purchase order {po} generated for indent {indentNo}',
    body: 'Dear {name},\n\nYour indent {indentNo} ({title}) has been fully approved and purchase order {po} has been generated.\n\n{link}',
  },
  reminder_pending: {
    label: 'Reminder: indent waiting too long', to: 'The person who has the indent',
    vars: ['name', 'indentNo', 'title', 'days', 'link'],
    subject: 'Reminder: indent {indentNo} has been waiting for {days} days',
    body: 'Dear {name},\n\nIndent {indentNo} ({title}) has been waiting for your action for {days} days.\n\n{link}',
  },
  po_due_soon: {
    label: 'Purchase order due soon', to: 'The indenter',
    vars: ['name', 'indentNo', 'po', 'dueDate', 'link'],
    subject: 'Purchase order {po} is due on {dueDate}',
    body: 'Dear {name},\n\nThe delivery of purchase order {po} (indent {indentNo}) is due on {dueDate}.\n\n{link}',
  },
  po_overdue: {
    label: 'Purchase order overdue', to: 'The indenter',
    vars: ['name', 'indentNo', 'po', 'dueDate', 'link'],
    subject: 'Purchase order {po} is overdue',
    body: 'Dear {name},\n\nThe delivery of purchase order {po} (indent {indentNo}) was due on {dueDate} and is overdue.\n\n{link}',
  },
  po_extended: {
    label: 'Purchase order delivery extended', to: 'The indenter',
    vars: ['name', 'indentNo', 'po', 'dueDate', 'by', 'remark', 'link'],
    subject: 'Delivery of purchase order {po} extended to {dueDate}',
    body: 'Dear {name},\n\nThe delivery date of purchase order {po} (indent {indentNo}) has been extended to {dueDate} by {by}.\nReason: {remark}\n\n{link}',
  },
  po_delivered: {
    label: 'Purchase order delivered', to: 'The indenter',
    vars: ['name', 'indentNo', 'po', 'by', 'remark', 'link'],
    subject: 'Purchase order {po} has been delivered',
    body: 'Dear {name},\n\nPurchase order {po} (indent {indentNo}) has been marked as delivered by {by}.\nRemark: {remark}\n\n{link}',
  },
  po_cancelled: {
    label: 'Purchase order cancelled', to: 'The indenter',
    vars: ['name', 'indentNo', 'po', 'by', 'remark', 'link'],
    subject: 'Purchase order {po} has been cancelled',
    body: 'Dear {name},\n\nPurchase order {po} (indent {indentNo}) has been cancelled by {by}. The booked money has gone back to the budget.\nReason: {remark}\n\n{link}',
  },
  signup_admin: {
    label: 'New sign-up waiting (to Admin)', to: 'Every Admin',
    vars: ['name', 'person', 'email', 'role', 'link'],
    subject: 'New sign-up waiting: {person}',
    body: 'Dear {name},\n\n{person} ({email}) has signed up and is waiting for approval.\nRole asked for: {role}\n\n{link}',
  },
  account_approved: {
    label: 'Account approved', to: 'The new user',
    vars: ['name', 'email', 'password', 'link'],
    subject: 'Your Purchase Indent System account is ready',
    body: 'Dear {name},\n\nThe Admin has approved your account. You can now sign in with your email {email}.\nYour password is {password}. Use it to sign in and to confirm approvals. Keep it private.\n\n{link}',
  },
  password_reset: {
    label: 'New password', to: 'The user',
    vars: ['name', 'email', 'password', 'link'],
    subject: 'Your new Purchase Indent System password',
    body: 'Dear {name},\n\nA new password was made for {email}: {password}\nUse it to sign in and to confirm approvals. The old one no longer works.\n\nIf you did not ask for this, contact the Admin.\n\n{link}',
  },
  account_declined: {
    label: 'Account declined', to: 'The person who signed up',
    vars: ['name', 'email'],
    subject: 'Your Purchase Indent System sign-up was not approved',
    body: 'Dear {name},\n\nYour sign-up request for {email} was not approved by the Admin. Please contact the Stores and Purchase section if you think this is a mistake.',
  },
};

// Example values, used by the preview on the Emails page.
export const SAMPLE = {
  name: 'Dr. Ananya Sharma', indentNo: 'IND-2026-0138', title: 'Laptop for project work', by: 'Prof. Rakesh Verma',
  step: 'Accounts: AR/DR/JR', remark: 'Please attach the second quotation.', po: 'PO/2026/0412', days: 7, dueDate: '19.10.2026',
  person: 'Rahul Walia', email: 'rahul.walia@iitrpr.ac.in', role: 'Indenter', password: 'a3f9c1d2', link: link('/'),
};

// the subject and text in use: the Admin's version if saved, else the default
export async function templates() {
  const row = await prisma.setting.findUnique({ where: { key: 'mailTemplates' } });
  const saved = (row && row.value) || {};
  return Object.fromEntries(Object.entries(MAIL_TYPES).map(([type, t]) => {
    const s = saved[type] || {};
    return [type, { ...t, subject: s.subject ?? t.subject, body: s.body ?? t.body, edited: !!saved[type] }];
  }));
}

export async function saveTemplate(type, { subject, body }) {
  if (!MAIL_TYPES[type]) throw new Error('Unknown mail type.');
  if (!String(subject || '').trim() || !String(body || '').trim()) throw new Error('The subject and the text cannot be empty.');
  const row = await prisma.setting.findUnique({ where: { key: 'mailTemplates' } });
  const value = { ...((row && row.value) || {}), [type]: { subject: String(subject).trim(), body: String(body) } };
  await prisma.setting.upsert({ where: { key: 'mailTemplates' }, update: { value }, create: { key: 'mailTemplates', value } });
}

export async function resetTemplate(type) {
  const row = await prisma.setting.findUnique({ where: { key: 'mailTemplates' } });
  const value = { ...((row && row.value) || {}) };
  delete value[type];
  await prisma.setting.upsert({ where: { key: 'mailTemplates' }, update: { value }, create: { key: 'mailTemplates', value } });
}

// ---------------------------------------------------------------- turning a template into a mail
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, k) => (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])));

// [subject, html] for one template and its values
export function renderTemplate(t, vars) {
  const subject = fill(t.subject, vars).replace(/\s+/g, ' ').trim();
  const lines = t.body.split('\n').filter((line) => {
    const keys = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    return !keys.length || keys.some((k) => vars[k] !== undefined && vars[k] !== null && String(vars[k]).trim() !== '');
  });
  const paras = lines.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => {
    if (p === '{link}') {
      return vars.link
        ? `<p style="margin:18px 0"><a href="${esc(vars.link)}" style="background:#1D4ED8;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none;display:inline-block">Open in the Purchase Indent System</a></p>`
        : '';
    }
    return `<p style="margin:0 0 12px">${esc(fill(p, vars)).replace(/\n/g, '<br>')}</p>`;
  });
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1a2430;max-width:600px">${paras.join('')}`
    + '<p style="margin:22px 0 0;color:#5d6b7a;font-size:12px;border-top:1px solid #e2e6ea;padding-top:10px">Stores and Purchase Section, IIT Ropar<br>'
    + 'This is an automatic email from the Purchase Indent System. Please do not reply to it.</p></div>';
  return [subject, html];
}

// Send one mail of a type. Never throws.
export async function sendTemplate(to, type, vars) {
  try {
    const t = (await templates())[type];
    if (!t || !to) return 'no mail template or no address';
    const [subject, html] = renderTemplate(t, vars);
    return await sendMail(to, subject, html); // true = the mail went out
  } catch (err) {
    console.error('Email failed:', err.message);
    return err.message;
  }
}
