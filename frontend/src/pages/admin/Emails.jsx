import { useEffect, useRef, useState } from 'react';
import { getMails, saveMail, resetMail, previewMail } from '../../api/admin.js';
import Button from '../../components/ui/Button.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { Chip } from '../../components/ui/StatusChip.jsx';

// Admin: the emails the system sends. Pick a type, change its subject and text, see the preview.
// Words in {curly brackets} are filled in when the mail goes out; a line whose words are all empty
// is left out. {link} on its own line becomes an "Open" button.
const VAR_HELP = {
  name: 'the person who gets the mail', indentNo: 'indent number', title: 'name of the item', by: 'who did it',
  remark: 'remark or reason', step: 'the stage it is at now', po: 'purchase order number', days: 'number of days',
  dueDate: 'delivery date', person: 'who signed up', email: 'email address', role: 'role asked for',
  password: 'first password (only when one was made)', link: 'button to open the page',
};

export default function Emails() {
  const [list, setList] = useState(null);
  const [type, setType] = useState('');
  const [draft, setDraft] = useState({ subject: '', body: '' });
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const bodyRef = useRef(null);
  const toast = (text) => { setMessage(text); setTimeout(() => setMessage(''), 3600); };

  const load = (keep) => getMails().then((rows) => {
    setList(rows);
    const t = rows.find((r) => r.type === (keep || rows[0].type));
    setType(t.type);
    setDraft({ subject: t.subject, body: t.body });
  });
  useEffect(() => { load(); }, []);

  // the preview follows the text (after a short pause in typing)
  useEffect(() => {
    if (!type) return undefined;
    const timer = setTimeout(() => previewMail(draft).then(setPreview).catch(() => {}), 300);
    return () => clearTimeout(timer);
  }, [draft, type]);

  if (!list) return null;
  const current = list.find((r) => r.type === type);
  const changed = draft.subject !== current.subject || draft.body !== current.body;

  function choose(t) {
    if (changed && !window.confirm('Your changes to this mail are not saved. Leave them?')) return;
    const row = list.find((r) => r.type === t);
    setType(t);
    setDraft({ subject: row.subject, body: row.body });
    setError('');
  }
  function insert(v) {
    const el = bodyRef.current;
    const at = el ? el.selectionStart : draft.body.length;
    const body = draft.body.slice(0, at) + `{${v}}` + draft.body.slice(el ? el.selectionEnd : at);
    setDraft({ ...draft, body });
    setTimeout(() => { if (el) { el.focus(); el.selectionStart = el.selectionEnd = at + v.length + 2; } }, 0);
  }
  async function save() {
    setError('');
    try {
      await saveMail(type, draft);
      await load(type);
      toast('Email saved');
    } catch (e) {
      setError(e.message);
    }
  }
  async function restore() {
    if (!window.confirm('Put back the original text of this mail?')) return;
    await resetMail(type);
    await load(type);
    toast('Original text restored');
  }

  return (
    <>
      <div className="hello">
        <div>
          <h1>Emails</h1>
          <div className="muted">The emails the system sends. Choose one, change its subject and text, and check the preview before saving.</div>
        </div>
      </div>
      <div className="card" style={{ padding: 18 }}>
        <div className="fgrid">
          <div className="fw-half">
            <label className="lbl" htmlFor="mt">Email</label>
            <select id="mt" className="sel" value={type} onChange={(e) => choose(e.target.value)}>
              {list.map((r) => <option key={r.type} value={r.type}>{r.label}{r.edited ? ' (edited)' : ''}</option>)}
            </select>
          </div>
          <div className="fw-half">
            <label className="lbl">Sent to</label>
            <div style={{ padding: '10px 0' }}>{current.to} {current.edited && <Chip tone="amber">Edited</Chip>}</div>
          </div>
        </div>

        <div className="field">
          <label className="lbl req" htmlFor="ms">Subject</label>
          <input id="ms" className="inp" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
        </div>
        <div className="field">
          <label className="lbl req" htmlFor="mb">Text</label>
          <textarea id="mb" ref={bodyRef} className="txt" rows={10} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          <div className="xs muted">Leave an empty line between paragraphs. Click a word below to put it where the cursor is.</div>
        </div>
        <div className="lchips mb16">
          {current.vars.map((v) => (
            <button key={v} type="button" className="lchip" style={{ cursor: 'pointer' }} title={VAR_HELP[v] || ''} onClick={() => insert(v)}>
              {`{${v}}`}<span className="muted">&nbsp;· {VAR_HELP[v] || ''}</span>
            </button>
          ))}
        </div>

        {error && <div className="alert bad mb16"><Icon name="info" size={18} /><span>{error}</span></div>}
        <div className="row wrap" style={{ gap: 8 }}>
          <Button disabled={!changed} onClick={save}>Save email</Button>
          <Button variant="sec" disabled={!changed} onClick={() => setDraft({ subject: current.subject, body: current.body })}>Undo changes</Button>
          <Button variant="sec" disabled={!current.edited} onClick={restore}>Restore original text</Button>
        </div>
      </div>

      {preview && (
        <div className="card" style={{ padding: 18, marginTop: 16 }}>
          <h3 style={{ margin: 0 }}>Preview</h3>
          <div className="muted small mb16">With example values. Subject: <b>{preview.subject}</b></div>
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} style={{ width: '100%', height: 320, border: '1px solid var(--line)', borderRadius: 8, background: '#fff' }} />
        </div>
      )}
      {message && <div className="toast"><Icon name="check" size={18} />{message}</div>}
    </>
  );
}
