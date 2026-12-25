import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const STATUSES = ['new', 'contacted', 'converted'];
const date = d => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const today = () => new Date().toLocaleDateString('en-CA');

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
const values = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

function Contact() {
  const [msg, setMsg] = useState('');
  async function submit(e) {
    const form = e.target;
    try { await api('/leads', 'POST', values(e)); form.reset(); setMsg('Message sent. We will be in touch.'); }
    catch (err) { setMsg(err.message); }
  }
  return <form className="box" onSubmit={submit}>
    <h1>Contact us</h1>
    <input name="name" placeholder="Your name" required />
    <input name="email" type="email" placeholder="Email" required />
    <select name="source">{['Website', 'Referral', 'Social media', 'Search'].map(s => <option key={s}>{s}</option>)}</select>
    <textarea name="message" placeholder="How can we help?" />
    <button>Send message</button>
    <p role="status">{msg}</p>
    <a href="#admin">Admin login</a>
  </form>;
}

function Login({ done }) {
  const [error, setError] = useState('');
  async function submit(e) {
    try { sessionStorage.token = (await api('/login', 'POST', values(e))).token; done(); }
    catch (err) { setError(err.message); }
  }
  return <form className="box" onSubmit={submit}>
    <h1>Admin login</h1>
    <input name="email" type="email" placeholder="Email" required />
    <input name="password" type="password" placeholder="Password" required />
    <button>Log in</button>
    <p role="alert">{error}</p>
    <a href="#">Back to contact form</a>
  </form>;
}

function Dashboard({ logout }) {
  const [leads, setLeads] = useState([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');
  const run = async fn => { try { setError(''); await fn(); return true; } catch (e) { setError(e.message); return false; } };
  const load = () => run(async () => setLeads(await api('/leads')));
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);

  const change = (path, method, body) => run(async () => {
    const lead = await api('/leads/' + path, method, body);
    setLeads(all => all.map(l => l._id === lead._id ? lead : l));
  });
  const count = s => leads.filter(l => l.status === s).length;
  const shown = leads.filter(l => (filter === 'all' || l.status === filter) &&
    `${l.name} ${l.email} ${l.source}`.toLowerCase().includes(query.toLowerCase()));
  const open = leads.find(l => l._id === openId);

  async function addNote(e) {
    const form = e.target;
    if (await change(open._id + '/notes', 'POST', values(e))) form.reset();
  }
  async function remove() {
    if (!confirm(`Delete ${open.name}?`)) return;
    await run(async () => { await api('/leads/' + open._id, 'DELETE'); setOpenId(null); await load(); });
  }

  return <main>
    <header><h1>Leads</h1><button className="plain" onClick={logout}>Log out</button></header>
    <nav>
      {['all', ...STATUSES].map(s => <button key={s} className={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
        <b>{s === 'all' ? leads.length : count(s)}</b>{s}</button>)}
      <p><b>{leads.length ? Math.round(count('converted') / leads.length * 100) : 0}%</b>conversion rate</p>
    </nav>
    <input type="search" placeholder="Search name, email or source" value={query} onChange={e => setQuery(e.target.value)} />
    <p role="alert">{error}</p>
    <div className="split">
      <ul>
        {shown.map(l => <li key={l._id}>
          <button className={`row ${l.status}`} aria-current={l._id === openId} onClick={() => setOpenId(l._id)}>
            <strong>{l.name}</strong><span>{l.status}</span>
            <small>{l.email}, via {l.source}</small>
            <small>{date(l.createdAt)}{l.status !== 'converted' && l.followUp && l.followUp.slice(0, 10) <= today() && <em> Follow-up due</em>}</small>
          </button></li>)}
        {!shown.length && <li>No leads here. New contact form messages appear automatically.</li>}
      </ul>
      {open && <section key={open._id}>
        <h2>{open.name}</h2>
        <a href={`mailto:${open.email}`}>{open.email}</a>
        <p>{open.message || 'No message'}</p>
        <label>Status<select value={open.status} onChange={e => change(open._id, 'PATCH', { status: e.target.value })}>
          {STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
        <label>Follow up on<input type="date" value={open.followUp?.slice(0, 10) || ''} onChange={e => change(open._id, 'PATCH', { followUp: e.target.value })} /></label>
        <h3>Notes</h3>
        {open.notes.map(n => <p className="note" key={n._id}>{n.body}<small>{date(n.createdAt)}</small></p>)}
        <form onSubmit={addNote}><textarea name="body" placeholder="What happened? What is next?" required /><button>Add note</button></form>
        <small>Last updated {date(open.updatedAt)}</small>
        <button className="plain" onClick={remove}>Delete lead</button>
      </section>}
    </div>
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
