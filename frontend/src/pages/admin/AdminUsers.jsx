import { useEffect, useMemo, useState } from 'react';
import { listUsers, saveUser, resetUserPassword, deleteUser } from '../../api/admin.js';
import PasswordDialog from '../../components/ui/PasswordDialog.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLists } from '../../hooks/useLists.js';
import { ROLES, ROLE_ORDER, roleLabel, roleOf, nameDesig, initials, deptForRole, roleForDept } from '../../utils/roles.js';
import Modal from '../../components/ui/Modal.jsx';
import Field from '../../components/ui/Field.jsx';
import Button from '../../components/ui/Button.jsx';
import { Chip } from '../../components/ui/StatusChip.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { useUI } from '../../context/UIContext.jsx';

// Admin: all users. Pick one on the left to change role, department or designation,
// or to authorise, block or decline. Saving is a preview for now: it shows a message only.
const STATUS_TONE = { authorised: 'green', pending: 'amber', blocked: 'red', declined: 'gray' };

export default function AdminUsers() {
  const [lists] = useLists();
  const [users, setUsers] = useState([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [adding, setAdding] = useState(false);
  const { toast } = useUI();

  useEffect(() => { listUsers().then(setUsers); }, []);
  const selected = users.find((u) => u.id === selectedId);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return users.filter((u) => (filter === 'all' || u.status === filter) && (!needle || (u.name + u.email + u.dept).toLowerCase().includes(needle)));
  }, [users, q, filter]);
  const groups = ROLE_ORDER.map((label) => ({ label, people: shown.filter((u) => roleLabel(u) === label) })).filter((g) => g.people.length);
  const waiting = users.filter((u) => u.status === 'pending').length;

   async function change(id, changes, text) {
    await saveUser(id, changes);
    setUsers(await listUsers());
    toast(text);
  }

  return (
    <>
      <div className="hello">
        <div>
          <h1>Users</h1>
          <div className="muted">Authorise new sign-ups and change roles.</div>
        </div>
        <Button onClick={() => setAdding(true)} icon="plus">Add user</Button>
      </div>
      <div className="split">
        <div className="card">
          <div className="toolbar">
            <div className="search">
              <Icon name="search" size={16} />
              <input className="inp" type="search" name="q-search" autoComplete="off" placeholder="Search name, email or department" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
            </div>
            <select className="sel" style={{ width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status">
              <option value="all">All</option>
              <option value="pending">Waiting ({waiting})</option>
              <option value="authorised">Authorised</option>
              <option value="blocked">Blocked</option>
              <option value="declined">Declined</option>
            </select>
          </div>
          <div className="list">
            {groups.map((g) => (
              <div key={g.label}>
                <div className="ugroup"><span>{g.label}</span><span>{g.people.length}</span></div>
                {g.people.map((u) => (
                  <button key={u.id} className={`lrow ${u.id === selectedId ? 'on' : ''}`} onClick={() => setSelectedId(u.id)}>
                    <div className="av">{initials(u.name)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="t1">{u.name}</div>
                      <div className="t2">{u.desig || 'No designation'} · {u.dept}</div>
                    </div>
                    {u.status !== 'authorised' && <Chip tone={STATUS_TONE[u.status]}>{u.status === 'pending' ? 'Waiting' : u.status}</Chip>}
                  </button>
                ))}
              </div>
            ))}
            {!groups.length && <div className="empty"><b>No users found</b></div>}
          </div>
        </div>

        <div className="card dtl">
          {!selected ? <div className="empty"><b>Pick a user</b>Their profile and the actions show here.</div> : (
            <Profile key={selected.id} user={selected} lists={lists} change={change} toast={toast}
              onDeleted={async (text) => { setSelectedId(null); setUsers(await listUsers()); toast(text); }} />
          )}
        </div>
      </div>
      {adding && <AddUserDialog lists={lists} onClose={() => setAdding(false)} onDone={async () => { setAdding(false); setUsers(await listUsers()); toast('User added'); }} />}
    </>
  );
}

function Profile({ user, lists, change, toast, onDeleted }) {
  const { user: me } = useAuth();
  const [deleting, setDeleting] = useState(false);
  // a waiting user shows the role they asked for when signing up
  const startRole = user.status === 'authorised' ? roleOf(user) : user.role || 'none';
  const [role, setRoleOnly] = useState(startRole);
  const [dept, setDeptOnly] = useState(user.dept);
  // an Accounts or Purchase role fills the department, and the department fills the role
  const setRole = (k) => { setRoleOnly(k); if (deptForRole(k)) setDeptOnly(deptForRole(k)); };
  const setDept = (d) => { setDeptOnly(d); if (role !== 'admin' && role !== 'none') setRoleOnly(roleForDept(d, role)); };
  const [desig, setDesig] = useState(user.desig || '');
  const changed = role !== startRole || dept !== user.dept || desig.trim() !== (user.desig || '');

  return (
    <>
      <div className="row" style={{ gap: 14 }}>
        <div className="av" style={{ width: 52, height: 52, fontSize: 16 }}>{initials(user.name)}</div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>{nameDesig(user)}</h2>
          <div className="muted">{user.email}</div>
        </div>
        <Chip tone={STATUS_TONE[user.status]}>{user.status}</Chip>
      </div>

      <div className="pbar">
        {user.status !== 'authorised' && <Button variant="gold" onClick={() => change(user.id, { status: 'authorised', role }, `${user.name} is authorised`)}>Authorise</Button>}
        {user.status === 'authorised' && <Button variant="danger" onClick={() => change(user.id, { status: 'blocked' }, `${user.name} is blocked`)}>Block</Button>}
        {user.status === 'pending' && <Button variant="sec" onClick={() => change(user.id, { status: 'declined' }, 'Request declined')}>Decline</Button>}
      </div>

      <div className="sechead">Role and place</div>
      <div className="fgrid">
        <Field label="Role" htmlFor="role" className="fw-third">
          <select id="role" className="sel" value={role} onChange={(e) => setRole(e.target.value)}>
            {Object.entries(ROLES).filter(([k]) => k !== 'none').map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
            {role === 'none' && <option value="none">Not assigned</option>}
          </select>
        </Field>
        <Field label="Department" htmlFor="dept" className="fw-third">
          <select id="dept" className="sel" value={dept} onChange={(e) => setDept(e.target.value)}>
            {lists.department.map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Designation" htmlFor="desig" className="fw-third">
          <input id="desig" className="inp" value={desig} onChange={(e) => setDesig(e.target.value)} />
        </Field>
      </div>
      <Button disabled={!changed} onClick={() => change(user.id, { role, dept, desig: desig.trim() }, 'Changes saved')}>Save changes</Button>
      {user.status === 'authorised' && <PasswordReset user={user} toast={toast} />}

      {user.id !== me.id && (
        <>
          <div className="sechead" style={{ color: '#b91c1c' }}>Delete user</div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Removes {user.name} and all their records: the indents they created (with files, orders and history) and their steps on other indents. This cannot be undone.
          </p>
          <Button variant="danger" icon="trash" onClick={() => setDeleting(true)}>Delete user and records</Button>
        </>
      )}
      {deleting && (
        <PasswordDialog
          title="Delete this user" danger btn="Delete"
          lines={[`${nameDesig(user)} · ${user.email}`, 'All their indents, files, orders and history are removed for everyone. This cannot be undone.']}
          onClose={() => setDeleting(false)}
          onSubmit={async ({ password }) => {
            const r = await deleteUser(user.id, password);
            onDeleted(`${user.name} deleted, with ${r.indents} indent(s) and ${r.files} file(s)`);
          }}
        />
      )}
    </>
  );
}

// New password for a user: emailed to them, or (backup, when email does not work) typed by the Admin.
function PasswordReset({ user, toast }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const ok = /^[A-Z0-9]{6}$/.test(typed);

  async function run(password) {
    setError('');
    try {
      await resetUserPassword(user.id, password);
      setTyped('');
      toast(password ? `Password set for ${user.name}. Tell them the new password yourself.` : `A new password was emailed to ${user.name}`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="sechead">Password</div>
      <p className="muted small" style={{ marginTop: 0 }}>Makes a new 6-character password and emails it to {user.email}. The old one stops working.</p>
      <Button variant="sec" icon="reset" onClick={() => run()}>Reset password</Button>
      <div className="fgrid" style={{ marginTop: 14 }}>
        <Field label="Backup: set a password by hand" htmlFor="setpw" className="fw-half" hint="Only if the email does not arrive. Exactly 6 capital letters or digits; give it to the user yourself.">
          <input id="setpw" className="inp" maxLength={6} autoComplete="off" placeholder="e.g. K7M3QX" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
        </Field>
      </div>
      <Button disabled={!ok} onClick={() => run(typed)}>Set this password</Button>
      {error && <div className="alert bad mb16" role="alert" style={{ marginTop: 12 }}><Icon name="info" size={18} /><span>{error}</span></div>}
    </>
  );
}

function AddUserDialog({ lists, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', email: '', dept: '', role: 'ind' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setRole = (e) => { const role = e.target.value; setForm({ ...form, role, dept: deptForRole(role) || form.dept }); };
  const setDept = (e) => { const dept = e.target.value; setForm({ ...form, dept, role: form.role === 'admin' ? 'admin' : roleForDept(dept, form.role) }); };

  async function submit() {
    if (!form.name.trim() || !form.email.trim() || !form.dept) return setError('Fill in the name, the college email and the department.');
    await saveUser('new', { ...form, status: 'authorised' });
    onDone();
  }

  return (
    <Modal
      title="Add user" onClose={onClose}
      footer={<><Button variant="sec" onClick={onClose}>Close</Button><Button variant="gold" onClick={submit}>Add user</Button></>}
    >
      {error && <div className="alert bad mb16" role="alert"><Icon name="info" size={18} /><span>{error}</span></div>}
      <Field label="Full name" htmlFor="an"><input id="an" className="inp" value={form.name} onChange={set('name')} placeholder="e.g. Dr. Rohit Mehra" /></Field>
      <Field label="College email" htmlFor="ae">
        <div className="inwrap">
          <input id="ae" className="inp" value={form.email} onChange={set('email')} placeholder="e.g. rohit.m" />
          <span className="suf">@iitrpr.ac.in</span>
        </div>
      </Field>
      <Field label="Department" htmlFor="ad">
        <select id="ad" className="sel" value={form.dept} onChange={setDept}>
          <option value="">Select a department</option>
          {lists.department.map((d) => <option key={d}>{d}</option>)}
        </select>
      </Field>
      <Field label="Role" htmlFor="ar">
        <select id="ar" className="sel" value={form.role} onChange={setRole}>
          {Object.entries(ROLES).filter(([k]) => k !== 'none').map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
        </select>
      </Field>
    </Modal>
  );
}
