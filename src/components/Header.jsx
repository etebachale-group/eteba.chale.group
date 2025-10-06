const { Navbar, Container, Nav, Badge, Button, Dropdown } = ReactBootstrap;
const { Link, NavLink } = ReactRouterDOM;

function DarkModeToggle() {
  const getSystem = () => (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const [mode, setMode] = React.useState(() => localStorage.getItem('theme-mode') || 'auto');
  const [theme, setTheme] = React.useState(() => (mode === 'auto' ? getSystem() : mode));
  React.useEffect(() => {
    const t = mode === 'auto' ? getSystem() : mode;
    setTheme(t);
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('theme-mode', mode);
  }, [mode]);
  React.useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (mode === 'auto') document.documentElement.setAttribute('data-theme', getSystem()); };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [mode]);
  return (
    <Dropdown align="end">
      <Dropdown.Toggle size="sm" variant="outline-info">Tema: {mode === 'auto' ? 'Auto' : (theme === 'light' ? 'Claro' : 'Oscuro')}</Dropdown.Toggle>
      <Dropdown.Menu>
        <Dropdown.Item active={mode==='auto'} onClick={()=>setMode('auto')}>Auto (sistema)</Dropdown.Item>
        <Dropdown.Item active={mode==='light'} onClick={()=>setMode('light')}>Claro</Dropdown.Item>
        <Dropdown.Item active={mode==='dark'} onClick={()=>setMode('dark')}>Oscuro</Dropdown.Item>
      </Dropdown.Menu>
    </Dropdown>
  );
}

function Icon({ name, size = 18 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'grid') {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1" fill="currentColor" stroke="none" />
        <rect x="14" y="3" width="7" height="7" rx="1" fill="currentColor" stroke="none" />
        <rect x="3" y="14" width="7" height="7" rx="1" fill="currentColor" stroke="none" />
        <rect x="14" y="14" width="7" height="7" rx="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === 'images') {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" />
        <circle cx="9" cy="10" r="1.5" fill="currentColor" stroke="none" />
        <path d="M5 17l5-5 4 4 3-3 2 2" stroke="currentColor" />
      </svg>
    );
  }
  if (name === 'cart') {
    return (
      <svg {...common}>
        <path d="M4 6h2l2 10h9l2-7H7" />
        <circle cx="9" cy="20" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="17" cy="20" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === 'person') {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="3" />
        <path d="M5 20c0-3.3137 3.134-6 7-6s7 2.6863 7 6" />
      </svg>
    );
  }
  if (name === 'speedometer') {
    return (
      <svg {...common}>
        <path d="M5 17a7 7 0 1 1 14 0" />
        <path d="M12 12l4-2" />
        <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === 'bell') {
    return (
      <svg {...common}>
        <path d="M18 16V11a6 6 0 10-12 0v5l-1.5 2h15L18 16z" />
        <circle cx="12" cy="20" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return null;
}

function PaletteToggle() {
  const palettes = {
    tech: { label: 'Tech', accent1: '#6d28d9', accent2: '#0891b2', primary: '#7c3aed', secondary: '#22c55e', warning: '#f59e0b', danger: '#ef4444', info: '#06b6d4', linkDark:'#91e0ff', linkLight:'#2563eb' },
    emerald: { label: 'Emerald', accent1: '#065f46', accent2: '#0d9488', primary: '#10b981', secondary: '#14b8a6', warning: '#f59e0b', danger: '#ef4444', info: '#06b6d4', linkDark:'#6ee7b7', linkLight:'#047857' },
    rose: { label: 'Rose', accent1: '#be123c', accent2: '#f97316', primary: '#f43f5e', secondary: '#fb7185', warning: '#f59e0b', danger: '#ef4444', info: '#06b6d4', linkDark:'#fda4af', linkLight:'#be123c' },
    indigo: { label: 'Indigo', accent1: '#3730a3', accent2: '#2563eb', primary: '#6366f1', secondary: '#3b82f6', warning: '#f59e0b', danger: '#ef4444', info: '#06b6d4', linkDark:'#a5b4fc', linkLight:'#1d4ed8' },
    gray: { label: 'Minimal', accent1: '#334155', accent2: '#64748b', primary: '#475569', secondary: '#94a3b8', warning: '#f59e0b', danger: '#ef4444', info: '#06b6d4', linkDark:'#cbd5e1', linkLight:'#334155' },
  };
  const [mode, setMode] = React.useState(() => localStorage.getItem('palette') || 'tech');
  const [theme, setTheme] = React.useState(() => document.documentElement.getAttribute('data-theme') || 'dark');

  React.useEffect(() => {
    const obs = new MutationObserver(() => setTheme(document.documentElement.getAttribute('data-theme') || 'dark'));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  function hexToRgba(hex, alpha) {
    const m = hex.replace('#','');
    const bigint = parseInt(m.length===3 ? m.split('').map(c=>c+c).join('') : m, 16);
    const r = (bigint >> 16) & 255; const g = (bigint >> 8) & 255; const b = bigint & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function apply(p) {
    const pal = palettes[p] || palettes.tech;
    const root = document.documentElement;
  // Add a transient class to animate the palette change
  root.classList.add('palette-animating');
  window.clearTimeout(apply._t);
  apply._t = window.setTimeout(() => root.classList.remove('palette-animating'), 650);
    root.style.setProperty('--accent-1', pal.accent1);
    root.style.setProperty('--accent-2', pal.accent2);
    root.style.setProperty('--primary', pal.primary);
    root.style.setProperty('--secondary', pal.secondary);
    root.style.setProperty('--warning', pal.warning);
    root.style.setProperty('--danger', pal.danger);
    root.style.setProperty('--info', pal.info);
    root.style.setProperty('--link-dark', pal.linkDark);
    root.style.setProperty('--link-light', pal.linkLight);
    root.style.setProperty('--ring', hexToRgba(pal.primary, 0.25));
  // Derived semi-transparent accents for backgrounds
  root.style.setProperty('--accent-1-weak', hexToRgba(pal.accent1, 0.18));
  root.style.setProperty('--accent-2-weak', hexToRgba(pal.accent2, 0.18));
  root.style.setProperty('--accent-1-soft', hexToRgba(pal.accent1, 0.10));
  root.style.setProperty('--accent-2-soft', hexToRgba(pal.accent2, 0.10));
    localStorage.setItem('palette', p);
    setMode(p);
  }

  React.useEffect(() => { apply(mode); /* eslint-disable-next-line */ }, []);

  return (
    <Dropdown align="end">
      <Dropdown.Toggle size="sm" variant="outline-secondary">Colores: {palettes[mode]?.label || 'Tech'}</Dropdown.Toggle>
      <Dropdown.Menu>
        {Object.entries(palettes).map(([key, pal]) => (
          <Dropdown.Item key={key} active={mode===key} onClick={()=>apply(key)}>
            <span className="me-2 align-middle" style={{display:'inline-block',width:12,height:12,borderRadius:12, background: `linear-gradient(135deg, ${pal.primary}, ${pal.accent2})`}}></span>
            {pal.label}
          </Dropdown.Item>
        ))}
      </Dropdown.Menu>
    </Dropdown>
  );
}

function Header({ notifications = [] }) {
  const unread = notifications.filter(n => !n.read_at).length;
  const [theme, setThemeState] = React.useState(() => document.documentElement.getAttribute('data-theme') || 'dark');
  React.useEffect(() => {
    const obs = new MutationObserver(() => setThemeState(document.documentElement.getAttribute('data-theme') || 'dark'));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return (
    <Navbar expand="lg" className="navbar shadow-sm" variant="dark">
      <Container>
        <Navbar.Brand as={NavLink} to="/" className="d-flex align-items-center gap-2">
          <img src="img/logo.png" height="32" className="me-1" alt="logo" />
          <span className="fw-semibold">Eteba Chale Group</span>
        </Navbar.Brand>
        <Navbar.Toggle aria-controls="nav" />
        <Navbar.Collapse id="nav">
          <Nav className="me-auto align-items-lg-center">
            <Nav.Link as={NavLink} to="/services" className="d-flex align-items-center gap-2">
              <Icon name="grid" /><span>Servicios</span>
            </Nav.Link>
            <Nav.Link as={NavLink} to="/examples" className="d-flex align-items-center gap-2">
              <Icon name="images" /><span>Ejemplos</span>
            </Nav.Link>
            <Nav.Link as={NavLink} to="/cart" className="d-flex align-items-center gap-2 position-relative">
              <Icon name="cart" /><span>Carrito</span>
            </Nav.Link>
            <Nav.Link as={NavLink} to="/account" className="d-flex align-items-center gap-2">
              <Icon name="person" /><span>Cuenta</span>
            </Nav.Link>
            <Nav.Link as={NavLink} to="/admin" className="d-flex align-items-center gap-2">
              <Icon name="speedometer" /><span>Admin</span>
            </Nav.Link>
          </Nav>
          <div className="d-flex align-items-center gap-2">
            <Nav.Link as={NavLink} to="/notifications" className="d-flex align-items-center gap-2 position-relative">
              <Icon name="bell" />
              <span className="d-none d-sm-inline">Notificaciones</span>
              {unread > 0 && (<Badge bg="info">{unread}</Badge>)}
            </Nav.Link>
            <PaletteToggle />
            <DarkModeToggle />
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

window.Header = Header;
