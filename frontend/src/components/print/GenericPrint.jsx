import { isVisible } from '@shared/rules.js';
import { inr, dstr } from '../../utils/format.js';

// Owner: Rahul. A plain printable record built from the form template and the saved answers.
// It works for EVERY form, so a new form can be printed before anyone designs a special layout.
const text = (f, v) => {
  if (Array.isArray(v) && f.type === 'checkboxes') return v.join(', ');
  if (f.type === 'checkbox') return v ? 'Yes' : 'No';
  if (f.format === 'inr') return inr(v);
  if (f.type === 'date') return dstr(v);
  return v ?? '';
};

export default function GenericPrint({ template, indent }) {
  return (
    <div className="record">
      <h2>{template.name}</h2>
      <p style={{ textAlign: 'center' }}>File No. {indent.no} · {indent.people[indent.by].name}</p>
      {template.sections.filter((s) => s.fields.length && indent.data[s.key]).map((s) => {
        const values = indent.data[s.key];
        return (
          <div key={s.key}>
            <h3 style={{ margin: '18px 0 6px' }}>{s.title}</h3>
            <table>
              <tbody>
                {s.fields.filter((f) => f.type !== 'display' && f.type !== 'file' && isVisible(f, values)).map((f) =>
                  f.type === 'items-table' ? (
                    <tr key={f.name}>
                      <th>{f.label}</th>
                      <td>{(values[f.name] || []).map((r, k) => <div key={k}>{k + 1}. {r.desc} x {r.qty} @ {inr(r.rate)}</div>)}</td>
                    </tr>
                  ) : (
                    <tr key={f.name}><th style={{ width: '40%' }}>{f.label}</th><td>{text(f, values[f.name])}</td></tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
