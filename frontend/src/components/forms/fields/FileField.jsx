import { useRef, useState } from 'react';
import Field from '../../ui/Field.jsx';
import Icon from '../../ui/Icon.jsx';
import Button from '../../ui/Button.jsx';
import { rememberFile, forgetFile, waitingFile, viewLocalFile, viewAttachment, listAttachments } from '../../../api/attachments.js';

const MAX_BYTES = 10 * 1024 * 1024; 


export default function FileField({ field, value, onChange, error, readOnly, className, ctx }) {
  const files = value || [];
  const input = useRef(null);
  const [note, setNote] = useState('');

  function onPick(e) {
    const picked = [...e.target.files];
    const tooBig = picked.filter((f) => f.size > MAX_BYTES);
    const good = picked.filter((f) => f.size <= MAX_BYTES);
    setNote(tooBig.length ? `${tooBig.map((f) => f.name).join(', ')}: over 10 MB, not added.` : '');
    good.forEach(rememberFile);
    onChange(field.name, [
      ...files,
      ...good.map((f) => ({ n: f.name, s: Math.max(1, Math.round(f.size / 1024)) + ' KB', b: f.size, by: ctx.user.id })),
    ]);
    e.target.value = '';
  }
  // open the file in a new tab: a file picked just now is shown from the browser, an uploaded one from the server
  async function open(d) {
    setNote('');
    const local = waitingFile(d);
    if (local) return viewLocalFile(local);
    try {
      const stored = ctx.indentId ? (await listAttachments(ctx.indentId)).find((f) => f.fileName === d.n) : null;
      if (!stored) return setNote(`${d.n} was not uploaded, so it cannot be opened.`);
      await viewAttachment(stored);
    } catch (err) {
      setNote(err.message);
    }
  }
  function remove(k) {
    forgetFile(files[k]);
    onChange(field.name, files.filter((_, x) => x !== k));
  }

  return (
    <Field label={null} error={error} className={className}>
      {!readOnly && (
        <div className="drop" onClick={() => input.current.click()} tabIndex={0} role="button">
          <Icon name="upload" size={22} />
          <div><b>{field.label}</b></div>
          <div className="xs">PDF, up to 10 MB each. Click to add a file. Click a file below to open it.</div>
          <input ref={input} type="file" multiple hidden onChange={onPick} />
        </div>
      )}
      {note && <div className="xs" style={{ marginTop: 6, color: '#b91c1c' }}>{note}</div>}
      <ul className="docs">
        {files.map((d, k) => (
          <li key={k}>
            <button type="button" className="ico" title={`Open ${d.n}`} aria-label={`Open ${d.n}`} onClick={() => open(d)} style={{ border: 0, cursor: 'pointer' }}><Icon name="file" size={18} /></button>
            <div className="grow"><b className="link" role="button" tabIndex={0} onClick={() => open(d)} onKeyDown={(e) => e.key === 'Enter' && open(d)} style={{ cursor: 'pointer' }}>{d.n}</b><div className="xs muted">{d.s}</div></div>
            {!readOnly && <Button variant="sec" size="sm" icon="x" onClick={() => remove(k)} aria-label={`Remove ${d.n}`} />}
          </li>
        ))}
      </ul>
    </Field>
  );
}
