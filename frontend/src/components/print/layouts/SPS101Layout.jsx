import { Children } from 'react';
import formData from '../formData.json';
import { printModel, nameDesigDept } from '../printModel.js';
import { dmy, dstr, hm, nIN, inWords } from '../printHelper.js';
import { FS, LH, lineH, wrap, fits, rowAt, growth, makeLayout } from '../formReflow.js';

// The official SPS-101 and SPS-101(R) pages, drawn the same as the printed PDF.
// formData.json holds every line, word and tick box of the blank form (positions in pt, Letter page).
// LAY holds where each answer goes. This file writes the answers on top.
// Answers are always 9.3pt. A row that needs more lines grows, and everything below it moves down;
// if page 1 gets too long, the Accounts box continues on an extra page.
const { FORMDATA, LAY } = formData;
const MODES = ['telephone', 'email', 'spotvisit', 'vendorswebsite', 'gem'];
const plain = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
const ANNEX = 'As per annexure';
const PAGE_LIMIT = 772;// lowest y page 1 may use before the Accounts box moves to a new page

// box widths of the answers that must stay on one line (a blank inside a printed sentence)
const W = { vendor: 136, qno: 88, country: 155, item: 260, title: 236, purpose: 236, gemReason: 433 };

// shrink only the small fixed things (signature lines, amounts in words inside a sentence)
const fitFs = (t, w, fs) => Math.max(6, Math.min(fs, w / (Math.max(String(t).length, 1) * 0.47)));

// ---------------------------------------------------------------- drawing helpers (L = page layout)
// one answer at (x, top). o: w width, al l|r|c, fs, fit, b bold, it italic, sg signature, lines (already wrapped)
function ov(L, x, top, t, o = {}) {
  const w = o.w || 200;
  const fs = o.fit ? fitFs(t, w, o.fs || FS) : o.fs || FS;
  const al = o.al || 'l';
  const left = al === 'r' ? x - w : al === 'c' ? x - w / 2 : x;
  const at = L.pos(top);
  const cls = ['fv', o.b && 'b', o.it && 'it', o.sg && 'sg'].filter(Boolean).join(' ');
  const style = {
    left: `${left}pt`, top: `${at.y}pt`, width: `${w}pt`, fontSize: `${fs}pt`,
    textAlign: al === 'l' ? 'left' : al === 'r' ? 'right' : 'center',
    ...(o.lines ? { whiteSpace: 'pre', lineHeight: LH } : {}),
  };
  return { p: at.p, el: <span className={cls} style={style}>{o.lines ? o.lines.join('\n') : String(t ?? '')}</span> };
}

// a tick in the idx-th box of the row at "top"
function tick(L, page, top, idx) {
  if (idx < 0) return null;
  const box = page.b.filter((x) => Math.abs(x[0] - top) <= 2).sort((a, c) => a[1] - c[1])[idx];
  if (!box) return null;
  const at = L.pos(top);
  return {
    p: at.p,
    el: (
      <svg className="fv" style={{ left: `${box[1] - 5}pt`, top: `${at.y - 0.5}pt`, width: '10pt', height: '10pt' }} viewBox="0 0 10 10">
        <path d="M1.3 5.4 4 8.2 9 1.6" fill="none" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  };
}

// "Digitally signed by ..." for one signature { pid, t }. Both lines move together with the label
// printed under them (e.g. "HOD"), which is about 20pt lower.
function stamp(L, m, s, x, top, al, w) {
  if (!s) return [];
  const p = m.person(s.pid);
  const label = L.pos(top + 20);
  const At = { pos: (y) => ({ p: label.p, y: label.y - 20 + (y - top) }) };
  return [
    ov(At, x, top, 'Digitally signed by ' + p.name, { fs: 7, w, al, it: 1, fit: 1, sg: 1 }),
    ov(At, x, top + 8, (p.desig ? p.desig + ', ' : '') + dmy(s.t) + ' ' + hm(s.t), { fs: 6.3, w, al, it: 1, fit: 1, sg: 1 }),
  ];
}

// Lines are drawn in SVG (units = pt). Unlike CSS backgrounds, SVG is always printed,
// and lines in one SVG stay joined at any zoom. Thin lines are made at least 0.75pt so they print black.
const MIN_LINE = 0.75;
const lineLayer = (rects) => (
  <svg className="rules" viewBox="0 0 612 792">
    {rects.map((r, k) => (
      <rect key={k} x={r[0]} y={r[1]} width={r[2] < 2 ? Math.max(r[2], MIN_LINE) : r[2]} height={r[3] < 2 ? Math.max(r[3], MIN_LINE) : r[3]} />
    ))}
  </svg>
);

// the blank form (lines, printed words, Hindi heading), moved by the page layout
function blank(L, page) {
  const out = [];
  const rects = [[], []];
  page.r.forEach((r) => {
    const at = L.pos(r[1]);
    rects[at.p].push([r[0], at.y, r[2], r[3] + L.ext(r[1], r[3])]);
  });
  rects.forEach((list, p) => list.length && out.push({ p, el: lineLayer(list) }));
  page.w.forEach((w) => {
    const at = L.pos(w[2]);
    out.push({ p: at.p, el: <i className={w[4]} style={{ left: `${w[1]}pt`, top: `${at.y}pt`, fontSize: `${w[3]}pt` }}>{w[0]}</i> });
  });
  if (page.h) {
    out.push({
      p: 0,
      el: (
        <i className="hi" style={{ left: `${page.h[0]}pt`, top: `${page.h[2]}pt`, fontSize: `${page.h[3]}pt`, width: `${page.h[1] - page.h[0]}pt` }}>
          भारतीय प्रौद्योगिकी संस्थान रोपड़
        </i>
      ),
    });
  }
  return out;
}

const yesNo = (v) => (v === 'Yes' ? 0 : v === 'No' ? 1 : -1);
const num = (v) => Number(v) || 0;

// What does not fit on page 1 goes to the annexure page.
function overflow(m) {
  const R = m.form === 'SPS-101(R)';
  return {
    items: m.items.length > 3 || m.items.some((x) => !fits(x.d, W.item)),
    title: wrap(m.title, W.title).length > 3,
    purpose: wrap(m.purpose, W.purpose).length > 3,
    gemReason: R && m.gem === 'No' && wrap(m.gemReason, W.gemReason).length > 2,
    country: R && m.gem === 'No' && !fits(m.country, W.country),
    vendor: !fits(m.vendor, W.vendor),
    qno: !fits(m.qno, W.qno),
  };
}
const annexNeeded = (m) => Object.values(overflow(m)).some(Boolean);

// ---------------------------------------------------------------- page 1
// indenter section, HOD and (SPS-101) the Accounts section
function pageOne(m, F, page, R) {
  const T = F.tk;
  const a = m.acct;
  const over = overflow(m);

  // answers that may take several lines: [x, top, width, text]
  const multi = {
    name: [311, 66, 236, nameDesigDept(m.owner)],
    budget: [311, 78, 236, m.budgetHead + (m.sanctioned !== undefined && m.sanctioned !== '' ? ', Rs. ' + nIN(m.sanctioned) : '')],
    title: [311, 93, 236, over.title ? ANNEX : m.title],
    purpose: [311, 142, 236, over.purpose ? ANNEX : m.purpose],
    cname: [192, F.cons, 112, m.consignee.name],
    caddr: [312, F.cons, 236, m.consignee.addr],
    ...(a ? { head: [449, F.ac[2], 98, a.head] } : {}),
  };
  const lines = Object.fromEntries(Object.entries(multi).map(([k, v]) => [k, wrap(v[3], v[2] - 2)]));

  // how much each table row must grow (two answers in one row: the bigger need wins)
  const rows = {};
  for (const [k, [x, top, w]] of Object.entries(multi)) {
    const row = rowAt(page, x, top, w);
    const extra = growth(top, lines[k].length, row.bottom);
    rows[row.bottom] = Math.max(rows[row.bottom] || 0, extra);
  }
  // payment and delivery are free lines (no table row): each extra line pushes the rest down
  const pay = wrap(m.pay, 300);
  const del = wrap(m.delivery, 165); // stops before the indenter's signature on the right
  rows[F.pay + 11] = (pay.length - 1) * lineH();
  rows[F.del + 11] = (del.length - 1) * lineH();

  const lowest = Math.max(...page.r.map((r) => r[1] + r[3]), ...page.w.map((w) => w[2] + w[3]));
  const breakAt = Math.max(...page.w.filter((w) => w[0] === 'For' && w[2] > F.del).map((w) => w[2])) - 2.5;
  const L = makeLayout(Object.entries(rows).map(([bottom, extra]) => ({ bottom: +bottom, extra })), { breakAt, limit: PAGE_LIMIT, lowest });

  const out = blank(L, page);
  const add = (...x) => out.push(...x.flat(Infinity).filter(Boolean));
  const many = (k, o = {}) => ov(L, multi[k][0], multi[k][1], '', { w: multi[k][2], lines: lines[k], ...o });

  add(ov(L, 128, 42, m.no, { w: 90 }), ov(L, 499, 42, dmy(m.sentAt), { w: 66, al: 'c' }));
  add(many('name'), many('budget'), many('title'), ov(L, 311, 115, 'Rs. ' + nIN(m.total), { w: 236 }));

  add(tick(L, page, T.cat, ['consumables', 'lta', 'non-consumables'].indexOf(m.cat.toLowerCase())));
  add(tick(L, page, T.appr, yesNo(m.approvalEnclosed)));
  add(tick(L, page, T.space, ['Yes', 'No', 'NA'].indexOf(m.space)));
  add(tick(L, page, T.inst, m.install ? (m.install.toLowerCase() === 'required' ? 0 : 1) : -1));
  if (T.res) add(tick(L, page, T.res, yesNo(m.research)));
  add(tick(L, page, T.gem, yesNo(m.gem)));
  add(many('purpose'));

  if (R && m.gem === 'No') {
    add(ov(L, 111, 246.5, '', { w: 433, lines: over.gemReason ? [ANNEX] : wrap(m.gemReason, 431) }));
    add(ov(L, 392, 284, over.country ? ANNEX : m.country, { w: 155 }));
  }
  add(many('cname'), many('caddr'));
  m.modes.forEach((x) => add(tick(L, page, T.modes, MODES.indexOf(plain(x)))));

  add(ov(L, 214, F.nq, String(m.nQuotes), { w: 60 }), ov(L, 377, F.ven, over.vendor ? ANNEX : m.vendor, { w: W.vendor }));
  add(ov(L, 157, F.qn, over.qno ? ANNEX : m.qno, { w: W.qno }), ov(L, 318, F.qn, dstr(m.qdate), { w: 88, al: 'c' }));
  if (over.items) {
    add(ov(L, 131, F.it, `${ANNEX} (${m.items.length} item${m.items.length > 1 ? 's' : ''})`, { w: 260 }), ov(L, 547, F.it, nIN(m.sub), { w: 58, al: 'r' }));
  } else {
    // "01" is already printed on the blank form, so the first serial number is not written again
    m.items.forEach((x, n) => {
      const t = F.it + n * 11.6;
      add(
        n > 0 && ov(L, 103, t, String(n + 1).padStart(2, '0'), { w: 20 }),
        ov(L, 131, t, x.d, { w: W.item }),
        ov(L, 421, t, String(x.q), { w: 26, al: 'r' }),
        ov(L, 483, t, nIN(x.r), { w: 56, al: 'r' }),
        ov(L, 547, t, nIN(x.q * x.r), { w: 58, al: 'r' })
      );
    });
  }
  add(ov(L, 474, F.tax, String(m.tax), { w: 16, al: 'c' }), ov(L, 547, F.tax, nIN(m.total - m.sub), { w: 58, al: 'r' }));
  add(ov(L, 547, F.tot, nIN(m.total), { w: 58, al: 'r', b: 1 }));
  add(ov(L, 236, F.pay, '', { w: 300, lines: pay }), ov(L, 166, F.del, '', { w: 165, lines: del }));

  if (m.sentAt) add(stamp(L, m, { pid: m.ownerId, t: m.sentAt }, 545, F.sig - 19, 'r', 210));
  add(stamp(L, m, m.signs.hod, 96, F.hod - 21, 'l', 230));

  if (a) {
    add(ov(L, 546, F.ac[0], nIN(a.sanctioned), { w: 300, al: 'r' }), ov(L, 546, F.ac[1], nIN(a.available), { w: 300, al: 'r' }));
    add(ov(L, 375, F.ac[2], nIN(a.booked), { w: 160, al: 'r' }), many('head'));
    add(ov(L, 546, F.ac[3], nIN(num(a.available) - num(a.booked)), { w: 300, al: 'r' }));
  }
  if (F.accPage === 0) add(accountsSigns(L, m, F));
  return { out, split: L.split };
}

function accountsSigns(L, m, F) {
  const s = m.signs.accounts || {};
  return [stamp(L, m, s.a_low, 94, F.accSign, 'l', 112), stamp(L, m, s.a_mid, 294, F.accSign, 'c', 160), stamp(L, m, s.a_top, 545, F.accSign, 'r', 160)];
}

// ---------------------------------------------------------------- page 2
// (SPS-101(R)) the Accounts signatures, the Purchase section and the final approval
function pageTwo(m, F, page) {
  const P = F.p2;
  const L = makeLayout([], {});
  const out = blank(L, page);
  const add = (...x) => out.push(...x.flat(Infinity).filter(Boolean));
  if (F.accPage === 1) add(accountsSigns(L, m, F));
  if (m.pur) {
    add(ov(L, 133, P.pg, m.pur.from, { w: 28, fit: 1 }), ov(L, 175, P.pg, m.pur.to, { w: 28, fit: 1 }));
    if (m.pur.cfa !== undefined && m.pur.cfa !== '') {
      add(ov(L, 249, P.rs, nIN(m.pur.cfa), { w: 78, al: 'c', fit: 1 }), ov(L, 399, P.rs, inWords(m.pur.cfa), { w: 138, al: 'c', fit: 1 }));
    }
  }
  const ps = m.signs.purchase || {};
  add(stamp(L, m, ps.p_low, 94, P.lab - 21, 'l', 190), stamp(L, m, ps.p_mid, 315, P.lab - 21, 'c', 190), stamp(L, m, ps.p_top, 536, P.lab - 21, 'r', 190));
  if (m.signs.final) {
    // approved: strike "Not Approved"
    add({ p: 0, el: lineLayer([[488, P.app + 5.6, 57, 0.9]]) }, stamp(L, m, m.signs.final, 545, P.hod - 21, 'r', 220));
  } else if (m.stage === 'REJECTED' && m.rejIdx === 4) {
    // rejected at the final step: strike "Approved"
    add({ p: 0, el: lineLayer([[441, P.app + 5.6, 40, 0.9]]) });
  }
  return out;
}

function Annexure({ m }) {
  const R = m.form === 'SPS-101(R)';
  return (
    <div className="pg">
      <div className="ax">
        <div className="axh">ANNEXURE</div>
        <div className="axs">to {m.form} · File No. {m.no} · Dated {dmy(m.sentAt)}</div>
        <p><b>Indenter:</b> {nameDesigDept(m.owner)}</p>
        <p><b>Name of the item:</b> {m.title}</p>
        <p><b>Purpose:</b> {m.purpose}</p>
        {R && m.gem === 'No' && m.gemReason && <p><b>Reason for non-GeM purchase:</b> {m.gemReason}</p>}
        {R && m.gem === 'No' && m.country && <p><b>Country of origin:</b> {m.country}</p>}
        <p><b>List of items recommended from M/s {m.vendor}</b> against quotation No. {m.qno} dated {dstr(m.qdate)}</p>
        <table>
          <thead>
            <tr><th style={{ width: '40pt' }}>S. No.</th><th>Description</th><th style={{ width: '40pt' }}>Qty.</th><th style={{ width: '62pt' }}>Rate(Rs.)</th><th style={{ width: '70pt' }}>Amt(Rs.)</th></tr>
          </thead>
          <tbody>
            {m.items.map((x, n) => (
              <tr key={n}>
                <td>{String(n + 1).padStart(2, '0')}</td><td>{x.d}</td><td className="r">{x.q}</td><td className="r">{nIN(x.r)}</td><td className="r">{nIN(x.q * x.r)}</td>
              </tr>
            ))}
            <tr><td colSpan={4} className="r">Tax@{m.tax}</td><td className="r">{nIN(m.total - m.sub)}</td></tr>
            <tr><td colSpan={4} className="r"><b>Total</b></td><td className="r"><b>{nIN(m.total)}</b></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

const onPage = (items, p) => Children.toArray(items.filter((x) => x.p === p).map((x) => x.el));

export default function SPS101Layout({ indent }) {
  const m = printModel(indent);
  const F = LAY[m.form];
  if (!F || !FORMDATA[m.form]) return null;
  const R = m.form === 'SPS-101(R)';
  const one = pageOne(m, F, FORMDATA[m.form][0], R);
  return (
    <>
      <div className="pg">{onPage(one.out, 0)}</div>
      {one.split && (
        <div className="pg">
          <i className="r" style={{ left: '88pt', top: '20pt', fontSize: '9.3pt' }}>{m.form} · File No. {m.no} (continued)</i>
          {onPage(one.out, 1)}
        </div>
      )}
      <div className="pg">{onPage(pageTwo(m, F, FORMDATA[m.form][1]), 0)}</div>
      {annexNeeded(m) && <Annexure m={m} />}
    </>
  );
}
