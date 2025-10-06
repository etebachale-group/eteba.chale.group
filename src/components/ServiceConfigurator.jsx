// Standalone component (mirror of inline version in app.jsx) for modularity.
window.ServiceConfigurator = function ServiceConfigurator({ service }) {
  const { Button, Form, Toast, ToastContainer, Badge } = ReactBootstrap;
  const navigate = ReactRouterDOM.useNavigate();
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
  api.setCartOrderId(res.id);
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
        <ReactBootstrap.Button variant="outline-secondary" disabled={step===1} onClick={()=>setStep(s=>s-1)}>Atrás</ReactBootstrap.Button>
        {step < 4 ? (
          <ReactBootstrap.Button variant="primary" onClick={()=>setStep(s=>s+1)}>Siguiente</ReactBootstrap.Button>
        ) : (
          <ReactBootstrap.Button variant="success" disabled={submitting} onClick={onSubmit}>
            {submitting ? 'Enviando…' : 'Enviar pedido'}
          </ReactBootstrap.Button>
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
};
