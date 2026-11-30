import { printModel, PO_STD_TERMS, poDefaultCc, lines } from '../printModel.js';
import { dmy, dstr, hm, nUS, inWords, poDate } from '../printHelper.js';
import { headerValue } from '@shared/poHeader.js';

// The purchase order (or work order) letter, A4, laid out like the letters the S&P section sends.
// Opened from the preview page with ?kind=po.
export default function POLetter({ indent }) {
  const m = printModel(indent);
  const o = m.po || {};
  const s = m.signs.po || {};
  const sg = s.p_top || s.p_mid || s.p_low;
  const signer = sg ? m.person(sg.pid) : null;

  const items = (o.items || []).filter((x) => x && String(x.desc || '').trim()).map((x) => ({ d: x.desc, q: Number(x.qty) || 0, r: Number(x.rate) || 0 }));
  const rows = items.length ? items : m.items;
  const pct = o.gstPct !== undefined && o.gstPct !== '' ? Number(o.gstPct) : Number(m.tax) || 0;
  const sub = rows.reduce((t, x) => t + x.q * x.r, 0);
  const gst = Math.round(sub * pct) / 100;
  const total = Math.round(sub + gst);
  const work = o.kind === 'Work order';
  const std = lines(o.std).length ? lines(o.std) : PO_STD_TERMS;
  const cc = lines(o.cc).length ? lines(o.cc) : poDefaultCc(m.owner);
  const qno = o.qno !== undefined ? o.qno : m.qno;
  const qdate = o.qdate !== undefined ? o.qdate : m.qdate;

  return (
    <div className="po">
      {/* the header filled in this PO form; older POs without it print the standard one */}
      <div className="po-gst">GSTIN: {headerValue('hdrGstin', o)}</div>
      <div className="po-head">
        <div className="hi2">{headerValue('hdrHindi', o)}</div>
        <div className="en">{headerValue('hdrEnglish', o)}</div>
        <div className="hi2">{headerValue('hdrPlace', o)}</div>
        <div className="ph">{headerValue('hdrContact', o)}</div>
      </div>
      <div className="po-row"><span>Ref. No: {o.ref || m.poNumber || ''}</span><span>Date: {poDate(o.date)}</span></div>
      <div className="po-to">
        <b>M/s {o.vendor || m.vendor},</b>
        {lines(o.vendorAddr).map((l, k) => <span key={k}><br /><b>{l}</b></span>)}
      </div>
      <div className="po-sub"><b>Subject: {work ? 'Work order' : 'Purchase order'} for {o.subject || m.title}</b></div>
      <p className="po-p">
        With reference to the Quotation No. {qno} dated {dstr(qdate)}, kindly {work ? 'execute the following work' : 'supply the following items'} in
        this Institute on the terms and conditions given below:
      </p>
      <table className="po-t">
        <thead>
          <tr>
            <th style={{ width: '36pt' }}>Sl. No.</th><th>Description</th><th style={{ width: '34pt' }}>Qty.</th>
            <th style={{ width: '70pt' }}>Unit Price (INR)</th><th style={{ width: '76pt' }}>Amount (INR)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x, n) => (
            <tr key={n}>
              <td className="c">{n + 1}</td><td>{x.d}</td><td className="c">{x.q}</td><td className="r">₹{nUS(x.r)}</td><td className="r">₹{nUS(x.q * x.r)}</td>
            </tr>
          ))}
          <tr><td colSpan={4} className="r"><b>Sub Total</b></td><td className="r"><b>₹{nUS(sub)}</b></td></tr>
          <tr><td colSpan={4} className="r">GST@{pct}%</td><td className="r">₹{nUS(gst)}</td></tr>
          <tr><td colSpan={4} className="r"><b>Total</b></td><td className="r"><b>₹{nUS(total)}</b></td></tr>
        </tbody>
      </table>
      <p className="po-w">(Rupees {inWords(total)} Only)</p>
      <div className="po-sign">
        <div className="dsg">
          {signer ? <>Digitally signed by {signer.name}<br />{signer.desig ? signer.desig + ', ' : ''}{dmy(sg.t)} {hm(sg.t)}</> : <>&nbsp;<br />&nbsp;</>}
        </div>
        <b>{o.signer || 'Assistant Registrar (S&P)'}</b>
      </div>
      <div className="po-tc">
        <b><u>Terms &amp; Conditions:</u></b>
        <p>1. FOR : {o.deliverTo || ''}</p>
        <p>2. GST: {o.gst || 'Included'}.</p>
        <p>3. Delivery &amp; Installation : {o.deliveryBy || ''}{o.byDate ? `, positively by ${dstr(o.byDate)}` : ''}.</p>
        <p>4. Payment : {o.payment || ''}</p>
        {std.map((t, n) => <p key={n}>{5 + n}. {t}</p>)}
        {o.terms && <p>{5 + std.length}. {o.terms}</p>}
        <p><b><u>Note:You are requested to display your Company's PAN &amp; GST No. on the invoice alongwith the PAN and GST of the Buyer.</u></b></p>
      </div>
      <div className="po-cc">
        <b><u>CC to:</u></b>
        {cc.map((t, n) => <p key={n}>{n + 1}. {t}</p>)}
      </div>
    </div>
  );
}
