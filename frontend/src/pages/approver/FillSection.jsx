import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLists } from '../../hooks/useLists.js';
import { useFormTemplate } from '../../hooks/useFormTemplate.js';
import { doAction, getIndent } from '../../api/indents.js';
import { stages, SECTION_NAMES } from '@shared/workflow.js';
import { validateSection, withTotals } from '@shared/rules.js';
import FormRenderer, { SectionView, initialValues } from '../../components/forms/FormRenderer.jsx';
import Button from '../../components/ui/Button.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { PO_STD_TERMS, poDefaultCc } from '../../components/print/printModel.js';
import { budgetLookup } from '../../api/budgets.js';
import { getPoHeader } from '../../api/orders.js';
import { todayStr } from '../../utils/format.js';
import { useUI } from '../../context/UIContext.jsx';

// Answers copied from the indenter section, so the approver does not type them again.
// The PO also starts with the standard terms and the usual CC list (they can be edited).
// Accounts: the numbers of the budget head (Budgets page) and the indent total as the amount to book.
// Purchase: the financial sanction sought is the indent total.
function prefillFor(key, indent, budget, header) {
  const d = indent.data.indenter;
  if (key === 'accounts') {
    const set = budget && budget.sanctioned !== null && budget.sanctioned !== undefined;
    return { head: d.budgetHead, booked: indent.total, ...(set ? { sanctioned: budget.sanctioned, available: budget.available } : {}) };
  }
  if (key === 'purchase') return { cfa: indent.total };
  if (key === 'po') {
    return {
      ...(header || {}), // the saved PO header (PO header page); can be changed for this PO
      date: todayStr(),
      subject: d.title, vendor: d.vendor, qno: d.qno, qdate: d.qdate, items: d.items, gstPct: d.tax, deliverTo: d.caddr,
      std: PO_STD_TERMS.join('\n'), cc: poDefaultCc(indent.people[indent.by]).join('\n'),
    };
  }
  return {};
}

// Owner: Rahul. ONE page for the Accounts, Purchase and PO sections. The indent's current step says which
// section this person fills (shared/workflow.js: "fillSection"). The other sections are shown locked.
// Saving checks the form, saves the section, then goes back to the indent page.
export default function FillSection() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [lists] = useLists();
  const [indent, setIndent] = useState(null);
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const { toast } = useUI();
  const [auto, setAuto] = useState({}); // values filled in automatically (a changed one gets a warning)
  const lastHead = useRef(undefined);
  const template = useFormTemplate(indent && indent.formCode);
  const ctx = { user, lists, indentId: id };

  useEffect(() => {
    getIndent(id).then(setIndent).catch(() => setIndent(false));
  }, [id]);

  const key = indent && stages[indent.stage].fillSection;
  const section = template && key ? template.sections.find((s) => s.key === key) : null;

  // the starting answers: what is already saved, or the defaults of the section
  useEffect(() => {
    if (!indent || !section || values) return;
    const start = (budget, header) => {
      const filled = prefillFor(key, indent, budget, header);
      setAuto(key === 'po' ? {} : filled);
      // a saved answer wins over a filled one, but an empty saved answer does not
      const saved = Object.fromEntries(Object.entries(indent.data[key] || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));
      lastHead.current = saved.head || filled.head;
      setValues({ ...initialValues(section, ctx), ...filled, ...saved });
    };
    if (key === 'accounts') budgetLookup(indent.data.indenter.budgetHead).then(start).catch(() => start(null));
    else if (key === 'po') getPoHeader().then((h) => start(null, h)).catch(() => start(null));
    else start(null);
  }, [indent, section]);

  // Accounts chose another budget head: its sanctioned and available amounts are filled in
  // (an amount typed by hand is kept). A head with no sanctioned amount empties them.
  const accHead = key === 'accounts' && values ? values.head : undefined;
  useEffect(() => {
    if (accHead === undefined || accHead === lastHead.current) return;
    lastHead.current = accHead;
    budgetLookup(accHead).then((b) => {
      const set = b && b.sanctioned !== null && b.sanctioned !== undefined;
      const next = { sanctioned: set ? b.sanctioned : '', available: set ? b.available : '' };
      setValues((v) => {
        const out = { ...v };
        for (const k of ['sanctioned', 'available']) {
          const untouched = v[k] === '' || v[k] === undefined || v[k] === null || String(v[k]) === String(auto[k]);
          if (untouched) out[k] = next[k];
        }
        return out;
      });
      setAuto((a) => ({ ...a, head: accHead, sanctioned: set ? b.sanctioned : undefined, available: set ? b.available : undefined }));
    }).catch(() => {});
  }, [accHead]);

  if (indent === false) return <div className="empty"><b>Indent not found</b>It may have been deleted.</div>;
  if (!indent || !template) return null;
  if (!key || indent.holder !== user.id) {
    return <div className="empty"><b>Nothing to fill</b>This indent is not waiting for you.</div>;
  }
  if (!values) return null;

  const filledNote = (k) => (indent.data[k] ? 'Filled by ' + indent.people[indent.data[k].by].name : 'Not filled yet');

  function setValue(name, value) {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  }

  async function save() {
    const found = validateSection(section, withTotals(section, values));
    setErrors(found);
    if (Object.keys(found).length) {
      toast('Some fields need attention. They are marked in red.', 'error');
      return setTimeout(() => document.querySelector('.field.bad')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    }
    await doAction(id, 'fill', { section: key, values });
        navigate(`/indents/${id}`, { state: { toast: `${SECTION_NAMES[key]} section saved` } });
  }

  const locked = (k) => (
    <FormRenderer key={k} template={template} sectionKey={k} state="locked" lockNote={filledNote(k)} values={indent.data[k] || {}} onChange={() => {}} ctx={ctx} />
  );
  const showPO = key === 'po' || indent.data.po;

  return (
    <>
      <div className="crumb">
        <Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>Dashboard</Link> /{' '}
        <Link to={`/indents/${id}`} style={{ textDecoration: 'none', color: 'inherit' }}>{indent.no}</Link> / Fill form
      </div>
      <div className="newtab">
        <Icon name="file" size={20} />
        <div>
          <b>Fill form · {indent.no} · {indent.formCode}</b>
          <div className="small muted">Only the {SECTION_NAMES[key]} section can be edited. After you save, the indent page opens again.</div>
        </div>
      </div>

      <SectionView section={template.sections[0]} values={indent.data.indenter} indent={indent} ctx={ctx} />
      {['accounts', 'purchase'].map((k) =>
        k === key
          ? <FormRenderer key={k} template={template} sectionKey={k} state="editing" values={values} onChange={setValue} errors={errors} ctx={ctx} auto={auto} />
          : locked(k)
      )}
      {showPO && (key === 'po'
        ? <FormRenderer template={template} sectionKey="po" state="editing" values={values} onChange={setValue} errors={errors} ctx={ctx} />
        : locked('po'))}

      <div style={{ height: 70 }} />
      <div className="stickybar">
        <div className="in">
          <div className="muted small">Values marked in yellow were changed from the automatic ones.</div>
          <div className="row">
            <Button variant="sec" onClick={() => navigate(`/indents/${id}`)}>Cancel</Button>
            <Button variant="gold" icon="check" onClick={save}>Save and close</Button>
          </div>
        </div>
      </div>
    </>
  );
}