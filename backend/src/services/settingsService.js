import { prisma } from '../config/prisma.js';
import { PO_HEADER_DEFAULTS } from '../../../shared/poHeader.js';

// Admin settings kept in the Setting table. Each key has a default, used until the Admin saves a value.
//   reminders.firstAfterDays   an indent waiting this many days with someone gets its first reminder
//   reminders.repeatDays       the same reminder is sent again at most this often
//   reminders.poDueDays        a purchase order due within this many days reminds the indenter
export const DEFAULTS = {
  reminders: { firstAfterDays: 7, repeatDays: 3, poDueDays: 3 },
  poHeader: PO_HEADER_DEFAULTS, // top of the purchase order letter (PO header page)
};

export async function getSetting(key) {
  const row = await prisma.setting.findUnique({ where: { key } });
  return { ...DEFAULTS[key], ...(row ? row.value : {}) };
}

// Saves only the known fields, each a whole number of days from 1 to 60.
export async function saveReminderSettings(values) {
  const clean = {};
  for (const name of Object.keys(DEFAULTS.reminders)) {
    const n = Number(values[name]);
    if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error(`${name} must be a whole number of days from 1 to 60.`);
    clean[name] = n;
  }
  await prisma.setting.upsert({ where: { key: 'reminders' }, update: { value: clean }, create: { key: 'reminders', value: clean } });
  return clean;
}

// The PO letter header. Every line must have text (an empty one would print a blank letterhead).
export async function savePoHeader(values) {
  const clean = {};
  for (const name of Object.keys(DEFAULTS.poHeader)) {
    const v = String(values[name] ?? '').trim();
    if (!v) throw new Error('Fill in every line of the header.');
    if (v.length > 200) throw new Error('A header line can be at most 200 characters.');
    clean[name] = v;
  }
  await prisma.setting.upsert({ where: { key: 'poHeader' }, update: { value: clean }, create: { key: 'poHeader', value: clean } });
  return clean;
}
