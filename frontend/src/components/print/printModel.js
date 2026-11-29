// Turns a saved indent (from GET /indents/:id) into the plain values the print layouts draw.
// The layouts only read this object, so a renamed form field is fixed here and nowhere else.

// Standard PO terms, printed from point 5 onwards when the PO form leaves them empty.
export const PO_STD_TERMS = [
  'Liquidated damages : Being an educational Institute time is essence of the order. Date of the delivery should be strictly adhered to, otherwise, this Institute reserves the right not to accept the delivery in part or full. The liquidated damages @1% per week subject to a maximum of 10% value of the order can be imposed.',
  'Jurisdiction: The Courts of Ropar alone will have the jurisdiction to try any matter, dispute or difference between the parties arising out of this tender/contract. It is specifically agreed that no Court outside and other than Ropar court shall have jurisdiction in the matter.',
  'Pre-Requisite Requirement : You are requested to intimate us well in advance the pre-requisite installation requirements.',
];

// "Dr. Mahendra Sakare, Assistant Professor, EED"
export const nameDesigDept = (p = {}) => {
  const desig = p.desig || '';
  const tail = p.dept && !desig.includes(p.dept) ? [desig, p.dept] : [desig];
  return [p.name || '', ...tail].filter(Boolean).join(', ');
};

// The CC list of the PO when the PO form leaves it empty.
export const poDefaultCc = (owner) => [nameDesigDept(owner), 'Accounts Section', 'Central Stores', 'Master file'];

// textarea text -> list of non-empty lines
export const lines = (v) =>
  (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => String(x).trim()).filter(Boolean);

const num = (v) => Number(v) || 0;
const items = (rows) =>
  (rows || []).filter((r) => r && String(r.desc || '').trim()).map((r) => ({ d: String(r.desc).trim(), q: num(r.qty), r: num(r.rate) }));

export function printModel(indent) {
  const d = indent.data.indenter || {};
  const list = items(d.items);
  const sub = list.reduce((t, x) => t + x.q * x.r, 0);
  // the date of the form = when it was first submitted (a draft may be saved earlier)
  const sent = indent.history.find((h) => /submitted/i.test(h.text)) || indent.history[0];
  const person = (id) => (indent.people && indent.people[id]) || { name: '' };
  const acc = indent.data.accounts;
  const pur = indent.data.purchase;

  return {
    form: indent.formCode,
    no: indent.no,
    stage: indent.stage,
    rejIdx: indent.rejIdx,
    sentAt: sent ? sent.t : null,
    owner: person(indent.by),
    ownerId: indent.by,
    person,

    budgetHead: d.budgetHead || '',
    sanctioned: d.sanctioned,
    title: String(d.title || ''),
    cat: d.cat || '',
    research: d.research || '',
    purpose: String(d.purpose || ''),
    approvalEnclosed: d.approvalEnclosed || '',
    space: d.space || '',
    install: d.install || '',
    gem: d.gem || '',
    gemReason: String(d.gemReason || ''),
    country: d.country || '',
    consignee: { name: d.cname || '', addr: d.caddr || '' },
    modes: d.modes || [],
    nQuotes: d.nq ?? '',
    qno: d.qno || '',
    qdate: d.qdate || '',
    vendor: d.vendor || '',
    items: list,
    sub,
    tax: d.tax ?? 0,
    total: d.total !== undefined && d.total !== '' ? num(d.total) : num(indent.total),
    pay: d.pay || '',
    delivery: d.delivery || '',

    acct: acc ? { head: acc.head || '', sanctioned: acc.sanctioned, available: acc.available, booked: acc.booked } : null,
    pur: pur ? { from: pur.pagesFrom ?? '', to: pur.pagesTo ?? '', cfa: pur.cfa } : null,
    signs: indent.signs || {},
    limits: indent.limits || null, // limits saved when the indent was first submitted (older indents: none)

    po: indent.data.po,
    poNumber: indent.po,
  };
}
