import { useEffect, useState } from 'react';
import { getPoHeader, savePoHeader } from '../../api/orders.js';
import { PO_HEADER_DEFAULTS, PO_HEADER_LABELS } from '@shared/poHeader.js';
import { useUI } from '../../context/UIContext.jsx';
import Field from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';

// Admin / Purchase: the top of the purchase order letter. Saved once; every new PO form starts with it,
// and Purchase can still change it inside one PO form if that order needs something different.
export default function POHeader() {
  const { toast } = useUI();
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { getPoHeader().then((h) => { setSaved(h); setDraft(h); }); }, []);
  if (!draft) return null;
  const changed = Object.keys(PO_HEADER_DEFAULTS).some((k) => (draft[k] || '') !== (saved[k] || ''));

  async function save() {
    setError('');
    try {
      const h = await savePoHeader(draft);
      setSaved(h); setDraft(h);
      toast('PO header saved. New PO forms will use it.');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="hello"><div><h1>PO header</h1><div className="muted">The top of every purchase order letter. New PO forms start with these lines; Purchase can still change them in one PO form.</div></div></div>
      <div className="card dtl" style={{ maxWidth: 900 }}>
        <div className="fgrid">
          {Object.keys(PO_HEADER_DEFAULTS).map((k) => (
            <Field key={k} label={PO_HEADER_LABELS[k]} htmlFor={k} className={k === 'hdrContact' ? 'fw-full' : 'fw-half'}>
              <input id={k} className="inp" value={draft[k] || ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        {error && <div className="alert bad mb16" role="alert">{error}</div>}
        <div className="row" style={{ gap: 8 }}>
          <Button disabled={!changed} onClick={save}>Save header</Button>
          <Button variant="sec" disabled={!changed} onClick={() => setDraft(saved)}>Undo changes</Button>
          <Button variant="sec" onClick={() => setDraft({ ...PO_HEADER_DEFAULTS })}>Restore IIT Ropar default</Button>
        </div>

        <div className="sechead">Preview</div>
        <div style={{ border: '1px solid #d6deda', borderRadius: 6, padding: '14px 18px', background: '#fff', color: '#111', fontFamily: '"Times New Roman", serif' }}>
          <div style={{ textAlign: 'right', fontSize: 11, fontWeight: 700 }}>GSTIN: {draft.hdrGstin}</div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{draft.hdrHindi}</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{draft.hdrEnglish}</div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{draft.hdrPlace}</div>
            <div style={{ fontSize: 11, fontWeight: 700 }}>{draft.hdrContact}</div>
          </div>
        </div>
      </div>
    </>
  );
}
