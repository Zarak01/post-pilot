import { useEffect, useMemo, useRef, useState } from 'react';

const KEY = 'postpilot.drafts.v1';
const PLATFORMS = [{ id: 'linkedin', name: 'LinkedIn', mark: 'in' }, { id: 'instagram', name: 'Instagram', mark: '◎' }, { id: 'facebook', name: 'Facebook', mark: 'f' }, { id: 'x', name: 'X', mark: '𝕏' }];
const NAV = [{ id: 'overview', label: 'Overview' }, { id: 'content', label: 'Content' }, { id: 'calendar', label: 'Calendar' }, { id: 'history', label: 'Publishing history' }, { id: 'accounts', label: 'Social accounts' }, { id: 'profile', label: 'My profile' }];
function loadDrafts() { try { const value = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(value)) return []; return value.filter((d) => d && typeof d.id === 'string' && typeof d.body === 'string' && Array.isArray(d.platforms)).map((d) => ({ ...d, title: typeof d.title === 'string' ? d.title : 'Untitled draft', platforms: d.platforms.filter((id) => PLATFORMS.some((p) => p.id === id)) })); } catch { return []; } }
function dateLabel(value) { if (!value) return 'No date'; const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Unknown date' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date); }\nfunction dateTimeLabel(value, timezone) { if (!value) return 'No date'; try { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone || 'UTC' }).format(new Date(value)); } catch { return dateLabel(value); } }\nfunction toLocalInput(value) { if (!value) return ''; const date = new Date(value); if (Number.isNaN(date.getTime())) return ''; const offset = date.getTimezoneOffset() * 60000; return new Date(date.getTime() - offset).toISOString().slice(0,16); }

export default function App() {
  const [drafts, setDrafts] = useState([]);
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get('resetToken'));
  const [authMode, setAuthMode] = useState(() => resetToken ? 'reset' : 'login');
  const [authForm, setAuthForm] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [page, setPage] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [socialAccounts, setSocialAccounts] = useState([]);
  const [accountsBusy, setAccountsBusy] = useState(false);
  const [accountsError, setAccountsError] = useState('');
  const [accountsNotice, setAccountsNotice] = useState('');
  const [historyItems, setHistoryItems] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [form, setForm] = useState({ title: '', body: '', platforms: ['linkedin'] });\n  const [scheduleAt, setScheduleAt] = useState('');\n  const [scheduleTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const titleInputRef = useRef(null);
  const previousFocusRef = useRef(null);
  async function loadServerDrafts() {
    const response = await fetch('/api/v1/posts', { credentials: 'include' });
    if (!response.ok) throw new Error('Could not load your drafts.');
    const data = await response.json();
    setDrafts((data.posts || []).map((post) => ({
      id: post.id, title: post.title || 'Untitled draft', body: post.coreContent,
      platforms: post.variants?.length ? post.variants.map((v) => v.platform) : ['linkedin'],
      createdAt: post.createdAt, updatedAt: post.updatedAt,
      status: post.status, scheduledAt: post.scheduledAt, timezone: post.timezone
    })));
  }
  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/me', { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = await response.json();
        return data.user;
      })
      .then(async (currentUser) => {
        if (!active) return;
        if (currentUser) { setUser(currentUser); await loadServerDrafts(); }
      })
      .catch(() => { if (active) setAuthError('Could not reach the PostPilot API. Check that both servers are running.'); })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, []);
  async function submitAuth(event) {
    event.preventDefault(); setAuthBusy(true); setAuthError(''); setAuthNotice('');
    try {
      const endpoint = authMode === 'forgot' ? 'forgot-password' : authMode === 'reset' ? 'reset-password' : authMode;
      const payload = authMode === 'forgot' ? { email: authForm.email } : authMode === 'reset' ? { token: resetToken, password: authForm.password } : authForm;
      const response = await fetch('/api/v1/auth/' + endpoint, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'Authentication failed.');
      if (authMode === 'forgot') { setAuthNotice(data.message); setAuthMode('login'); }
      else if (authMode === 'reset') { setAuthNotice(data.message); setAuthMode('login'); window.history.replaceState({}, '', window.location.pathname); setAuthForm((v) => ({ ...v, password: '' })); }
      else { setUser(data.user); await loadServerDrafts(); }
    } catch (error) { setAuthError(error.message || 'Could not connect.'); }
    finally { setAuthBusy(false); }
  }
  async function updateProfile(event) {
    event.preventDefault(); setAuthBusy(true); setAuthError('');
    try {
      const response = await fetch('/api/v1/auth/profile', {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName: user.firstName, lastName: user.lastName })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'Could not update profile.');
      setUser(data.user); setNotice('Profile updated successfully');
    } catch (error) { setAuthError(error.message || 'Could not update profile.'); }
    finally { setAuthBusy(false); }
  }
  async function signOut() {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setUser(null); setDrafts([]); setNotice('Signed out');
  }
  useEffect(() => {
    if (!user || page !== 'accounts') return;
    let active = true;
    setAccountsBusy(true);
    setAccountsError('');
    fetch('/api/v1/social-accounts', { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || 'Could not load social accounts.');
        if (active) setSocialAccounts(data.accounts || []);
      })
      .catch((error) => { if (active) setAccountsError(error.message || 'Could not load social accounts.'); })
      .finally(() => { if (active) setAccountsBusy(false); });
    return () => { active = false; };
  }, [user, page]);
  async function disconnectSocialAccount(account) {
    if (!window.confirm('Disconnect this ' + account.platform + ' account from PostPilot?')) return;
    setAccountsBusy(true);
    setAccountsError('');
    try {
      const response = await fetch('/api/v1/social-accounts/' + encodeURIComponent(account.id), { method: 'DELETE', credentials: 'include' });
      if (!response.ok && response.status !== 204) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error?.message || 'Could not disconnect this account.');
      }
      setSocialAccounts((items) => items.map((item) => item.id === account.id ? { ...item, status: 'DISCONNECTED', disconnectedAt: new Date().toISOString() } : item));
      setAccountsNotice('Account disconnected from PostPilot.');
    } catch (error) { setAccountsError(error.message || 'Could not disconnect this account.'); }
    finally { setAccountsBusy(false); }
  }
  useEffect(() => {
    if (!user || page !== 'history') return;
    let active = true;
    setHistoryBusy(true);
    setHistoryError('');
    Promise.all([
      fetch('/api/v1/history', { credentials: 'include' }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error?.message || 'Could not load publishing history.'); return d.history || []; }),
      fetch('/api/v1/notifications', { credentials: 'include' }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error?.message || 'Could not load notifications.'); return d; })
    ]).then(([items, noticeData]) => {
      if (active) { setHistoryItems(items); setNotifications(noticeData.notifications || []); setUnreadCount(noticeData.unreadCount || 0); }
    }).catch((error) => { if (active) setHistoryError(error.message || 'Could not load this page.'); })
      .finally(() => { if (active) setHistoryBusy(false); });
    return () => { active = false; };
  }, [user, page]);
  async function markNotificationRead(id) {
    try {
      const response = await fetch('/api/v1/notifications/' + id + '/read', { method: 'PATCH', credentials: 'include' });
      if (!response.ok) throw new Error('Could not update notification.');
      setNotifications((items) => items.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error) { setHistoryError(error.message); }
  }
  async function markAllNotificationsRead() {
    try {
      const response = await fetch('/api/v1/notifications/read-all', { method: 'PATCH', credentials: 'include' });
      if (!response.ok) throw new Error('Could not update notifications.');
      setNotifications((items) => items.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch (error) { setHistoryError(error.message); }
  }
  useEffect(() => {
    if (!editor) return;
    previousFocusRef.current = document.activeElement;
    titleInputRef.current?.focus();
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setEditor(false);
        return;
      }
      if (event.key === 'Tab') {
        const dialog = document.querySelector('[role="dialog"]');
        const focusable = dialog?.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
        if (!focusable?.length) {
          event.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [editor]);
  const visible = useMemo(() => drafts.filter((d) => (filter === 'all' || d.platforms.includes(filter)) && (`${d.title} ${d.body}`).toLowerCase().includes(search.trim().toLowerCase())), [drafts, filter, search]);
  function newDraft() { setEditing(null); setForm({ title: '', body: '', platforms: ['linkedin'] }); setScheduleAt(''); setEditor(true); }
  function editDraft(d) { setEditing(d.id); setForm({ title: d.title, body: d.body, platforms: [...d.platforms] }); setScheduleAt(d.scheduledAt ? toLocalInput(d.scheduledAt) : ''); setEditor(true); }
  async function save(event) {
    event.preventDefault(); if (!form.body.trim() || form.platforms.length === 0) return;
    const payload = { title: form.title.trim() || 'Untitled draft', coreContent: form.body.trim(), variants: form.platforms.map((platform) => ({ platform, content: form.body.trim() })) };
    try {
      const response = await fetch('/api/v1/posts' + (editing ? '/' + editing : ''), {
        method: editing ? 'PATCH' : 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const data = response.status === 204 ? {} : await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'Could not save this draft.');
      const postId = editing || data.post?.id;
      if (scheduleAt && postId) {
        const scheduleResponse = await fetch('/api/v1/posts/' + postId + '/schedule', {
          method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scheduledAt: new Date(scheduleAt).toISOString(), timezone: scheduleTimezone })
        });
        const scheduleData = await scheduleResponse.json();
        if (!scheduleResponse.ok) throw new Error(scheduleData.error?.message || 'Draft saved, but the schedule could not be saved.');
      } else if (editing && postId) {
        const existing = drafts.find((draft) => draft.id === postId);
        if (existing?.status === 'SCHEDULED') {
          const unscheduleResponse = await fetch('/api/v1/posts/' + postId + '/unschedule', { method: 'PATCH', credentials: 'include' });
          if (!unscheduleResponse.ok) throw new Error('Draft saved, but its previous schedule could not be cancelled.');
        }
      }
      await loadServerDrafts(); setNotice(scheduleAt ? 'Post saved and scheduled' : editing ? 'Draft updated in your account' : 'Draft saved to your account'); setEditor(false);
    } catch (error) { setNotice(error.message || 'Could not save draft.'); }
  }
  async function removeDraft(id) {
    if (!window.confirm('Delete this draft? This cannot be undone.')) return;
    try {
      const response = await fetch('/api/v1/posts/' + id, { method: 'DELETE', credentials: 'include' });
      if (!response.ok && response.status !== 204) throw new Error('Could not delete this draft.');
      await loadServerDrafts(); setEditor(false); setNotice('Draft deleted');
    } catch (error) { setNotice(error.message); }
  }
  if (checkingSession) return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1020', color: '#fff', fontFamily: 'sans-serif' }}>Connecting to PostPilot…</main>;
  if (!user) return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#0b1020', color: '#fff', fontFamily: 'sans-serif' }}>
    <form onSubmit={submitAuth} style={{ width: 'min(100%, 420px)', padding: 32, border: '1px solid #29344d', borderRadius: 18, background: '#121b30' }}>
      <div style={{ color: '#91a9d7', letterSpacing: 3, fontSize: 12 }}>POSTPILOT</div>
      <h1 style={{ margin: '12px 0 8px' }}>{authMode === 'login' ? 'Welcome back' : authMode === 'register' ? 'Create your account' : authMode === 'forgot' ? 'Reset your password' : 'Choose a new password'}</h1>
      <p style={{ color: '#aab6cc', lineHeight: 1.5 }}>Sign in to keep your content drafts synced to your account.</p>
      {authMode === 'register' && <>
        <label style={{ display: 'block', marginTop: 22 }}>First name<input type="text" required maxLength={80} autoComplete="given-name" value={authForm.firstName} onChange={(e) => setAuthForm((v) => ({ ...v, firstName: e.target.value }))} style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: 8, padding: 13, borderRadius: 8, border: '1px solid #43516d', background: '#0b1222', color: '#fff' }} /></label>
        <label style={{ display: 'block', marginTop: 16 }}>Surname<input type="text" required maxLength={80} autoComplete="family-name" value={authForm.lastName} onChange={(e) => setAuthForm((v) => ({ ...v, lastName: e.target.value }))} style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: 8, padding: 13, borderRadius: 8, border: '1px solid #43516d', background: '#0b1222', color: '#fff' }} /></label>
      </>}
      <label style={{ display: 'block', marginTop: 22 }}>Email<input type="email" required autoComplete="email" value={authForm.email} onChange={(e) => setAuthForm((v) => ({ ...v, email: e.target.value }))} style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: 8, padding: 13, borderRadius: 8, border: '1px solid #43516d', background: '#0b1222', color: '#fff' }} /></label>
      {authMode !== 'forgot' && <label style={{ display: 'block', marginTop: 16 }}>Password<input type="password" required minLength={authMode === 'register' || authMode === 'reset' ? 12 : 1} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} value={authForm.password} onChange={(e) => setAuthForm((v) => ({ ...v, password: e.target.value }))} style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: 8, padding: 13, borderRadius: 8, border: '1px solid #43516d', background: '#0b1222', color: '#fff' }} /></label>}
      {(authMode === 'register' || authMode === 'reset') && <small style={{ display: 'block', color: '#aab6cc', marginTop: 8 }}>Use at least 12 characters.</small>}
      {authError && <p role="alert" style={{ color: '#ff9c9c' }}>{authError}</p>}{authNotice && <p role="status" style={{ color: '#a8d9b5' }}>{authNotice}</p>}
      <button disabled={authBusy} type="submit" style={{ width: '100%', marginTop: 22, padding: 14, border: 0, borderRadius: 9, background: '#7898e8', color: '#081124', fontWeight: 700 }}>{authBusy ? 'Please wait…' : authMode === 'login' ? 'Sign in' : authMode === 'register' ? 'Create account' : authMode === 'forgot' ? 'Send reset link' : 'Update password'}</button>
      {authMode === 'login' && <button type="button" onClick={() => { setAuthMode('forgot'); setAuthError(''); }} style={{ width: '100%', marginTop: 12, padding: 8, border: 0, background: 'transparent', color: '#b9c9ed' }}>Forgot password?</button>}
      <button type="button" onClick={() => { setAuthMode(authMode === 'register' || authMode === 'forgot' || authMode === 'reset' ? 'login' : 'register'); setAuthError(''); setAuthNotice(''); }} style={{ width: '100%', marginTop: 14, padding: 10, border: 0, background: 'transparent', color: '#b9c9ed' }}>{authMode === 'register' || authMode === 'forgot' || authMode === 'reset' ? 'Back to sign in' : 'New to PostPilot? Create an account'}</button>
    </form>
  </main>;
  const title = NAV.find((n) => n.id === page)?.label || 'Overview';
  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="#overview" onClick={() => setPage('overview')}><span className="brand-mark">P</span><span>postpilot<span className="brand-period">.</span><small>CONTENT WORKSPACE</small></span></a><div className="workspace-label">WORKSPACE</div><nav className="side-nav" aria-label="Main navigation">{NAV.map((n) => <button key={n.id} className={`nav-item ${page === n.id ? 'active' : ''}`} onClick={() => setPage(n.id)} aria-current={page === n.id ? 'page' : undefined}>{n.label}{n.id === 'content' && drafts.length > 0 && <span className="nav-count">{drafts.length}</span>}</button>)}</nav><div className="sidebar-bottom"><div className="sidebar-tip"><strong>Make every post count.</strong><p>Plan your ideas here. Connect your platforms when you're ready.</p></div><button type="button" className="profile-row" onClick={() => setPage('profile')} style={{ width: '100%', border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer' }}><div className="avatar">{(user.firstName?.[0] || user.email[0]).toUpperCase()}</div><div><strong>{[user.firstName, user.lastName].filter(Boolean).join(' ') || 'Complete your profile'}</strong><span>{user.email}</span></div></button></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>{title}</strong></div><div className="local-indicator">● {[user.firstName, user.lastName].filter(Boolean).join(' ') || user.email} <button onClick={signOut} style={{ marginLeft: 12, cursor: "pointer" }}>Sign out</button></div></header><div className="page-content">
      {page === 'profile' ? <section className="coming-soon"><div className="eyebrow">ACCOUNT SETTINGS</div><h1>My profile</h1><p>Manage the name shown across your PostPilot workspace.</p><form className="profile-form" onSubmit={updateProfile}><label className="profile-field">First name<input className="profile-input" required maxLength={80} value={user.firstName || ''} onChange={(e) => setUser((u) => ({ ...u, firstName: e.target.value }))} /></label><label className="profile-field">Surname<input className="profile-input" required maxLength={80} value={user.lastName || ''} onChange={(e) => setUser((u) => ({ ...u, lastName: e.target.value }))} /></label><label className="profile-field">Email address<input className="profile-input" disabled value={user.email} /></label>{authError && <p role="alert">{authError}</p>}<button className="primary-button" type="submit" disabled={authBusy}>{authBusy ? 'Saving…' : 'Save profile'}</button></form></section> : page === 'overview' || page === 'content' ? <><section className="page-heading"><div><div className="eyebrow">YOUR SOCIAL COMMAND CENTER</div><h1>{page === 'content' ? 'Content library' : 'Good ideas deserve a plan.'}</h1><p>{page === 'content' ? 'Create, organize and refine your content drafts.' : 'A clearer view of everything you’re preparing to publish.'}</p></div><button className="primary-button" onClick={newDraft}>＋ Create post</button></section>
      <section className="stats-grid"><article className="stat-card"><span>Total drafts</span><strong>{drafts.length.toString().padStart(2, '0')}</strong><small>Saved to your account</small></article><article className="stat-card"><span>Platforms selected</span><strong>{new Set(drafts.flatMap((d) => d.platforms)).size.toString().padStart(2, '0')}</strong><small>Across your drafts</small></article><article className="stat-card"><span>Scheduled</span><strong>{drafts.filter((d) => d.status === 'SCHEDULED').length.toString().padStart(2, '0')}</strong><small>Saved schedules · auto-publishing inactive</small></article><article className="stat-card"><span>Published</span><strong>00</strong><small>Publishing not connected</small></article></section>
      <section className="content-panel"><div className="panel-heading"><div><h2>{page === 'content' ? 'All content' : 'Your drafts'}</h2><p>Keep your ideas organized before they go live.</p></div><button className="text-button" onClick={() => { setPage('content'); setFilter('all'); }}>View all →</button></div><div className="toolbar"><div className="filter-tabs" role="group" aria-label="Filter drafts by platform"><button className={filter === 'all' ? 'selected' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All platforms</button>{PLATFORMS.map((p) => <button key={p.id} className={filter === p.id ? 'selected' : ''} aria-pressed={filter === p.id} onClick={() => setFilter(p.id)}>{p.name}</button>)}</div><label className="search-box">⌕ <input aria-label="Search drafts" placeholder="Search drafts" value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      {visible.length ? <div className="draft-list">{visible.map((d) => <article className="draft-row" key={d.id}><div className="draft-document">▤</div><button className="draft-main" onClick={() => editDraft(d)}><strong>{d.title}</strong><span>{d.body.replace(/\s+/g, ' ').slice(0, 110)}{d.body.length > 110 ? '…' : ''}</span><small>Updated {dateLabel(d.updatedAt || d.createdAt)}</small></button><div className="draft-platforms">{d.platforms.map((id) => { const p = PLATFORMS.find((x) => x.id === id); return p ? <span key={id} className={`platform-chip ${id}`} title={p.name}>{p.mark}</span> : null; })}</div><span className="status-pill">{d.status === 'SCHEDULED' ? 'Scheduled' : 'Draft'}</span><button className="more-button" onClick={() => editDraft(d)} aria-label={`Edit ${d.title}`}>···</button></article>)}</div> : <div className="empty-state"><div className="empty-art">✎</div><h3>{search || filter !== 'all' ? 'No matching drafts' : 'Your next great post starts here.'}</h3><p>{search || filter !== 'all' ? 'Try another search or platform filter.' : 'Capture an idea, choose where it belongs, and save it for later.'}</p>{!search && filter === 'all' && <button className="primary-button" onClick={newDraft}>＋ Create your first post</button>}</div>}</section><p className="bottom-note">✦ Your drafts are saved to your PostPilot account. Scheduling and publishing are not connected yet.</p></> : page === 'calendar' ? <section className="calendar-page"><div className="page-heading"><div><div className="eyebrow">YOUR PUBLISHING PLAN</div><h1>Calendar</h1><p>Review posts with a saved publishing date.</p></div><button className="primary-button" onClick={newDraft}>＋ Create post</button></div><div className="calendar-notice">Schedules are saved in your account. Automatic publishing is not active yet, so posts will not be sent to social platforms.</div><div className="calendar-list">{drafts.filter((draft) => draft.status === 'SCHEDULED' && draft.scheduledAt).sort((x,y) => new Date(x.scheduledAt)-new Date(y.scheduledAt)).map((draft) => <article className="calendar-row" key={draft.id}><div className="calendar-date"><strong>{new Date(draft.scheduledAt).toLocaleDateString(undefined,{day:'2-digit'})}</strong><span>{new Date(draft.scheduledAt).toLocaleDateString(undefined,{month:'short'})}</span></div><button className="calendar-post" onClick={() => editDraft(draft)}><strong>{draft.title}</strong><span>{draft.body.replace(/\s+/g,' ').slice(0,120)}{draft.body.length>120?'…':''}</span><small>{dateTimeLabel(draft.scheduledAt,draft.timezone)} · {draft.platforms.join(', ')}</small></button><button className="secondary-button" onClick={async () => { try { const r = await fetch('/api/v1/posts/'+draft.id+'/unschedule',{method:'PATCH',credentials:'include'}); const d = await r.json(); if(!r.ok) throw new Error(d.error?.message || 'Could not cancel schedule.'); await loadServerDrafts(); setNotice('Post returned to drafts'); } catch(e) { setNotice(e.message); } }}>Cancel schedule</button></article>)}{!drafts.some((draft) => draft.status === 'SCHEDULED' && draft.scheduledAt) && <div className="empty-state"><div className="empty-art">▦</div><h3>No scheduled posts yet</h3><p>Open a draft, choose a future date and time, and save its schedule.</p><button className="primary-button" onClick={() => setPage('content')}>View drafts</button></div>}</div></section> : page === 'history' ? <section className="history-page"><div className="page-heading"><div><div className="eyebrow">ACCOUNT ACTIVITY</div><h1>Publishing history & notifications</h1><p>Review publishing attempts and important updates from your workspace.</p></div></div>{historyError && <p className="history-error" role="alert">{historyError}</p>}{historyBusy && <p className="accounts-loading">Loading activity…</p>}<section className="content-panel history-panel"><div className="panel-heading"><div><h2>Publishing history</h2><p>Confirmed platform activity will appear here.</p></div></div>{historyItems.length ? <div className="history-list">{historyItems.map((item) => <article className="history-row" key={item.id}><div><strong>{item.post?.title || 'Untitled post'}</strong><span>{item.socialAccount?.platform || 'Platform'} · {item.socialAccount?.displayName || 'Social account'}</span><small>{item.attempts?.length ? item.attempts[0].status + ' · ' + dateTimeLabel(item.attempts[0].startedAt, 'UTC') : item.status}</small></div><span className="status-pill">{item.status}</span></article>)}</div> : !historyBusy && <div className="empty-state"><div className="empty-art">↗</div><h3>No publishing attempts yet</h3><p>Once an official social account is connected and a post is actually sent, its result will appear here.</p></div>}</section><section className="content-panel history-panel"><div className="panel-heading"><div><h2>Notifications {unreadCount > 0 ? '(' + unreadCount + ' unread)' : ''}</h2><p>Scheduling and account activity updates.</p></div>{unreadCount > 0 && <button className="text-button" onClick={markAllNotificationsRead}>Mark all as read</button>}</div>{notifications.length ? <div className="notification-list">{notifications.map((item) => <article className={'notification-row ' + (item.readAt ? '' : 'unread')} key={item.id}><div><strong>{item.title}</strong><p>{item.message}</p><small>{dateTimeLabel(item.createdAt, 'UTC')}</small></div>{!item.readAt && <button className="secondary-button" onClick={() => markNotificationRead(item.id)}>Mark read</button>}</article>)}</div> : !historyBusy && <div className="empty-state"><div className="empty-art">✦</div><h3>No notifications yet</h3><p>Important updates will appear here.</p></div>}</section></section> : page === 'accounts' ? <section className="accounts-page"><div className="page-heading"><div><div className="eyebrow">CONNECTED PLATFORMS</div><h1>Social accounts</h1><p>Review and manage the social profiles linked to your workspace.</p></div></div><div className="accounts-notice"><strong>Official account connection is being prepared.</strong><p>PostPilot will use each platform’s official authorization process. No passwords are collected here, and no account is shown as connected until authorization succeeds.</p></div>{accountsError && <p className="account-message error" role="alert">{accountsError}</p>}{accountsNotice && <p className="account-message success" role="status">{accountsNotice}</p>}{accountsBusy && <p className="accounts-loading">Loading your connected accounts…</p>}<div className="social-account-grid">{PLATFORMS.map((platform) => { const matches = socialAccounts.filter((account) => account.platform === platform.id && account.status !== 'DISCONNECTED'); return <article className="social-account-card" key={platform.id}><div className="social-account-top"><span className={`platform-chip ${platform.id}`}>{platform.mark}</span><span className={matches.length ? 'account-status connected' : 'account-status'}>{matches.length ? 'Connected' : 'Not connected'}</span></div><h2>{platform.name}</h2>{matches.length ? <div className="connected-account-list">{matches.map((account) => <div className="connected-account" key={account.id}><div><strong>{account.displayName || platform.name + ' account'}</strong><small>Connected {dateLabel(account.connectedAt)}</small></div><button className="disconnect-button" disabled={accountsBusy} onClick={() => disconnectSocialAccount(account)}>Disconnect</button></div>)}</div> : <p className="account-description">No {platform.name} account is linked to this workspace.</p>}<button className="connect-placeholder" type="button" disabled title="Official OAuth setup is required before accounts can be connected">{matches.length ? 'Add another account' : 'Connect account'} <span>OAuth setup required</span></button></article>; })}</div><p className="accounts-footnote">Connecting accounts will become available after the official developer applications, callback URLs and secure token storage are configured. This screen does not simulate a connection.</p></section> : <section className="coming-soon"><div className="eyebrow">COMING IN A LATER MILESTONE</div><h1>{title}</h1><p>This area is on the PostPilot roadmap. We’ll activate it when its underlying workflow is ready—no simulated connections or publishing activity.</p><button className="secondary-button" onClick={() => setPage('content')}>Back to content →</button></section>}
    </div></main>
    {editor && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditor(false); }}><section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title"><div className="editor-header"><div><div className="eyebrow">CONTENT STUDIO</div><h2 id="editor-title">{editing ? 'Edit your draft' : 'Create a post'}</h2></div><button className="close-button" onClick={() => setEditor(false)} aria-label="Close editor">×</button></div><form onSubmit={save}><label className="field-label" htmlFor="post-title">Post title <span>OPTIONAL</span></label><input ref={titleInputRef} id="post-title" className="title-input" value={form.title} maxLength={100} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Give your idea a name" /><section className="schedule-controls schedule-controls-priority"><div className="field-label">SCHEDULE THIS POST <span>OPTIONAL</span></div><label className="schedule-label">Choose date and time<input className="schedule-input" type="datetime-local" min={toLocalInput(new Date(Date.now()+60000).toISOString())} value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} /></label><small>Time zone: {scheduleTimezone}. Choose a future time to save this post as scheduled. It will not publish automatically yet.</small></section><label className="field-label body-label" htmlFor="post-body">Your content <span>{form.body.length} CHARACTERS</span></label><textarea id="post-body" className="body-input" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} placeholder="Start writing your post..." required rows={9} /><div id="platform-label" className="field-label platform-label">Prepare for <span>SELECT ONE OR MORE</span></div><div className="platform-options" role="group" aria-labelledby="platform-label">{PLATFORMS.map((p) => <button type="button" key={p.id} className={`platform-option ${form.platforms.includes(p.id) ? 'chosen' : ''}`} aria-pressed={form.platforms.includes(p.id)} onClick={() => setForm((f) => ({ ...f, platforms: f.platforms.includes(p.id) ? f.platforms.filter((id) => id !== p.id) : [...f.platforms, p.id] }))}><span className={`platform-chip ${p.id}`}>{p.mark}</span>{p.name}<span className="checkmark">{form.platforms.includes(p.id) ? '✓' : '+'}</span></button>)}</div><section className="post-preview" aria-live="polite"><div className="post-preview-heading"><div><span className="eyebrow">LIVE PREVIEW</span><h3>{PLATFORMS.find((p) => p.id === form.platforms[0])?.name || 'Platform'} preview</h3></div><span className="preview-count">{form.body.length.toLocaleString()} / 30,000</span></div><article className="preview-card"><div className="preview-author"><span className={`platform-chip ${form.platforms[0] || 'linkedin'}`}>{PLATFORMS.find((p) => p.id === form.platforms[0])?.mark || 'in'}</span><div><strong>{[user.firstName, user.lastName].filter(Boolean).join(' ') || 'Your name'}</strong><small>{PLATFORMS.find((p) => p.id === form.platforms[0])?.name || 'LinkedIn'} · Preview only</small></div></div>{form.title.trim() && <strong className="preview-title">{form.title}</strong>}<p className="preview-content">{form.body || 'Your post preview will appear here as you write.'}</p></article><p className="preview-note">This is an approximate text preview, not an exact platform rendering. Select another platform above to switch the preview.</p></section>
      <p className="editor-footnote">Your content is saved privately to your PostPilot account. A selected date saves a schedule; automatic publishing is not active yet.</p><div className="editor-actions"><button type="button" className="secondary-button" onClick={() => setEditor(false)}>Cancel</button>{editing && <button type="button" className="delete-button" onClick={() => removeDraft(editing)}>Delete</button>}<button type="submit" className="primary-button" disabled={!form.body.trim() || form.platforms.length === 0}>Save {editing ? 'changes' : 'draft'}</button></div></form></section></div>}
    {notice && <div className="toast" role="status">✓ {notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
  </div>;
}
