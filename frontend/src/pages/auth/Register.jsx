import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { getAuthConfig } from '../../api/auth.js';
import { register } from '../../api/auth.js';
import { useLists } from '../../hooks/useLists.js';
import Icon from '../../components/ui/Icon.jsx';
import Field from '../../components/ui/Field.jsx';
import { ROLES, deptForRole, roleForDept } from '../../utils/roles.js';


// the roles a person can ask for (key -> label). Admin is never offered.
const WANTED_ROLES = [...Object.entries(ROLES).filter(([k]) => k !== 'admin' && k !== 'none'), ['none', 'Not sure, Admin will decide']]
  .map(([k, r]) => [k, typeof r === 'string' ? r : k === 'ind' ? 'Indenter (faculty or staff)' : r.label]);
const empty = { name: '', email: '', desig: '', dept: '', req: 'ind', password: '', password2: '' };

export default function Register() {
  const [lists] = useLists();
  // after "Sign in with Google": the email comes from Google, and no password is chosen here
  const { state } = useLocation();
  const ticket = state && state.signup;
  const [form, setForm] = useState(() => (ticket ? { ...empty, name: state.name || '', signup: ticket } : empty));
  const [google, setGoogle] = useState(null);
  useEffect(() => { getAuthConfig().then((c) => setGoogle(!!c.googleClientId)).catch(() => setGoogle(false)); }, []);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value });
  // an Accounts or Purchase role fills the department, and the department fills the role
  const setReq = (e) => { const req = e.target.value; setForm({ ...form, req, dept: deptForRole(req) || form.dept }); };
  const setDept = (e) => { const dept = e.target.value; setForm({ ...form, dept, req: form.req === 'none' ? 'none' : roleForDept(dept, form.req) }); };

  async function submit(e) {
    e.preventDefault();
    try {
      const res = await register(form);
      setSentTo(res.email);
    } catch (err) {
      setError(err.message);
    }
  }

  const top = (
    <div className="top1">
      <div className="mark" style={{ width: 42, height: 42 }}>PI</div>
      <div><b>Purchase Indent System</b><span>IIT Ropar, Stores and Purchase</span></div>
    </div>
  );

  if (google === null) return null;
  if (google && !ticket && !sentTo) return <Navigate to="/login" replace />; // sign up starts with "Sign in with Google"

  if (sentTo) {
    return (
      <div className="loginwrap"><div className="login">
        {top}
        <h2>Request sent</h2>
        <div className="alert info mb16" style={{ marginTop: 14 }}>
          <Icon name="check" size={18} />
          <span>Your account <b>{sentTo}</b> is waiting for Admin approval. Once the Admin authorises it, you get an email with your 6-character approval password{ticket ? ' and can then use "Sign in with Google"' : ''}.</span>
        </div>
        <Link className="btn" style={{ width: '100%' }} to="/login">Back to sign in</Link>
      </div></div>
    );
  }

  return (
    <div className="loginwrap">
      <div className="login">
        {top}
        <h2>Create an account</h2>
        <p className="muted small" style={{ margin: '4px 0 18px' }}>Your account stays on hold until the Admin authorises it and assigns your role.</p>
        {error && <div className="alert bad mb16" role="alert"><Icon name="info" size={18} /><span>{error}</span></div>}
        <form onSubmit={submit} noValidate>
          <Field label="Full name" htmlFor="name"><input id="name" className="inp" autoComplete="name" placeholder="e.g. Dr. Rohit Mehra" value={form.name} onChange={set('name')} /></Field>
          {ticket ? (
            <Field label="College email" htmlFor="email" hint="From your Google sign-in.">
              <input id="email" className="inp" value={state.email} readOnly disabled />
            </Field>
          ) : (
          <Field label="College email" htmlFor="email">
            <div className="inwrap">
              <input id="email" className="inp" autoComplete="username" placeholder="e.g. rohit.m" value={form.email} onChange={set('email')} />
              <span className="suf">@iitrpr.ac.in</span>
            </div>
          </Field>
          )}
          <div className="g2">
            <Field label="Designation" htmlFor="desig">
              <input id="desig" className="inp" list="desigList" placeholder="Optional, e.g. Assistant Professor" value={form.desig} onChange={set('desig')} />
              <datalist id="desigList">{lists.designation.map((x) => <option key={x} value={x} />)}</datalist>
            </Field>
            <Field label="Department" htmlFor="dept">
              <select id="dept" className="sel" value={form.dept} onChange={setDept}>
                <option value="">Select your department</option>
                {lists.department.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Role you need" htmlFor="req" hint="The Admin confirms the final role.">
            <select id="req" className="sel" value={form.req} onChange={setReq}>{WANTED_ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
          {!ticket && (<>
          <div className="g2">
            <Field label="Password" htmlFor="pw"><input id="pw" className="inp" type="password" autoComplete="new-password" placeholder="At least 6 characters" value={form.password} onChange={set('password')} /></Field>
            <Field label="Confirm password" htmlFor="pw2"><input id="pw2" className="inp" type="password" autoComplete="new-password" placeholder="Type it again" value={form.password2} onChange={set('password2')} /></Field>
          </div>
          <div className="xs muted" style={{ margin: '-6px 0 12px' }}>Optional for now. Leave both empty to skip.</div>
          </>)}
          <button className="btn" style={{ width: '100%', marginTop: 4 }} type="submit">Send for approval</button>
        </form>
        <div className="small" style={{ marginTop: 14, textAlign: 'center' }}>
          Already registered? <Link to="/login" style={{ color: 'var(--navy)', fontWeight: 600 }}>Sign in</Link>
        </div>
      </div>
    </div>
  );
}
