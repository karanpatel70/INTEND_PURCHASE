import Field from '../../ui/Field.jsx';
import { todayStr } from '../../../utils/format.js';

// A date box. "notFuture" greys out days after today; "notBefore": "date" greys out days before that field
// (or before today while that field is empty). The same rules are checked again on save (shared/rules.js).
export default function DateField({ field, values = {}, value, onChange, error, readOnly, className }) {
  const max = field.notFuture ? todayStr() : undefined;
  const min = field.notBefore ? values[field.notBefore] || todayStr() : undefined;
  return (
    <Field label={field.label} error={error} required={field.required} className={className}>
      <input className="inp" type="date" value={value ?? ''} min={min} max={max} disabled={readOnly} onChange={(e) => onChange(field.name, e.target.value)} />
    </Field>
  );
}
