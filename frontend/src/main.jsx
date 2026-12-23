import { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

async function api(path, method = 'GET', body) {
  const token = localStorage.getItem('token');
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401) { localStorage.clear(); location.reload(); }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.message || 'Something went wrong. Try again.');
  return data;
}

const Logo = () => (
  <div className="logo">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4M9 6v12M13 3v18M17 7v10M21 10v4" /></svg>
    <span>VoiceSnap</span>
  </div>
);

const heading = {
  login: ['Welcome back', 'Log in to open your documents.'],
  register: ['Create your account', 'We will email you a 6-digit code.'],
  verify: ['Check your email', 'Enter the code we sent you.'],
};

function Auth({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '', otp: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const input = (key, label, type = 'text', placeholder = '') => (
    <label>{label}<input type={type} required placeholder={placeholder} value={f[key]} minLength={key === 'password' && mode === 'register' ? 8 : undefined}
      onChange={e => setF({ ...f, [key]: e.target.value })} /></label>
  );
  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      const data = await api('/auth/' + mode, 'POST', f);
      if (mode === 'register') { setMode('verify'); setError(false); setMsg(data.message); }
      else { localStorage.setItem('token', data.token); localStorage.setItem('name', data.name); onLogin(); }
    } catch (err) { setError(true); setMsg(err.message); }
    setBusy(false);
  }
  return (
    <div className="auth">
      <section className="hero">
        <Logo />
        <div>
          <h1>Speak. We type.</h1>
          <p>Turn your voice into clean, saved documents.</p>
          <ul>
            <li>Live transcription in English, Hindi and Marathi</li>
            <li>Save, search and edit your documents</li>
            <li>Download any transcript as a text file</li>
          </ul>
        </div>
        <small>Works best in Chrome and Edge</small>
      </section>
      <main>
        <div className="card">
          <h2>{heading[mode][0]}</h2>
          <p className="muted">{heading[mode][1]}</p>
          <form onSubmit={submit}>
            {mode === 'register' && input('name', 'Full name', 'text', 'Your name')}
            {mode !== 'verify' && <>
              {input('email', 'Email', 'email', 'you@example.com')}
              {input('password', 'Password', show ? 'text' : 'password', mode === 'register' ? 'At least 8 characters' : 'Your password')}
              <button type="button" className="link small" onClick={() => setShow(!show)}>{show ? 'Hide password' : 'Show password'}</button>
            </>}
            {mode === 'verify' && input('otp', '6-digit code', 'text', '123456')}
            <button className="primary" disabled={busy}>{busy ? 'Please wait…' : { login: 'Log in', register: 'Send code', verify: 'Verify email' }[mode]}</button>
          </form>
          {msg && <p role="status" className={error ? 'alert error' : 'alert'}>{msg}</p>}
          <button className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setMsg(''); }}>
            {mode === 'login' ? 'New here? Create an account' : 'Back to log in'}
          </button>
        </div>
      </main>
    </div>
  );
}

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
const blank = { id: null, title: '', content: '' };

function Workspace({ onLogout }) {
  const [docs, setDocs] = useState([]);
  const [doc, setDoc] = useState(blank);
  const [q, setQ] = useState('');
  const [lang, setLang] = useState('en-IN');
  const [live, setLive] = useState(false);
  const [interim, setInterim] = useState('');
  const [msg, setMsg] = useState('');
  const [sort, setSort] = useState('new');
  const [dark, setDark] = useState(localStorage.getItem('theme') === 'dark');
  const [all, setAll] = useState([]);
  const [speaking, setSpeaking] = useState(false);
  const rec = useRef(null);
  const wanted = useRef(false);

  const load = () => {
    api('/documents?q=' + encodeURIComponent(q)).then(setDocs).catch(e => setMsg(e.message));
    api('/documents').then(setAll).catch(() => {});
  };
  useEffect(() => {
    document.body.classList.toggle('dark', dark);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch {}
  }, [dark]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => { load(); }, [q]);
  useEffect(() => () => { wanted.current = false; rec.current?.stop(); }, []);

  function stop() { wanted.current = false; rec.current?.stop(); setLive(false); setInterim(''); }
  function start() {
    const r = new Speech();
    r.lang = lang; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      let partial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) setDoc(d => ({ ...d, content: (d.content + ' ' + t.trim()).trim() }));
        else partial += t;
      }
      setInterim(partial);
    };
    r.onerror = e => { if (e.error !== 'no-speech') { setMsg('Microphone problem: ' + e.error); stop(); } };
    r.onend = () => { if (wanted.current && rec.current === r) r.start(); };
    rec.current = r; wanted.current = true; r.start(); setLive(true); setMsg('');
  }
  async function save() {
    if (!doc.content.trim()) return setMsg('Record or type some text first.');
    const title = doc.title.trim() || doc.content.trim().split(/\s+/).slice(0, 5).join(' ').slice(0, 60);
    try {
      const saved = await api('/documents' + (doc.id ? '/' + doc.id : ''), doc.id ? 'PUT' : 'POST', { ...doc, title });
      setDoc(saved); setMsg('Saved'); load();
    } catch (e) { setMsg(e.message); }
  }
  async function remove() {
    if (!window.confirm('Delete this document?')) return;
    await api('/documents/' + doc.id, 'DELETE'); setDoc(blank); setMsg('Deleted'); load();
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([doc.content], { type: 'text/plain' }));
    a.download = (doc.title || 'transcript') + '.txt'; a.click();
  }
  function hush() { window.speechSynthesis?.cancel(); setSpeaking(false); }
  function readAloud() {
    if (speaking) return hush();
    stop();
    const u = new SpeechSynthesisUtterance(doc.content);
    u.lang = lang; u.onend = u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u); setSpeaking(true);
  }
  function share() {
    window.open('https://wa.me/?text=' + encodeURIComponent((doc.title ? doc.title + '\n\n' : '') + doc.content), '_blank', 'noopener');
  }
  function print() {
    const w = window.open('', '_blank');
    if (!w) return setMsg('Allow pop-ups to print.');
    const h = w.document.createElement('h1'); h.textContent = doc.title || 'Transcript';
    const t = w.document.createElement('p'); t.textContent = doc.content; t.style.whiteSpace = 'pre-wrap';
    w.document.body.append(h, t); w.print();
  }
  const count = text => text.trim() ? text.trim().split(/\s+/).length : 0;
  const totalWords = all.reduce((n, d) => n + count(d.content), 0);
  const thisWeek = all.filter(d => Date.now() - new Date(d.updatedAt) < 7 * 864e5).length;
  const sorted = [...docs].sort((a, b) =>
    sort === 'title' ? a.title.localeCompare(b.title)
      : (new Date(b.updatedAt) - new Date(a.updatedAt)) * (sort === 'new' ? 1 : -1));
  const name = localStorage.getItem('name') || 'User';
  const words = doc.content.trim() ? doc.content.trim().split(/\s+/).length : 0;
  const date = d => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const open = d => { stop(); hush(); setDoc(d); setMsg(''); };
  const copy = () => navigator.clipboard.writeText(doc.content).then(() => setMsg('Copied'));

  return (
    <div className="app">
      <header>
        <Logo />
        <div className="user">
          <span className="avatar">{name[0].toUpperCase()}</span>
          <span className="username">{name}</span>
          <button onClick={() => setDark(!dark)}>{dark ? 'Light mode' : 'Dark mode'}</button>
          <button onClick={() => { stop(); hush(); document.body.classList.remove('dark'); onLogout(); }}>Log out</button>
        </div>
      </header>
      <aside>
        <button className="primary" onClick={() => open(blank)}>+ New document</button>
        <input aria-label="Search by title" placeholder="Search by title" value={q} onChange={e => setQ(e.target.value)} />
        <h2>My documents ({docs.length})</h2>
        <select aria-label="Sort documents" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="new">Newest first</option><option value="old">Oldest first</option><option value="title">Title A to Z</option>
        </select>
        <ul>{sorted.map(d => (
          <li key={d.id}>
            <button className={d.id === doc.id ? 'item active' : 'item'} onClick={() => open(d)}>
              <strong>{d.title}</strong><small>{date(d.updatedAt)}</small>
            </button>
          </li>
        ))}</ul>
        {!docs.length && <p className="muted">{q ? 'No title matches your search.' : 'No documents yet. Record something and save it.'}</p>}
      </aside>
      <main>
        <div className="stats">
          <div><strong>{all.length}</strong><span>Documents</span></div>
          <div><strong>{totalWords}</strong><span>Total words</span></div>
          <div><strong>{thisWeek}</strong><span>Updated this week</span></div>
        </div>
        <section className="panel">
          <input className="title" aria-label="Title" placeholder="Untitled document" value={doc.title} onChange={e => setDoc({ ...doc, title: e.target.value })} />
          <div className="bar">
            <button className={live ? 'mic live' : 'mic'} disabled={!Speech} onClick={live ? stop : start}>
              <span className="dot" />{live ? 'Stop recording' : 'Start recording'}
            </button>
            <select aria-label="Language" value={lang} disabled={live} onChange={e => setLang(e.target.value)}>
              <option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="mr-IN">Marathi</option>
            </select>
            <span className="count">{words} {words === 1 ? 'word' : 'words'}</span>
          </div>
          {!Speech && <p className="alert error">Voice input needs Chrome or Edge. You can still type.</p>}
          <textarea aria-label="Transcript" placeholder="Press Start recording and speak, or type here." value={doc.content} onChange={e => setDoc({ ...doc, content: e.target.value })} />
          <p className="interim">{interim}</p>
          <div className="bar foot">
            <button className="primary" onClick={save}>Save</button>
            <button onClick={copy} disabled={!doc.content}>Copy</button>
            <button onClick={download} disabled={!doc.content}>Download .txt</button>            <button onClick={readAloud} disabled={!doc.content}>{speaking ? 'Stop reading' : 'Read aloud'}</button>
            <button onClick={share} disabled={!doc.content}>Share on WhatsApp</button>
            <button onClick={print} disabled={!doc.content}>Print / PDF</button>
            <span role="status" className="muted">{msg}</span>
            {doc.id && <button className="danger" onClick={remove}>Delete</button>}
          </div>
        </section>
      </main>
    </div>
  );
}

function Root() {
  const [authed, setAuthed] = useState(!!localStorage.getItem('token'));
  return authed ? <Workspace onLogout={() => { localStorage.clear(); setAuthed(false); }} /> : <Auth onLogin={() => setAuthed(true)} />;
}
createRoot(document.getElementById('root')).render(<Root />);