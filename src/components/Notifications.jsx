window.Notifications = function Notifications() {
  const { Offcanvas, Modal, ListGroup, Badge, Button } = ReactBootstrap;
  const navigate = ReactRouterDOM.useNavigate();
  const [items, setItems] = React.useState([]);
  const [isSmall, setIsSmall] = React.useState(() => window.innerWidth < 576);
  const scrollRef = React.useRef(null);
  const SCROLL_KEY = 'notifications:scrollTop';
  const FILTER_KEY = 'notifications:showUnreadOnly';
  const [showUnreadOnly, setShowUnreadOnly] = React.useState(() => localStorage.getItem(FILTER_KEY) === '1');
  React.useEffect(()=>{
    api.getNotifications().then(setItems).catch(()=>{});
    const onResize = () => setIsSmall(window.innerWidth < 576);
    window.addEventListener('resize', onResize);
    return ()=> window.removeEventListener('resize', onResize);
  },[]);

  // Restore and persist scroll position
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const saved = Number(localStorage.getItem(SCROLL_KEY) || 0);
    if (!Number.isNaN(saved) && saved > 0) {
      try { el.scrollTop = saved; } catch(_) {}
    }
    const onScroll = () => { try { localStorage.setItem(SCROLL_KEY, String(el.scrollTop || 0)); } catch(_) {} };
    el.addEventListener('scroll', onScroll);
    return () => {
      try { localStorage.setItem(SCROLL_KEY, String(el.scrollTop || 0)); } catch(_) {}
      el.removeEventListener('scroll', onScroll);
    };
  }, [isSmall, items.length]);

  function goBack() {
    try {
      if (window.history.length > 1) navigate(-1);
      else navigate('/', { replace: true });
    } catch(_) { navigate('/', { replace: true }); }
  }

  async function markRead(id) {
    try { await api.readNotification(id); setItems(xs=>xs.map(x=>x.id===id?{...x, read_at: (new Date()).toISOString().slice(0,19).replace('T',' ')}:x));
      window.dispatchEvent(new CustomEvent('notifications:updated')); } catch(_){}
  }
  async function markAll() {
    try { await api.readAllNotifications(); setItems(xs=>xs.map(x=>({...x, read_at: (new Date()).toISOString().slice(0,19).replace('T',' ')})));
      window.dispatchEvent(new CustomEvent('notifications:updated')); } catch(_){}
  }

  async function deleteAll() {
    if (!confirm('¿Borrar todas las notificaciones? Esta acción no se puede deshacer.')) return;
    try {
      await api.deleteAllNotifications();
      setItems([]);
      window.dispatchEvent(new CustomEvent('notifications:updated'));
    } catch(_) {}
  }

  const unreadCount = React.useMemo(() => items.filter(n=>!n.read_at).length, [items]);
  function toggleUnread() {
    const next = !showUnreadOnly;
    setShowUnreadOnly(next);
    try { localStorage.setItem(FILTER_KEY, next ? '1' : '0'); } catch(_) {}
  }

  function ContentHeader({ onClose }) {
    return (
      <div className="d-flex align-items-center justify-content-between w-100 gap-2">
        <div className="d-flex align-items-center gap-2">
          <span>Notificaciones</span>
          <Badge bg={unreadCount>0? 'info':'secondary'}>{unreadCount}</Badge>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Button size="sm" variant={showUnreadOnly? 'info':'outline-secondary'} onClick={toggleUnread}>
            {showUnreadOnly ? 'Ver todas' : 'Solo no leídas'}
          </Button>
          <Button size="sm" variant="outline-secondary" onClick={markAll}>Marcar todas como leídas</Button>
          <Button size="sm" variant="outline-danger" onClick={deleteAll}>Borrar todas</Button>
        </div>
      </div>
    );
  }

  function ContentBody() {
    const visible = showUnreadOnly ? items.filter(n=>!n.read_at) : items;
    return (
      <div ref={scrollRef} style={{ maxHeight: isSmall ? '70vh' : 'calc(100vh - 140px)', overflowY: 'auto' }}>
      <ListGroup>
        {visible.map(n => {
          let actions = []; let message = n.body;
          try {
            const parsed = JSON.parse(n.body);
            if (parsed) {
              message = parsed.message || n.title;
              if (Array.isArray(parsed.actions)) actions = parsed.actions;
              else if (parsed.action && parsed.action.href) actions = [parsed.action];
              if (parsed.preview && !actions.some(a => String(a.label||'').toLowerCase().includes('preview'))) {
                actions = [{ label: 'Ver preview', href: parsed.preview }, ...actions];
              }
            }
          } catch(_) {}

          function renderAction(action, i) {
            const href = String(action.href || '');
            const isExternal = /^https?:\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:');
            if (isExternal) {
              return (
                <a key={i} href={href} target="_blank" rel="noopener noreferrer" onClick={()=>markRead(n.id)} className="btn btn-sm btn-primary">{action.label || 'Abrir'}</a>
              );
            }
            let to = href;
            if (href.startsWith('#')) {
              to = href;
            } else if (href.includes('#')) {
              to = '#' + href.split('#')[1];
            } else if (href.startsWith('/')) {
              to = '#'+href;
            } else {
              to = '#/'+href.replace(/^\/?/, '');
            }
            return <Button key={i} size="sm" as={ReactRouterDOM.Link} to={to} onClick={()=>markRead(n.id)} variant="primary">{action.label || 'Abrir'}</Button>;
          }

          return (
            <ListGroup.Item key={n.id} className="d-flex justify-content-between align-items-center">
              <div>
                <div className="fw-bold">{n.title}</div>
                <div className="small text-muted">{message}</div>
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap justify-content-end">
                {actions.map((a,i)=>renderAction(a,i))}
                {!n.read_at && <Badge bg="info">Nuevo</Badge>}
              </div>
            </ListGroup.Item>
          );
        })}
        {visible.length === 0 && (
          <div className="text-muted">
            {showUnreadOnly ? 'No hay notificaciones no leídas' : 'Sin notificaciones'}
          </div>
        )}
      </ListGroup>
      </div>
    );
  }

  if (isSmall) {
    return (
      <Modal show={true} onHide={goBack} centered size="lg" className="modal-notifications">
        <Modal.Header closeButton>
          <Modal.Title><ContentHeader/></Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <ContentBody/>
        </Modal.Body>
      </Modal>
    );
  }

  return (
    <Offcanvas show={true} onHide={goBack} placement="end" scroll={true} backdrop={true} className="offcanvas-notifications">
      <Offcanvas.Header closeButton>
        <Offcanvas.Title><ContentHeader/></Offcanvas.Title>
      </Offcanvas.Header>
      <Offcanvas.Body>
        <ContentBody/>
      </Offcanvas.Body>
    </Offcanvas>
  );
};
