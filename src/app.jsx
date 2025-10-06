const { BrowserRouter, HashRouter, Routes, Route, useNavigate, useParams, Link, NavLink } = ReactRouterDOM;
const { Container, Row, Col, Button, Form, Spinner, ProgressBar, Toast, ToastContainer, Badge } = ReactBootstrap;
const { motion, AnimatePresence } = window.framerMotion || {};

function useFetchServices() {
  const [data, setData] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  React.useEffect(() => {
    api.getServices()
      .then(setData)
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);
  return { data, loading, error };
}

function Landing() {
  const Motion = motion?.div || 'div';
  const navigate = useNavigate();
  const [services, setServices] = React.useState([]);
  const [examples, setExamples] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState('');
  React.useEffect(()=>{
    (async()=>{
      try {
        const [svc, ex] = await Promise.all([
          api.getServices(),
          api.getExamples().then(async (base)=>{
            // best-effort: bring preview thumbs
            try {
              const withPrev = await Promise.all(base.slice(0,6).map(async (s) => {
                try {
                  const p = await api.request(`/api/examples/preview?url=${encodeURIComponent(s.url)}`);
                  const prox = (u) => u ? `${window.API_BASE}/api/examples/proxy-image?url=${encodeURIComponent(u)}` : '';
                  return { ...s, _preview: { ...p, image: prox(p.image) } };
                } catch { return s; }
              }));
              return withPrev;
            } catch { return base; }
          })
        ]);
        setServices(svc);
        setExamples(ex);
      } catch(e){ setErr(String(e.message||e)); }
      finally { setLoading(false); }
    })();
  },[]);
  return (
    <Container className="py-5">
  {window.CarouselHome ? <window.CarouselHome/> : null}
      <div className="hero p-5 text-white mb-5">
        <h1 className="display-4 fw-bold">Eteba Chale Group</h1>
        <p className="lead mb-4">Portafolios, E-commerce, E-learning y Sistemas remotos. Lanza tu proyecto con nosotros.</p>
        <Button onClick={()=>navigate('/services')} variant="light" size="lg">Explorar servicios</Button>
      </div>
      {err && <div className="text-danger mb-3">{err}</div>}
      {/* Servicios destacados */}
      <div className="d-flex justify-content-between align-items-end mb-2">
        <h3 className="mb-0">Servicios</h3>
        <Button size="sm" variant="outline-secondary" onClick={()=>navigate('/services')}>Ver todos</Button>
      </div>
      {loading ? <Spinner animation="border"/> : (
        <Row xs={1} md={2} lg={3} className="g-3 mb-4">
          {services.slice(0,6).map((s)=>(
            <Col key={s.id}>
              <window.ServiceCard service={s} onSelect={(svc)=>navigate(`/services/${svc.slug||svc.id}`)} />
            </Col>
          ))}
          {services.length===0 && <div className="text-muted">No hay servicios aún.</div>}
        </Row>
      )}
      {/* Ejemplos */}
      <div className="d-flex justify-content-between align-items-end mb-2">
        <h3 className="mb-0">Ejemplos</h3>
        <Button size="sm" variant="outline-secondary" onClick={()=>navigate('/examples')}>Ver más</Button>
      </div>
      {loading ? <Spinner animation="border"/> : (
        <Row xs={1} md={2} lg={3} className="g-3">
          {examples.slice(0,6).map((s, idx)=>(
            <Col key={idx}>
              <div className="card h-100">
                {(s.image || s._preview?.image) ? (
                  <div className="ratio ratio-16x9 bg-dark-subtle">
                    <img src={s.image || s._preview?.image} alt={s.title} className="card-img-top object-fit-cover" />
                  </div>
                ) : (
                  <div className="ratio ratio-16x9 d-flex align-items-center justify-content-center" style={{background:'linear-gradient(135deg, rgba(68,68,102,.5), rgba(29,29,54,.7))', color:'#cfd8ff', fontWeight:600}}>
                    {s.title?.slice(0,1) || 'E'}
                  </div>
                )}
                <div className="card-body">
                  <div className="fw-semibold">{s.title}</div>
                  <div className="text-muted small text-truncate-2">{s.description}</div>
                  <div className="mt-2">
                    <Button as="a" href={s.url} target="_blank" rel="noopener noreferrer" size="sm" variant="primary">Ver sitio</Button>
                  </div>
                </div>
              </div>
            </Col>
          ))}
          {examples.length===0 && <div className="text-muted">No hay ejemplos aún.</div>}
        </Row>
      )}
    </Container>
  );
}

function Services() {
  const { data, loading, error } = useFetchServices();
  const navigate = useNavigate();
  return (
    <Container className="py-4">
      <h2 className="mb-3">Servicios</h2>
      {loading && <Spinner animation="border" />} {error && <div className="text-danger">{String(error)}</div>}
      <Row xs={1} md={2} lg={3} className="g-3">
        {data.map((s) => (
          <Col key={s.id}>
            <ServiceCard service={s} onSelect={(svc) => navigate(`/services/${svc.slug || svc.id}`)} />
          </Col>
        ))}
      </Row>
    </Container>
  );
}

function ServiceDetail() {
  const { slug } = useParams();
  const [service, setService] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    // Try fetching by slug via services list, fallback to by id
    api.getServices().then(list => {
      const s = list.find(x => x.slug === slug || String(x.id) === slug);
      if (s) return setService(s);
      return api.getService(slug).then(setService);
    }).finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <Container className="py-4"><Spinner animation="border" /></Container>;
  if (!service) return <Container className="py-4">No encontrado</Container>;

  return (
    <Container className="py-4">
      <h2 className="mb-3">{service.title}</h2>
      {service?.options?.image_url && (
        <div className="mb-3 ratio ratio-16x9">
          <img src={service.options.image_url} alt={service.title} className="rounded object-fit-cover" />
        </div>
      )}
      <p className="text-muted">{service.description}</p>
      {Array.isArray(service?.options?.features) && service.options.features.length > 0 && (
        <div className="mb-4">
          <h6>Incluye</h6>
          <ul className="small">
            {service.options.features.map((f, i) => (<li key={i}>{String(f)}</li>))}
          </ul>
        </div>
      )}
  {window.ServiceConfigurator ? <window.ServiceConfigurator service={service} /> : null}
    </Container>
  );
}

function ServiceConfigurator({ service }) {
  const navigate = useNavigate();
  const [step, setStep] = React.useState(1);
  const [pkg, setPkg] = React.useState('basic');
  const [details, setDetails] = React.useState({ pages: 1, extras: [] });
  const [files, setFiles] = React.useState([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [toast, setToast] = React.useState(null);

  const allowed = ['image/png','image/jpeg','image/svg+xml','application/pdf','application/zip'];
  const maxSize = 15 * 1024 * 1024;

  function onFileChange(e) {
    const incoming = Array.from(e.target.files || []);
    const valid = incoming.filter(f => allowed.includes(f.type) && f.size <= maxSize);
    const rejected = incoming.filter(f => !allowed.includes(f.type) || f.size > maxSize);
    if (rejected.length) setToast({ title: 'Archivos rechazados', body: `${rejected.length} archivo(s) inválidos.` });
    setFiles(prev => [...prev, ...valid]);
  }

  async function onSubmit() {
    setSubmitting(true);
    try {
      const payload = { service_id: service.id, package: pkg, details };
      const res = await api.createOrder(payload, files);
      setToast({ title: 'Pedido enviado', body: 'Estado: pending. Te avisaremos por email/notificaciones.' });
      navigate('/cart', { state: { order: res } });
    } catch (e) {
      setToast({ title: 'Error', body: String(e.message || e) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="border rounded p-3">
      <div className="mb-3">Paso {step} de 4</div>
      {step === 1 && (
        <div>
          <h5>1) Selección de paquete</h5>
          <Form.Select value={pkg} onChange={(e)=>setPkg(e.target.value)}>
            <option value="basic">Básico</option>
            <option value="standard">Estándar</option>
            <option value="premium">Premium</option>
          </Form.Select>
        </div>
      )}
      {step === 2 && (
        <div>
          <h5>2) Detalles</h5>
          <Form.Group className="mb-2">
            <Form.Label>Nº páginas</Form.Label>
            <Form.Control type="number" min={1} value={details.pages} onChange={(e)=>setDetails({...details, pages: Number(e.target.value)})} />
          </Form.Group>
          <Form.Check type="checkbox" label="SEO básico" checked={details.extras.includes('seo')} onChange={(e)=>setDetails({...details, extras: e.target.checked ? [...details.extras,'seo'] : details.extras.filter(x=>x!=='seo')})} />
          <Form.Check type="checkbox" label="Soporte 1 mes" checked={details.extras.includes('support')} onChange={(e)=>setDetails({...details, extras: e.target.checked ? [...details.extras,'support'] : details.extras.filter(x=>x!=='support')})} />
        </div>
      )}
      {step === 3 && (
        <div>
          <h5>3) Adjuntar archivos</h5>
          <Form.Group>
            <Form.Control type="file" multiple onChange={onFileChange} accept=".png,.jpg,.jpeg,.svg,.pdf,.zip" />
          </Form.Group>
          <ul className="small mt-2">
            {files.map((f,i)=>(<li key={i}>{f.name} - {Math.round(f.size/1024)} KB</li>))}
          </ul>
        </div>
      )}
      {step === 4 && (
        <div>
          <h5>4) Resumen</h5>
          <div className="mb-2">Paquete: <Badge bg="secondary">{pkg}</Badge></div>
          <div className="mb-2">Páginas: {details.pages}</div>
          <div className="mb-2">Extras: {details.extras.join(', ') || 'Ninguno'}</div>
          <div className="mb-2">Adjuntos: {files.length} archivo(s)</div>
        </div>
      )}

      <div className="d-flex justify-content-between mt-3">
        <Button variant="outline-secondary" disabled={step===1} onClick={()=>setStep(s=>s-1)}>Atrás</Button>
        {step < 4 ? (
          <Button variant="primary" onClick={()=>setStep(s=>s+1)}>Siguiente</Button>
        ) : (
          <Button variant="success" disabled={submitting} onClick={onSubmit}>
            {submitting ? 'Enviando…' : 'Enviar pedido'}
          </Button>
        )}
      </div>

      <ToastContainer position="top-end" className="p-3">
        {toast && (
          <Toast onClose={()=>setToast(null)} show={true} delay={3000} autohide className="toast-animate">
            <Toast.Header closeButton={true}><strong className="me-auto">{toast.title}</strong></Toast.Header>
            <Toast.Body>{toast.body}</Toast.Body>
          </Toast>
        )}
      </ToastContainer>
    </div>
  );
}

function Cart() {
  const location = ReactRouterDOM.useLocation();
  const order = location.state?.order;
  return (
    <Container className="py-4">
      <h2>Carrito</h2>
      {!order ? (
        <div>No hay pedidos en el carrito.</div>
      ) : (
        <div className="border rounded p-3">
          <div>ID Pedido: {order.id}</div>
          <div>Estado: <span className={`badge badge-status-${order.status}`}>{order.status}</span></div>
          <div>Total: ${order.total}</div>
          <div className="mt-3 d-flex gap-2">
            <Button as={NavLink} to="/checkout" state={{ order }} variant="primary">Ir a pago</Button>
          </div>
        </div>
      )}
    </Container>
  );
}

function Checkout() {
  const location = ReactRouterDOM.useLocation();
  const order = location.state?.order;
  const [loading, setLoading] = React.useState(false);
  const params = new URLSearchParams(location.search || '');
  const orderIdFromQuery = params.get('orderId');
  const [loadedOrder, setLoadedOrder] = React.useState(order || null);
  React.useEffect(()=>{
    if (!order && orderIdFromQuery) {
      api.getOrder(Number(orderIdFromQuery)).then(setLoadedOrder).catch(()=>{});
    }
  }, [order, orderIdFromQuery]);
  if (!loadedOrder) return <Container className="py-4">Sin pedido para pagar.</Container>;

  async function startPayment(provider) {
    setLoading(true);
    try {
      const session = await api.createPaymentSession(loadedOrder.id, provider);
      const nextUrl = session.url || session.approval_url || session.cancel_url;
      if (nextUrl) {
        window.location.href = nextUrl;
      } else {
        alert('No se pudo iniciar el pago');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Container className="py-4">
      <h2>Pagar pedido #{loadedOrder.id}</h2>
      <div className="border rounded p-3">
        <div>Total: ${loadedOrder.total}</div>
        <div className="mt-3 d-flex gap-2">
          <Button disabled={loading} onClick={()=>startPayment('stripe')} variant="dark">Pagar con Tarjeta (Stripe)</Button>
          <Button disabled={loading} onClick={()=>startPayment('paypal')} variant="primary">Pagar con PayPal</Button>
        </div>
        <hr className="my-4" />
  <DemoPayForm order={loadedOrder} />
  <hr className="my-4" />
  <StripeElementsDemo order={loadedOrder} />
      </div>
    </Container>
  );
}

function DemoPayForm({ order }) {
  const { Form, Button, Alert } = ReactBootstrap;
  const [provider, setProvider] = React.useState('card');
  const [card, setCard] = React.useState({ number:'4242 4242 4242 4242', exp:'12/30', cvc:'123', name:'Test User' });
  const [email, setEmail] = React.useState('test@example.com');
  const [loading, setLoading] = React.useState(false);
  const [msg, setMsg] = React.useState(null);

  async function onSubmit(e){
    e.preventDefault();
    setLoading(true); setMsg(null);
    try {
      // This calls a demo endpoint to mark the order as paid
      const res = await api.demoCapture(order.id, provider, {card, email});
      if (res && res.ok) setMsg({ type:'success', text:'Pago simulado correctamente. Pedido marcado como pagado.' });
      window.dispatchEvent(new CustomEvent('notifications:updated'));
    } catch(err) {
      setMsg({ type:'danger', text: String(err.message || err) });
    } finally { setLoading(false); }
  }

  return (
    <div>
      <h5 className="mb-3">Modo DEMO (sin Stripe/PayPal):</h5>
      <Form onSubmit={onSubmit} className="demo-pay-form">
        <Form.Group className="mb-2">
          <Form.Label>Método</Form.Label>
          <Form.Select value={provider} onChange={e=>setProvider(e.target.value)}>
            <option value="card">Tarjeta (demo)</option>
            <option value="paypal">PayPal (demo)</option>
          </Form.Select>
        </Form.Group>
        {provider==='card' && (
          <div className="border rounded p-3 mb-3">
            <div className="row g-2">
              <div className="col-md-6">
                <Form.Label>Número</Form.Label>
                <Form.Control value={card.number} onChange={e=>setCard({...card, number:e.target.value})} />
              </div>
              <div className="col-md-3">
                <Form.Label>Exp</Form.Label>
                <Form.Control value={card.exp} onChange={e=>setCard({...card, exp:e.target.value})} />
              </div>
              <div className="col-md-3">
                <Form.Label>CVC</Form.Label>
                <Form.Control value={card.cvc} onChange={e=>setCard({...card, cvc:e.target.value})} />
              </div>
            </div>
            <div className="row g-2 mt-2">
              <div className="col-md-6">
                <Form.Label>Nombre en la tarjeta</Form.Label>
                <Form.Control value={card.name} onChange={e=>setCard({...card, name:e.target.value})} />
              </div>
              <div className="col-md-6">
                <Form.Label>Email</Form.Label>
                <Form.Control value={email} onChange={e=>setEmail(e.target.value)} />
              </div>
            </div>
          </div>
        )}
        {provider==='paypal' && (
          <PayPalButtonsDemo order={order} setMsg={setMsg} />
        )}
        {msg && (<div className={`alert alert-${msg.type}`}>{msg.text}</div>)}
        <Button type="submit" disabled={loading} variant="success">Confirmar pago (DEMO)</Button>
      </Form>
    </div>
  );
}

function PayPalButtonsDemo({ order, setMsg }) {
  React.useEffect(() => {
    if (!window.paypal) return;
    const id = `paypal-btn-${order.id}`;
    const container = document.getElementById(id);
    if (!container) return;
    container.innerHTML = '';
    try {
      window.paypal.Buttons({
        style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'paypal' },
        createOrder: async function(data, actions) {
          try {
            const s = await api.paypalCreate(order.id);
            if (s && s.id) return s.id;
          } catch (e) {
            // fallback to client-side sandbox order for demo
            return actions.order.create({ purchase_units: [{ amount: { value: String(order.total) } }] });
          }
        },
        onApprove: async function(data, actions) {
          try {
            if (data.orderID) {
              const res = await api.paypalCapture(order.id, data.orderID);
              if (res && res.ok) {
                setMsg && setMsg({ type:'success', text:'Pago PayPal confirmado.' });
                window.dispatchEvent(new CustomEvent('notifications:updated'));
                return;
              }
            }
            // fallback to client-side capture (sandbox)
            const details = await actions.order.capture();
            const r = await api.demoCapture(order.id, 'paypal');
            if (r && r.ok) setMsg && setMsg({ type:'success', text:'Pago PayPal (sandbox) capturado y pedido marcado como pagado.' });
            window.dispatchEvent(new CustomEvent('notifications:updated'));
          } catch (e) {
            setMsg && setMsg({ type:'danger', text: String(e.message || e) });
          }
        },
        onError: function(err){ setMsg && setMsg({ type:'danger', text: 'PayPal error: ' + String(err) }); }
      }).render(`#${id}`);
    } catch (e) { setMsg && setMsg({ type:'danger', text: String(e.message || e) }); }
  }, [order.id, order.total]);

  return (
    <div className="border rounded p-3 mb-3">
      <div id={`paypal-btn-${order.id}`}></div>
      <div className="text-muted small mt-2">Sandbox: usa credenciales de comprador de PayPal sandbox.</div>
    </div>
  );
}

function StripeElementsDemo({ order }) {
  const [ready, setReady] = React.useState(false);
  const [clientSecret, setClientSecret] = React.useState('');
  const [pk, setPk] = React.useState('');
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [isReal, setIsReal] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      try {
        const cfg = await api.request('/api/payments/config');
        if (!window.Stripe || !cfg.publishableKey) {
          setError('Stripe no configurado (falta publishableKey o Stripe.js). Puedes ocultar este bloque si no usarás Stripe.');
          return;
        }
        setPk(cfg.publishableKey);
        const intent = await api.createStripeIntent(order.id);
        setClientSecret(intent.clientSecret);
        setIsReal(!intent.demo);
        setReady(true);
      } catch (e) { setError(String(e.message || e)); }
    })();
  }, [order.id]);

  React.useEffect(() => {
    if (!ready || !clientSecret || !pk) return;
    const cfgEl = document.getElementById('stripe-demo');
    if (!cfgEl) return;
    try {
      // Mount a very simple card element
      const stripe = window.Stripe(pk);
      const elements = stripe.elements({ clientSecret });
      const card = elements.create('card');
      card.mount('#stripe-card-element');
      const btn = document.getElementById('stripe-pay-btn');
      btn.onclick = async () => {
        setMessage(isReal ? 'Confirmando pago…' : 'Simulando confirmación…');
        try {
          if (isReal) {
            const { error: err, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
              payment_method: { card }
            });
            if (err) { setError(err.message || 'Error de pago'); return; }
            if (paymentIntent && paymentIntent.status === 'succeeded') {
              // Notify backend to mark as paid
              try { await api.stripeConfirm(order.id, paymentIntent.id); } catch(e) {}
              setMessage('Pago confirmado.');
              window.dispatchEvent(new CustomEvent('notifications:updated'));
            } else {
              setError('Estado inesperado: ' + (paymentIntent?.status || 'desconocido'));
            }
          } else {
            const res = await api.demoCapture(order.id, 'stripe-demo');
            if (res && res.ok) setMessage('Pago confirmado (demo).');
            window.dispatchEvent(new CustomEvent('notifications:updated'));
          }
        } catch (e) { setError(String(e.message || e)); }
      };
    } catch (e) { setError(String(e.message || e)); }
  }, [ready, clientSecret, pk, order.id]);

  return (
    <div id="stripe-demo">
  <h5 className="mb-3">Stripe Elements {isReal ? '' : '(DEMO)'} </h5>
      {error && <div className="alert alert-danger">{error}</div>}
      <div id="stripe-card-element" className="border rounded p-3 mb-3"></div>
      <Button id="stripe-pay-btn" variant="secondary">Pagar con tarjeta (Elements DEMO)</Button>
      {message && <div className="mt-2 text-success">{message}</div>}
    </div>
  );
}

function Account() {
  const token = api.token();
  const { Button } = ReactBootstrap;
  const nav = ReactRouterDOM.useNavigate();
  const location = ReactRouterDOM.useLocation();
  const [orders, setOrders] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  React.useEffect(()=>{
    if (!token) return;
    setLoading(true);
    api.listOrders().then(setOrders).catch(()=>{}).finally(()=>setLoading(false));
  }, [token]);
  // Handle deep-link actions from notification
  React.useEffect(()=>{
    if (!token) return;
    const params = new URLSearchParams(location.search||'');
    const approveId = params.get('approveOrderId');
    const changesId = params.get('changesOrderId');
    if (approveId) {
      api.request(`/api/orders/${approveId}/review/approve`, { method: 'POST' })
        .then(()=> setOrders(os=>os.map(o=>o.id===Number(approveId)?{...o, review_status:'approved'}:o)))
        .finally(()=> nav('/account', { replace: true }));
    } else if (changesId) {
      const notes = prompt('Describe los cambios que necesitas:');
      if (notes) {
        api.request(`/api/orders/${changesId}/review/request-changes`, { method: 'POST', body: { notes } })
          .then(()=> setOrders(os=>os.map(o=>o.id===Number(changesId)?{...o, review_status:'changes_requested', review_notes: notes}:o)))
          .finally(()=> nav('/account', { replace: true }));
      } else {
        nav('/account', { replace: true });
      }
    }
  }, [location.search, token]);
  return (
    <Container className="py-4">
      <h2>Mi cuenta</h2>
      {!token ? (
        <div>
          <div className="text-muted mb-3">No has iniciado sesión.</div>
          <div className="d-flex gap-2">
            <Button as={ReactRouterDOM.NavLink} to="/login" variant="primary">Iniciar sesión</Button>
            <Button as={ReactRouterDOM.NavLink} to="/register" variant="outline-secondary">Crear cuenta</Button>
          </div>
        </div>
      ) : (
        <div className="border rounded p-3">
          <div className="mb-2">Sesión activa</div>
          <div className="small text-muted mb-3">Token almacenado en localStorage</div>
          <Button variant="outline-danger" onClick={()=>{ api.clearToken(); nav('/'); }}>Cerrar sesión</Button>
          <hr />
          <h5>Mis pedidos</h5>
          {loading && <div>Cargando…</div>}
          {!loading && orders.length === 0 && <div className="text-muted">Aún no tienes pedidos.</div>}
          {!loading && orders.length > 0 && (
            <div className="table-responsive">
              <table className="table table-dark table-striped align-middle">
                <thead>
                  <tr>
                    <th>ID</th><th>Estado</th><th>Revisión</th><th>Total</th><th>Fecha</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map(o => (
                    <tr key={o.id}>
                      <td>#{o.id}</td>
                      <td><span className={`badge badge-status-${o.status}`}>{o.status}</span></td>
                      <td>
                        {(o.review_status||'none')}{o.preview_url ? (<>
                          {' · '}<a href={o.preview_url} target="_blank" rel="noreferrer">Ver preview</a>
                        </>) : null}
                      </td>
                      <td>${Number(o.total).toFixed(2)}</td>
                      <td>{new Date(o.created_at).toLocaleString()}</td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <Button as={ReactRouterDOM.NavLink} to={`/checkout?orderId=${o.id}`} variant="primary">Pagar</Button>
                          <Button as={ReactRouterDOM.NavLink} to={`/cart`} state={{ order: o }} variant="outline-secondary">Ver</Button>
          {o.preview_url && o.status!=='completed' && o.status==='paid' && (
                            <>
                              <Button variant="success" onClick={async()=>{
                                await api.request(`/api/orders/${o.id}/review/approve`, { method:'POST' });
            setOrders(list=>list.map(x=>x.id===o.id?{...x, review_status:'approved', status:'completed'}:x));
                              }}>Aprobar</Button>
                              <Button variant="warning" onClick={async()=>{
                                const notes = prompt('Describe los cambios que necesitas:'); if (!notes) return;
                                await api.request(`/api/orders/${o.id}/review/request-changes`, { method:'POST', body:{ notes } });
                                setOrders(list=>list.map(x=>x.id===o.id?{...x, review_status:'changes_requested', review_notes: notes}:x));
                              }}>Solicitar cambios</Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Container>
  );
}

function Admin() {
  return (
    <Container className="py-4">
      <h2>Admin</h2>
      <div>Panel de pedidos y notificaciones próximamente.</div>
    </Container>
  );
}

function Protected({ children }) {
  const navigate = ReactRouterDOM.useNavigate();
  const location = ReactRouterDOM.useLocation();
  const authed = !!api.token();
  React.useEffect(()=>{
    if (!authed) {
      const from = encodeURIComponent((location.pathname || '/') + (location.search || ''));
      navigate(`/login?from=${from}`, { replace: true });
    }
  }, [authed, location.pathname, location.search, navigate]);
  if (!authed) return React.createElement('div', { className: 'container py-4' }, 'Redirigiendo al login…');
  return children;
}

function ProtectedAdmin({ children }) {
  const navigate = ReactRouterDOM.useNavigate();
  const location = ReactRouterDOM.useLocation();
  const token = api.token();
  const authed = !!token;
  function decodePayload(t){
    try { const parts = t.split('.'); if (parts.length<2) return null; return JSON.parse(atob(parts[1])); } catch { return null; }
  }
  React.useEffect(()=>{
    if (!authed) {
      const from = encodeURIComponent((location.pathname || '/') + (location.search || ''));
      navigate(`/login?from=${from}`, { replace: true });
      return;
    }
    const p = decodePayload(token);
    if (!p || p.role !== 'admin') {
      navigate('/account', { replace: true });
    }
  }, [authed, token, location.pathname, location.search, navigate]);
  if (!authed) return React.createElement('div', { className: 'container py-4' }, 'Redirigiendo al login…');
  const payload = decodePayload(token);
  if (!payload || payload.role !== 'admin') return React.createElement('div', { className: 'container py-4' }, 'No autorizado');
  return children;
}

function App() {
  const [notifications, setNotifications] = React.useState([]);
  React.useEffect(()=>{
    function load(){ api.getNotifications().then(setNotifications).catch(()=>{}); }
    load();
    const onUpd = ()=>load();
    window.addEventListener('notifications:updated', onUpd);
    return ()=> window.removeEventListener('notifications:updated', onUpd);
  },[]);

  // Small wrapper to animate page transitions
  function Page({ children }) {
    const Motion = (motion && motion.div) || 'div';
    const props = Motion === 'div' ? {} : {
      initial:{ opacity: 0, y: 8 },
      animate:{ opacity: 1, y: 0 },
      exit:{ opacity: 0, y: -8 },
      transition:{ duration: 0.25, ease: 'easeOut' },
    };
    return React.createElement(Motion, { className: 'route-page', ...props }, children);
  }

  function RoutesWithAnimation() {
    const location = ReactRouterDOM.useLocation();
    const AP = AnimatePresence || (({ children }) => children);
    return (
      <div className="page-content">
        <AP mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Page><Landing/></Page>} />
            <Route path="/services" element={<Page><Services/></Page>} />
            <Route path="/services/:slug" element={<Page><ServiceDetail/></Page>} />
            <Route path="/examples" element={<Page><window.Examples/></Page>} />
            <Route path="/cart" element={<Page><Protected><Cart/></Protected></Page>} />
            <Route path="/checkout" element={<Page><Protected><Checkout/></Protected></Page>} />
            <Route path="/login" element={<Page><window.Login/></Page>} />
            <Route path="/register" element={<Page><window.Register/></Page>} />
            <Route path="/notifications" element={<Page><Protected><window.Notifications/></Protected></Page>} />
            <Route path="/account" element={<Page><Protected><Account/></Protected></Page>} />
            <Route path="/admin" element={<Page><ProtectedAdmin><window.AdminDashboard/></ProtectedAdmin></Page>} />
          </Routes>
        </AP>
      </div>
    );
  }
  return (
    <HashRouter>
      <Header notifications={notifications}/>
      <RoutesWithAnimation/>
      <Footer/>
    </HashRouter>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
