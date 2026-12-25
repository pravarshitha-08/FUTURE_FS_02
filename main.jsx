import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const STAGES = { new: 'New', contacted: 'Contacted', converted: 'Converted' };
const date = d => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const today = () => new Date().toLocaleDateString('en-CA');
const due = l => l.status !== 'converted' && l.followUp && l.followUp.slice(0, 10) <= today();
const initials = n => n.split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const values = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') { sessionStorage.clear(); location.reload(); }
  if (!res.ok) throw new Error(data.error || 'Request failed. Try again.');
  return data;
}

function Entry({ title, button, send, footer, children }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    const form = e.target, data = values(e);
    setBusy(true); setMsg('');
    try { setMsg(await send(data) || ''); form.reset(); } catch (err) { setMsg(err.message); }
    setBusy(false);
  }
  return <div className="entry">
    <aside>
      <strong className="logo">LeadFlow</strong>
      <h1>Every enquiry, followed through.</h1>
      <ol>{Object.values(STAGES).map(s => <li key={s}>{s}</li>)}</ol>
    </aside>
    <form onSubmit={submit}>
      <h2>{title}</h2>
      {children}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : button}</button>
      <p role="status">{msg}</p>
      {footer}
    </form>
  </div>;
}

const Contact = () => <Entry title="Tell us about your project" button="Send message"
  send={async d => { await api('/leads', 'POST', d); return 'Message sent. We will be in touch.'; }}
  footer={<a href="#admin">Admin login</a>}>
  <label>Name<input name="name" required /></label>
  <label>Email<input name="email" type="email" required /></label>
  <label>How did you find us?<select name="source">{['Website', 'Referral', 'Social media', 'Search'].map(s => <option key={s}>{s}</option>)}</select></label>
  <label>Message<textarea name="message" rows="4" /></label>
</Entry>;

const Login = ({ done }) => <Entry title="Admin login" button="Log in"
  send={async d => { sessionStorage.token = (await api('/login', 'POST', d)).token; done(); }}
  footer={<a href="#">Back to contact form</a>}>
  <label>Email<input name="email" type="email" required /></label>
  <label>Password<input name="password" type="password" required /></label>
</Entry>;

function Dashboard({ logout }) {
  const [leads, setLeads] = useState([]);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('');
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const run = async fn => { try { setError(''); await fn(); return true; } catch (e) { setError(e.message); return false; } };
  const load = async () => { await run(async () => setLeads(await api('/leads'))); setLoading(false); };
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);

  const change = (path, method, body) => run(async () => {
    const lead = await api('/leads/' + path, method, body);
    setLeads(all => all.map(l => l._id === lead._id ? lead : l));
  });
  const move = (id, status) => change(id, 'PATCH', { status });
  const count = s => leads.filter(l => l.status === s).length;
  const shown = leads.filter(l => (!source || l.source === source) &&
    `${l.name} ${l.email}`.toLowerCase().includes(query.toLowerCase()));
  const open = leads.find(l => l._id === openId);
  const stats = [
    ['Total leads', leads.length],
    ['Waiting for first contact', count('new')],
    ['Follow-ups due', leads.filter(due).length],
    ['Conversion rate', (leads.length ? Math.round(count('converted') / leads.length * 100) : 0) + '%'],
  ];

  async function addNote(e) {
    const form = e.target;
    if (await change(open._id + '/notes', 'POST', values(e))) form.reset();
  }
  async function remove() {
    if (!confirm(`Delete ${open.name}?`)) return;
    await run(async () => { await api('/leads/' + open._id, 'DELETE'); setOpenId(null); await load(); });
  }

  return <main>
    <header><strong className="logo">LeadFlow</strong><button onClick={logout}>Log out</button></header>
    <dl>{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <div className="bar" aria-hidden="true">{Object.keys(STAGES).map(s => <i key={s} className={s} style={{ flexGrow: count(s) }} />)}</div>
    <div className="tools">
      <input type="search" aria-label="Search leads" placeholder="Search by name or email" value={query} onChange={e => setQuery(e.target.value)} />
      <select aria-label="Filter by source" value={source} onChange={e => setSource(e.target.value)}>
        <option value="">All sources</option>{[...new Set(leads.map(l => l.source))].map(s => <option key={s}>{s}</option>)}
      </select>
    </div>
    <p role="alert">{error}</p>
    <div className="board">
      {Object.entries(STAGES).map(([stage, label]) => {
        const list = shown.filter(l => l.status === stage);
        return <section key={stage} className={stage} onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('lead'); if (id) move(id, stage); }}>
          <h2>{label}<span>{list.length}</span></h2>
          {list.map(l => <button key={l._id} className="card" draggable onDragStart={e => e.dataTransfer.setData('lead', l._id)} onClick={() => setOpenId(l._id)}>
            <b className="avatar">{initials(l.name)}</b>
            <span><strong>{l.name}</strong><small>{l.email}</small></span>
            <small className="meta">{l.source}, {date(l.createdAt)}</small>
            {due(l) && <em>Follow-up due</em>}
          </button>)}
          {!list.length && <p className="empty">{loading ? 'Loading leads…' : 'No leads in this stage'}</p>}
        </section>;
      })}
    </div>
    {open && <div className="shade" onClick={e => e.target === e.currentTarget && setOpenId(null)}>
      <article key={open._id} role="dialog" aria-label={open.name}>
        <button onClick={() => setOpenId(null)}>Close</button>
        <h2>{open.name}</h2>
        <a href={`mailto:${open.email}`}>{open.email}</a>
        <blockquote>{open.message || 'No message'}</blockquote>
        <label>Status<select value={open.status} onChange={e => move(open._id, e.target.value)}>
          {Object.entries(STAGES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label>Follow up on<input type="date" value={open.followUp?.slice(0, 10) || ''} onChange={e => change(open._id, 'PATCH', { followUp: e.target.value })} /></label>
        <p role="alert">{error}</p>
        <h3>Notes</h3>
        <ul>{open.notes.map(n => <li key={n._id}>{n.body}<small>{date(n.createdAt)}</small></li>)}</ul>
        <form onSubmit={addNote}><textarea name="body" aria-label="New note" placeholder="What happened? What is next?" required /><button className="primary">Add note</button></form>
        <small>Received {date(open.createdAt)}. Updated {date(open.updatedAt)}.</small>
        <button className="danger" onClick={remove}>Delete lead</button>
      </article>
    </div>}
  </main>;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  const [authed, setAuthed] = useState(!!sessionStorage.token);
  useEffect(() => { onhashchange = () => setHash(location.hash); }, []);
  if (hash !== '#admin') return <Contact />;
  return authed ? <Dashboard logout={() => { sessionStorage.clear(); setAuthed(false); }} /> : <Login done={() => setAuthed(true)} />;
}
createRoot(document.getElementById('root')).render(<App />);
