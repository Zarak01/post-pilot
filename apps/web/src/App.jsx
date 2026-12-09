import { useEffect, useMemo, useRef, useState } from 'react';

const KEY = 'postpilot.drafts.v1';
const PLATFORMS = [{ id: 'linkedin', name: 'LinkedIn', mark: 'in' }, { id: 'instagram', name: 'Instagram', mark: '◎' }, { id: 'facebook', name: 'Facebook', mark: 'f' }, { id: 'x', name: 'X', mark: '𝕏' }];
const NAV = [{ id: 'overview', label: 'Overview' }, { id: 'content', label: 'Content' }, { id: 'calendar', label: 'Calendar' }, { id: 'history', label: 'Publishing history' }, { id: 'accounts', label: 'Social accounts' }];
function loadDrafts() { try { const value = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(value)) return []; return value.filter((d) => d && typeof d.id === 'string' && typeof d.body === 'string' && Array.isArray(d.platforms)).map((d) => ({ ...d, title: typeof d.title === 'string' ? d.title : 'Untitled draft', platforms: d.platforms.filter((id) => PLATFORMS.some((p) => p.id === id)) })); } catch { return []; } }
function dateLabel(value) { if (!value) return 'No date'; const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Unknown date' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date); }

export default function App() {
  const [drafts, setDrafts] = useState(loadDrafts);
  const [page, setPage] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ title: '', body: '', platforms: ['linkedin'] });
  const titleInputRef = useRef(null);
  const previousFocusRef = useRef(null);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(drafts)); } catch { setNotice('Browser storage is unavailable. Your latest changes may not persist.'); } }, [drafts]);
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
  function newDraft() { setEditing(null); setForm({ title: '', body: '', platforms: ['linkedin'] }); setEditor(true); }
  function editDraft(d) { setEditing(d.id); setForm({ title: d.title, body: d.body, platforms: [...d.platforms] }); setEditor(true); }
  function save(event) { event.preventDefault(); if (!form.body.trim() || form.platforms.length === 0) return; const now = new Date().toISOString(); if (editing) { setDrafts((all) => all.map((d) => d.id === editing ? { ...d, ...form, title: form.title.trim() || 'Untitled draft', updatedAt: now } : d)); setNotice('Draft updated'); } else { setDrafts((all) => [{ id: crypto.randomUUID(), ...form, title: form.title.trim() || 'Untitled draft', createdAt: now, updatedAt: now }, ...all]); setNotice('Draft saved'); } setEditor(false); }
  function removeDraft(id) { if (window.confirm('Delete this draft? This cannot be undone.')) { setDrafts((all) => all.filter((d) => d.id !== id)); setEditor(false); setNotice('Draft deleted'); } }
  const title = NAV.find((n) => n.id === page)?.label || 'Overview';
  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="#overview" onClick={() => setPage('overview')}><span className="brand-mark">P</span><span>postpilot<span className="brand-period">.</span><small>CONTENT WORKSPACE</small></span></a><div className="workspace-label">WORKSPACE</div><nav className="side-nav" aria-label="Main navigation">{NAV.map((n) => <button key={n.id} className={`nav-item ${page === n.id ? 'active' : ''}`} onClick={() => setPage(n.id)} aria-current={page === n.id ? 'page' : undefined}>{n.label}{n.id === 'content' && drafts.length > 0 && <span className="nav-count">{drafts.length}</span>}</button>)}</nav><div className="sidebar-bottom"><div className="sidebar-tip"><strong>Make every post count.</strong><p>Plan your ideas here. Connect your platforms when you're ready.</p></div><div className="profile-row"><div className="avatar">PP</div><div><strong>My workspace</strong><span>Personal creator</span></div></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>{title}</strong></div><span className="local-indicator">● Local workspace</span></header><div className="page-content">
      {page === 'overview' || page === 'content' ? <><section className="page-heading"><div><div className="eyebrow">YOUR SOCIAL COMMAND CENTER</div><h1>{page === 'content' ? 'Content library' : 'Good ideas deserve a plan.'}</h1><p>{page === 'content' ? 'Create, organize and refine your content drafts.' : 'A clearer view of everything you’re preparing to publish.'}</p></div><button className="primary-button" onClick={newDraft}>＋ Create post</button></section>
      <section className="stats-grid"><article className="stat-card"><span>Total drafts</span><strong>{drafts.length.toString().padStart(2, '0')}</strong><small>Saved in this browser</small></article><article className="stat-card"><span>Platforms selected</span><strong>{new Set(drafts.flatMap((d) => d.platforms)).size.toString().padStart(2, '0')}</strong><small>Across your drafts</small></article><article className="stat-card"><span>Scheduled</span><strong>00</strong><small>Scheduling not connected</small></article><article className="stat-card"><span>Published</span><strong>00</strong><small>Publishing not connected</small></article></section>
      <section className="content-panel"><div className="panel-heading"><div><h2>{page === 'content' ? 'All content' : 'Your drafts'}</h2><p>Keep your ideas organized before they go live.</p></div><button className="text-button" onClick={() => { setPage('content'); setFilter('all'); }}>View all →</button></div><div className="toolbar"><div className="filter-tabs" role="group" aria-label="Filter drafts by platform"><button className={filter === 'all' ? 'selected' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All platforms</button>{PLATFORMS.map((p) => <button key={p.id} className={filter === p.id ? 'selected' : ''} aria-pressed={filter === p.id} onClick={() => setFilter(p.id)}>{p.name}</button>)}</div><label className="search-box">⌕ <input aria-label="Search drafts" placeholder="Search drafts" value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      {visible.length ? <div className="draft-list">{visible.map((d) => <article className="draft-row" key={d.id}><div className="draft-document">▤</div><button className="draft-main" onClick={() => editDraft(d)}><strong>{d.title}</strong><span>{d.body.replace(/\s+/g, ' ').slice(0, 110)}{d.body.length > 110 ? '…' : ''}</span><small>Updated {dateLabel(d.updatedAt || d.createdAt)}</small></button><div className="draft-platforms">{d.platforms.map((id) => { const p = PLATFORMS.find((x) => x.id === id); return p ? <span key={id} className={`platform-chip ${id}`} title={p.name}>{p.mark}</span> : null; })}</div><span className="status-pill">Draft</span><button className="more-button" onClick={() => editDraft(d)} aria-label={`Edit ${d.title}`}>···</button></article>)}</div> : <div className="empty-state"><div className="empty-art">✎</div><h3>{search || filter !== 'all' ? 'No matching drafts' : 'Your next great post starts here.'}</h3><p>{search || filter !== 'all' ? 'Try another search or platform filter.' : 'Capture an idea, choose where it belongs, and save it for later.'}</p>{!search && filter === 'all' && <button className="primary-button" onClick={newDraft}>＋ Create your first post</button>}</div>}</section><p className="bottom-note">✦ Your drafts stay in this browser for now. Cloud sync and publishing are later milestones.</p></> : <section className="coming-soon"><div className="eyebrow">COMING IN A LATER MILESTONE</div><h1>{title}</h1><p>This area is on the PostPilot roadmap. We’ll activate it when its underlying workflow is ready—no simulated connections or publishing activity.</p><button className="secondary-button" onClick={() => setPage('content')}>Back to content →</button></section>}
    </div></main>
    {editor && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditor(false); }}><section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title"><div className="editor-header"><div><div className="eyebrow">CONTENT STUDIO</div><h2 id="editor-title">{editing ? 'Edit your draft' : 'Create a post'}</h2></div><button className="close-button" onClick={() => setEditor(false)} aria-label="Close editor">×</button></div><form onSubmit={save}><label className="field-label" htmlFor="post-title">Post title <span>OPTIONAL</span></label><input ref={titleInputRef} id="post-title" className="title-input" value={form.title} maxLength={100} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Give your idea a name" /><label className="field-label body-label" htmlFor="post-body">Your content <span>{form.body.length} CHARACTERS</span></label><textarea id="post-body" className="body-input" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} placeholder="Start writing your post..." required rows={9} /><div id="platform-label" className="field-label platform-label">Prepare for <span>SELECT ONE OR MORE</span></div><div className="platform-options" role="group" aria-labelledby="platform-label">{PLATFORMS.map((p) => <button type="button" key={p.id} className={`platform-option ${form.platforms.includes(p.id) ? 'chosen' : ''}`} aria-pressed={form.platforms.includes(p.id)} onClick={() => setForm((f) => ({ ...f, platforms: f.platforms.includes(p.id) ? f.platforms.filter((id) => id !== p.id) : [...f.platforms, p.id] }))}><span className={`platform-chip ${p.id}`}>{p.mark}</span>{p.name}<span className="checkmark">{form.platforms.includes(p.id) ? '✓' : '+'}</span></button>)}</div><p className="editor-footnote">Saving creates a private draft in this browser. It will not publish or schedule anything.</p><div className="editor-actions"><button type="button" className="secondary-button" onClick={() => setEditor(false)}>Cancel</button>{editing && <button type="button" className="delete-button" onClick={() => removeDraft(editing)}>Delete</button>}<button type="submit" className="primary-button" disabled={!form.body.trim() || form.platforms.length === 0}>Save {editing ? 'changes' : 'draft'}</button></div></form></section></div>}
    {notice && <div className="toast" role="status">✓ {notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
  </div>;
}
