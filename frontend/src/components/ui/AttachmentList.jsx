import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import Button from './Button.jsx';
import { listAttachments, downloadAttachment, viewAttachment } from '../../api/attachments.js';

// The files attached to one indent, with View and Download buttons for each.
// `names` is the list typed into the form (name and size only). Older indents have names but no stored file.
export default function AttachmentList({ indentId, names = [], people = {} }) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    listAttachments(indentId).then(setFiles).catch(() => setFiles([]));
  }, [indentId]);
  if (!files) return null;

  const kb = (bytes) => Math.max(1, Math.round((bytes || 0) / 1024)) + ' KB';
  const stored = files.map((f) => f.fileName);
  const nameOnly = names.filter((d) => !stored.includes(d.n));

  async function run(action, f) {
    setError('');
    try { await action(f); } catch (err) { setError(err.message); }
  }

  return (
    <>
      {error && <div className="xs" style={{ margin: '8px 18px', color: '#b91c1c' }}>{error}</div>}
      <ul className="docs">
        {files.map((f) => {
          const by = people[String(f.uploadedById)];
          return (
            <li key={f.id}>
              <div className="ico"><Icon name="file" size={18} /></div>
              <div className="grow"><b>{f.fileName}</b><div className="xs muted">{kb(f.sizeBytes)} · added by {by ? by.name : 'the indenter'}</div></div>
              <div className="row" style={{ gap: 6 }}>
                <Button variant="sec" size="sm" onClick={() => run(viewAttachment, f)}>View</Button>
                <Button variant="sec" size="sm" onClick={() => run(downloadAttachment, f)}>Download</Button>
              </div>
            </li>
          );
        })}
        {nameOnly.map((d) => (
          <li key={d.n}>
            <div className="ico"><Icon name="file" size={18} /></div>
            <div className="grow"><b>{d.n}</b><div className="xs muted">{d.s} · name only, the file was not uploaded</div></div>
          </li>
        ))}
        {!files.length && !nameOnly.length && <li className="muted">No files were attached.</li>}
      </ul>
    </>
  );
}