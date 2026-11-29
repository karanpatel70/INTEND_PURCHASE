import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useUI } from '../../context/UIContext.jsx';
import { resetMyPassword } from '../../api/auth.js';
import { roleLabel, nameDesig, initials } from '../../utils/roles.js';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';

// The signed-in user's own page: who they are, and a button to get a new approval password by email.
export default function Profile() {
  const { user } = useAuth();
  const { toast } = useUI();
  const [asking, setAsking] = useState(false);

  async function reset() {
    setAsking(false);
    try {
      await resetMyPassword();
      toast(`A new approval password was emailed to ${user.email}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <div className="hello"><div><h1>My profile</h1><div className="muted">Your account and your approval password.</div></div></div>
      <div className="card dtl" style={{ maxWidth: 720 }}>
        <div className="row" style={{ gap: 14 }}>
          <div className="av" style={{ width: 52, height: 52, fontSize: 16 }}>{initials(user.name)}</div>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0 }}>{nameDesig(user)}</h2>
            <div className="muted">{user.email}</div>
            <div className="muted small">{roleLabel(user)}{user.dept ? ' · ' + user.dept : ''}</div>
          </div>
        </div>
        <div className="sechead">Approval password</div>
        <p className="muted small" style={{ marginTop: 0 }}>
          You type this 6-character password when you approve, forward or change something. Forgot it, or think someone knows it?
          Get a new one by email. The old one stops working at once.
        </p>
        <Button onClick={() => setAsking(true)} icon="reset">Email me a new password</Button>
      </div>
      {asking && (
        <Modal title="Get a new approval password?" onClose={() => setAsking(false)}
          footer={<><Button variant="sec" onClick={() => setAsking(false)}>Cancel</Button><Button variant="gold" onClick={reset}>Yes, email it</Button></>}>
          <p style={{ margin: 0 }}>A new password is sent to <b>{user.email}</b>. Your current password stops working.</p>
        </Modal>
      )}
    </>
  );
}
