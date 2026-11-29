import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAuthConfig } from '../../api/auth.js';
import Icon from '../../components/ui/Icon.jsx';
import Field from '../../components/ui/Field.jsx';
import GoogleButton from '../../components/ui/GoogleButton.jsx';

// Sign in. With Google sign-in set up: IIT Ropar users click "Sign in with Google" (a new one is sent to the
// sign-up form), and only the Admin uses the email + password form ("Admin sign in").
// Without it (no GOOGLE_CLIENT_ID on the server) the email + password form is shown as before.
export default function Login() {
  const { user, login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [config, setConfig] = useState(null);
  const [adminForm, setAdminForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { getAuthConfig().then(setConfig).catch(() => setConfig({ googleClientId: '' })); }, []);

  if (user) return <Navigate to="/" replace />;
  if (!config) return null;
  const google = !!config.googleClientId;
  const showForm = !google || adminForm;

  async function submit(e) {
    e.preventDefault();
    if (!email.trim()) return setError('Enter your email.');
    if (!password) return setError('Enter your password.');
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  async function onGoogle(credential) {
    setError('');
    try {
      const res = await loginWithGoogle(credential);
      if (res.needsRegister) navigate('/register', { state: { signup: res.signup, email: res.email, name: res.name } });
      else navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="loginwrap">
      <div className="login">
        <div className="top1">
          <div className="mark" style={{ width: 42, height: 42 }}>PI</div>
          <div><b>Purchase Indent System</b><span>IIT Ropar, Stores and Purchase</span></div>
        </div>
        <h2>{showForm && google ? 'Admin sign in' : 'Sign in'}</h2>
        <p className="muted small" style={{ margin: '4px 0 18px' }}>
          {google && !adminForm ? `Use your @${config.domain} Google account. New users can register after signing in.` : google ? 'For the Admin account only.' : 'Use your IIT Ropar email and password.'}
        </p>
        {error && <div className="alert bad mb16" role="alert"><Icon name="info" size={18} /><span>{error}</span></div>}

        {google && !adminForm && <GoogleButton clientId={config.googleClientId} domain={config.domain} onCredential={onGoogle} onError={setError} />}

        {showForm && (
          <form onSubmit={submit} noValidate>
            <Field label="Email" htmlFor="email">
              <input id="email" className="inp" type="text" autoComplete="username" placeholder="name@iitrpr.ac.in" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Password" htmlFor="pw">
              <input id="pw" className="inp" type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <button className="btn" style={{ width: '100%', marginTop: 4 }} type="submit">Sign in</button>
          </form>
        )}

        <div className="small" style={{ marginTop: 14, textAlign: 'center' }}>
          {google ? (
            <button type="button" className="linkbtn" style={{ background: 'none', border: 0, color: 'var(--navy)', fontWeight: 600, cursor: 'pointer' }} onClick={() => { setAdminForm(!adminForm); setError(''); }}>
              {adminForm ? 'Back to Sign in with Google' : 'Admin sign in'}
            </button>
          ) : (
            <>New here? <Link to="/register" style={{ color: 'var(--navy)', fontWeight: 600 }}>Create an account</Link></>
          )}
        </div>
      </div>
    </div>
  );
}
