const sections = ['Overview', 'Content', 'Calendar', 'Publishing history', 'Social accounts', 'Settings'];

export default function App() {
  return (
    <main style={{ minHeight: '100vh', background: '#0b1220', color: '#e5edf8', fontFamily: 'Inter, system-ui, sans-serif', padding: '32px', boxSizing: 'border-box' }}>
      <header style={{ maxWidth: 1080, margin: '0 auto' }}>
        <p style={{ color: '#7da8f7', letterSpacing: '0.16em', fontSize: 12, fontWeight: 700 }}>POSTPILOT</p>
        <h1 style={{ fontSize: 'clamp(30px, 5vw, 46px)', margin: '12px 0' }}>Your content, in one place.</h1>
        <p style={{ color: '#9aaac0', maxWidth: 620, lineHeight: 1.7 }}>A workspace for preparing, organizing and scheduling social content across your connected platforms.</p>
        <nav aria-label="Main navigation" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '32px 0' }}>
          {sections.map((section, index) => (
            <span key={section} style={{ border: '1px solid #26364d', borderRadius: 8, padding: '9px 13px', color: index === 0 ? '#ffffff' : '#9aaac0', background: index === 0 ? '#1b3152' : 'transparent', fontSize: 14 }}>{section}</span>
          ))}
        </nav>
        <section aria-labelledby="setup-title" style={{ border: '1px solid #26364d', borderRadius: 14, padding: 24, background: '#101b2d' }}>
          <p style={{ color: '#7da8f7', fontSize: 12, fontWeight: 700, letterSpacing: '0.12em' }}>FOUNDATION STATUS</p>
          <h2 id="setup-title" style={{ margin: '8px 0', fontSize: 22 }}>The workspace is being set up</h2>
          <p style={{ color: '#9aaac0', lineHeight: 1.7, marginBottom: 0 }}>This is the initial application shell. Connectors, content management, authentication and publishing workflows are not implemented yet.</p>
        </section>
      </header>
    </main>
  );
}
