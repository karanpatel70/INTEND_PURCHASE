import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLists } from '../../hooks/useLists.js';
import { useLimits } from '../../hooks/useLimits.js';
import { useFormTemplates } from '../../hooks/useFormTemplate.js';
import { createIndent, getIndent, updateIndent } from '../../api/indents.js';
import { sendWaitingFiles } from '../../api/attachments.js';
import { budgetLookup } from '../../api/budgets.js';
import { validateSection, withTotals } from '@shared/rules.js';
import { inr } from '../../utils/format.js';
import FormRenderer, { initialValues } from '../../components/forms/FormRenderer.jsx';
import Button from '../../components/ui/Button.jsx';
import Icon from '../../components/ui/Icon.jsx';
import Modal from '../../components/ui/Modal.jsx';

// Owner: Rahul. Create a new indent (or edit a draft / returned one: /indents/:id/edit).
// There is NO form-specific code here. The fields come from the chosen form's JSON template.
export default function CreateIndent() {
  const { id } = useParams(); // present when editing
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  const [lists] = useLists();
  const forms = useFormTemplates();
  const { limitFor } = useLimits();

  const [formCode, setFormCode] = useState('');
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [indentNo, setIndentNo] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [kept, setKept] = useState(null);

  // "Sanctioned budget" fills in from the budget of the chosen head (Budgets page). A head with no
  // sanctioned amount fills nothing. A value typed by hand is kept; a value that differs gets a warning.
  const [auto, setAuto] = useState({});
  const lastAuto = useRef(undefined);
  const head = values ? values.budgetHead : undefined;
  useEffect(() => {
    if (head === undefined) return;
    const apply = (amount) => {
      setValues((v) => {
        const untouched = v.sanctioned === '' || v.sanctioned === undefined || v.sanctioned === null || String(v.sanctioned) === String(lastAuto.current);
        lastAuto.current = amount;
        return untouched ? { ...v, sanctioned: amount ?? '' } : v;
      });
      setAuto(amount === undefined ? {} : { sanctioned: amount });
    };
    if (!head) return apply(undefined);
    budgetLookup(head).then((b) => apply(b && b.sanctioned !== null && b.sanctioned !== undefined ? b.sanctioned : undefined)).catch(() => {});
  }, [head]);
  const ctx = { user, lists };
  const toast = (text) => { setMessage(text); setTimeout(() => setMessage(''), 3600); };

  const template = forms.find((f) => f.code === formCode);

  // start: a new form, or load the indent that is being edited
  useEffect(() => {
    if (!forms.length || values) return;
    if (id) {
      getIndent(id).then((i) => {
        setFormCode(i.formCode); setValues({ ...i.data.indenter }); setIndentNo(i.no);
        // a returned indent keeps the limits it was first submitted with (older ones: the limit stored on them)
        if (i.limits) setKept({ all: i.limits });
        else if (i.stage === 'RETURNED') setKept({ applied: i.limitApplied });
      });
    } else {
      setFormCode(forms[0].code);
      setValues(initialValues(forms[0].sections[0], ctx));
    }
  }, [forms, id]);

  if (!template || !values) return null;
  const section = template.sections[0];

  // another form was chosen: keep the answers that still fit, add starting answers for new fields
  function changeForm(code) {
    const next = forms.find((f) => f.code === code);
    setFormCode(code);
    setValues({ ...initialValues(next.sections[0], ctx), ...values });
    setErrors({});
  }
  function setValue(name, value) {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  }

  const withTotal = withTotals(section, values);
  const now = limitFor(template, withTotal);
  const limit = kept?.all?.[now.rule] !== undefined ? { ...now, amount: kept.all[now.rule] }
    : kept?.applied ? { ...now, amount: kept.applied } : now;
  const overLimit = withTotal.total > limit.amount;

 async function save(submit, confirmed = false) {
    if (submit) {
      const found = validateSection(section, withTotal);
      setErrors(found);
      if (Object.keys(found).length) {
        toast('Some fields need attention. They are marked in red.');
        return setTimeout(() => document.querySelector('.field.bad')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      }
      if (overLimit) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return toast("The total is above this form's limit.");
      }
      if (!confirmed) return setConfirm(true);
    }
    try {
      const data = { indenter: withTotal };
      const saved = id ? await updateIndent(id, user, formCode, data, submit) : await createIndent(user, formCode, data, submit);
      const failed = await sendWaitingFiles(saved.id, withTotal.docs);
      if (failed.length) toast(`Saved, but these files were not uploaded: ${failed.join(', ')}`);
      if (submit) {
        toast(`${saved.no} sent for approval`);
        navigate(`/indents/${saved.id}`);
      } else {
        toast('Draft saved');
        navigate('/', { state: { tab: 'mine' } });
      }
    } catch (err) {
      if (err.errors) setErrors(err.errors);
      toast(err.message);
    }
  }

  return (
    <>
      <div className="crumb"><Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>Dashboard</Link> / {id ? 'Edit indent' : 'Create indent'}</div>

      <div className="formhead">
        <div>
          <h1>{id ? 'Edit ' + indentNo : 'Create indent'}</h1>
          <div className="muted">You fill the Indenter section. Accounts and Purchase fill their sections later.</div>
        </div>
        <div className="field" style={{ margin: 0, minWidth: 'min(100%,420px)' }}>
          <label className="lbl" htmlFor="form">Form</label>
          <select id="form" className="sel" value={formCode} onChange={(e) => changeForm(e.target.value)}>
            {forms.map((f) => <option key={f.code} value={f.code}>{f.name}</option>)}
          </select>
        </div>
      </div>

      {overLimit ? (
        <div className="alert warn mb16" role="alert">
          <Icon name="info" size={18} />
          <span><b>{inr(withTotal.total)} is above the {template.code} limit of {inr(limit.amount)}.</b> Pick another form from the list, or split the purchase.</span>
        </div>
      ) : (
        <div className="alert info mb16"><Icon name="info" size={18} /><span>{template.note}</span></div>
      )}

      <FormRenderer template={template} sectionKey="indenter" numberStart={1} values={values} onChange={setValue} errors={errors} ctx={ctx} auto={auto} />
      <FormRenderer template={template} sectionKey="accounts" numberStart={6} state="locked" lockNote="filled by Accounts" values={{}} onChange={() => {}} ctx={ctx} />
      <FormRenderer template={template} sectionKey="purchase" numberStart={7} state="locked" lockNote="filled by Purchase" values={{}} onChange={() => {}} ctx={ctx} />

      <div className="stickybar">
        <div className="in">
          <div className="muted small">Total <b>{inr(withTotal.total)}</b></div>
          <div className="row">
            <Button variant="sec" onClick={() => save(false)}>Save draft</Button>
            <Button variant="gold" onClick={() => save(true)}>Submit to HOD</Button>
          </div>
        </div>
      </div>
        {confirm && (
        <Modal
          title="Submit to HOD?" onClose={() => setConfirm(false)}
          footer={<>
            <Button variant="sec" onClick={() => setConfirm(false)}>No, go back</Button>
            <Button variant="gold" onClick={() => { setConfirm(false); save(true, true); }}>Yes, submit</Button>
          </>}
        >
          <p style={{ margin: 0 }}>Send this indent to your HOD for approval? You cannot edit it after it is sent, unless it is returned to you.</p>
        </Modal>
      )}
      {message && <div className="toast"><Icon name="check" size={18} />{message}</div>}
    </>
  );
}
