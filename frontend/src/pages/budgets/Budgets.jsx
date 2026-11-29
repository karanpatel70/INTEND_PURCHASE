import { useEffect, useState } from 'react';
import { listBudgets, budgetHistory, editBudget } from '../../api/budgets.js';
import { inr, fmt } from '../../utils/format.js';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Icon from '../../components/ui/Icon.jsx';
import AmountHint from '../../components/ui/AmountHint.jsx';
import { useUI } from '../../context/UIContext.jsx';

// Admin and Accounts: the money of every budget head. Changing an amount needs the password.
// The department of a head is chosen when the head is added (Control panel).
// Booked = money taken by indents that Accounts approved. Available = sanctioned - booked.
// The forms fill "Sanctioned budget" (and the Accounts section) from here; a head with no sanctioned amount fills nothing.
const KIND = { sanction: 'Sanctioned amount set', adjust: 'Available amount changed', booked: 'Booked by an indent', released: 'Given back' };

// money going out of the budget (red) or coming back (green)
const out = (e) => e.kind === 'booked' || (e.kind === 'adjust' && e.amount < 0);
const back = (e) => e.kind === 'released' || (e.kind === 'adjust' && e.amount > 0);

export default function Budgets() {
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);       // the budget being edited
  const [hist, setHist] = useState(null);       // { budget, entries }
  const { toast } = useUI();
  const load = () => listBudgets().then(setRows);
  useEffect(() => { load(); }, []);

  async function openHistory(b) {
    setHist({ budget: b, entries: await budgetHistory(b.id) });
  }

  if (!rows) return null;
  return (
    <>
      <div className="hello">
        <div>
          <h1>Budgets</h1>
          <div className="muted">Sanctioned amount of every budget head. Indents take money from it when Accounts approves them, and give it back if they are cancelled or rejected.</div>
        </div>
      </div>
      <div className="card" style={{ padding: 18 }}>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Budget head</th><th>Department</th><th style={{ textAlign: 'right' }}>Sanctioned</th>
                <th style={{ textAlign: 'right' }}>Booked</th><th style={{ textAlign: 'right' }}>Available</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} style={{ cursor: 'default' }}>
                  <td><b>{b.head}</b></td>
                  <td>{b.department || <span className="muted">All departments</span>}</td>
                  <td className="tnum" style={{ textAlign: 'right' }}>{b.sanctioned === null ? <span className="muted">Not set</span> : inr(b.sanctioned)}</td>
                  <td className="tnum" style={{ textAlign: 'right' }}>{inr(b.booked)}</td>
                  <td className="tnum" style={{ textAlign: 'right', color: b.available !== null && b.available < 0 ? 'var(--red)' : undefined }}>
                    {b.available === null ? '' : inr(b.available)}
                  </td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    <Button variant="sec" size="sm" onClick={() => setEdit(b)}>Edit budget</Button>{' '}
                    <Button variant="sec" size="sm" icon="list" onClick={() => openHistory(b)}>History</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {edit && <EditDialog budget={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); toast('Budget saved'); }} />}
      {hist && (
        <Modal title={`History · ${hist.budget.head}`} onClose={() => setHist(null)} footer={<Button variant="sec" onClick={() => setHist(null)}>Close</Button>}>
          {hist.entries.length === 0 && <div className="muted">Nothing has happened to this budget yet.</div>}
          <ul className="docs" style={{ margin: 0 }}>
            {hist.entries.map((e) => (
              <li key={e.id} style={{ alignItems: 'flex-start' }}>
                <div className="grow">
                  <b>{KIND[e.kind] || e.kind}{e.indent ? ` · ${e.indent}` : ''}</b>
                  <div className="xs muted">{fmt(e.at)}{e.by ? ` · ${e.by}` : ''}{e.note ? ` · ${e.note}` : ''}</div>
                </div>
                <b className="tnum" style={{ color: out(e) ? 'var(--red)' : back(e) ? 'var(--green)' : undefined }}>
                  {out(e) ? '− ' : back(e) ? '+ ' : ''}{inr(Math.abs(e.amount))}
                </b>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

// Change the sanctioned amount and/or the available amount (an available change is kept as an adjustment).
function EditDialog({ budget, onClose, onSaved }) {
  const extra = (budget.available ?? 0) - ((budget.sanctioned ?? 0) - budget.booked); // earlier adjustments
  const [sanctioned, setS] = useState(budget.sanctioned ?? '');
  const [available, setA] = useState(budget.available ?? '');
  const [note, setNote] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // the available amount follows the sanctioned amount until it is typed by hand
  const [typed, setTyped] = useState(false);
  const onSanctioned = (v) => {
    setS(v);
    if (!typed && v !== '') setA(Number(v) - budget.booked + extra);
  };
  async function save() {
    setError('');
    try {
      await editBudget({ head: budget.head, sanctioned: Number(sanctioned), available: available === '' ? undefined : Number(available), note, password });
      onSaved();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <Modal
      title={`Edit budget · ${budget.head}`} onClose={onClose}
      footer={<><Button variant="sec" onClick={onClose}>Cancel</Button><Button disabled={sanctioned === '' || Number(sanctioned) < 0 || !password} onClick={save}>Save</Button></>}
    >
      <div className="field">
        <label className="lbl req" htmlFor="sa">Sanctioned amount (₹)</label>
        <input id="sa" className="inp" type="number" min="0" value={sanctioned} onChange={(e) => onSanctioned(e.target.value)} />
        <AmountHint value={sanctioned} />
      </div>
      <div className="field">
        <label className="lbl" htmlFor="av">Available amount (₹)</label>
        <input id="av" className="inp" type="number" value={available} onChange={(e) => { setTyped(true); setA(e.target.value); }} />
        <AmountHint value={available} />
        <div className="xs muted">Booked by indents now: {inr(budget.booked)}. Change this only to correct the available money; the change is kept in the history.</div>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="sn">Note (optional)</label>
        <input id="sn" className="inp" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Budget for 2026-27" />
      </div>
      <div className="field">
        <label className="lbl req" htmlFor="sp">Your password</label>
        <input id="sp" className="inp" type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      </div>
      {error && <div className="alert bad"><Icon name="info" size={18} /><span>{error}</span></div>}
    </Modal>
  );
}
