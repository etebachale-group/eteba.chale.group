window.Register = function Register() {
  const { Container, Row, Col, Form, Button, Alert, Spinner } = ReactBootstrap;
  const { NavLink, useNavigate, useLocation } = ReactRouterDOM;
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      const res = await api.register({ name, email, password });
      if (res && res.token) {
        api.setToken(res.token);
        const params = new URLSearchParams(location.search || '');
        const from = params.get('from');
        navigate(from ? decodeURIComponent(from) : '/account', { replace: true });
      } else {
        setError('No se recibió token.');
      }
    } catch (err) {
      setError((err && err.message) || 'Error al registrar');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Container className="py-5" style={{maxWidth: 560}}>
      <h2 className="mb-3">Crear cuenta</h2>
      {error && <Alert variant="danger">{error}</Alert>}
      <Form onSubmit={onSubmit} className="border rounded p-3">
        <Form.Group className="mb-3" controlId="regName">
          <Form.Label>Nombre</Form.Label>
          <Form.Control value={name} onChange={(e)=>setName(e.target.value)} placeholder="Tu nombre" required />
        </Form.Group>
        <Form.Group className="mb-3" controlId="regEmail">
          <Form.Label>Email</Form.Label>
          <Form.Control type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="tu@correo.com" required />
        </Form.Group>
        <Form.Group className="mb-3" controlId="regPassword">
          <Form.Label>Contraseña</Form.Label>
          <Form.Control type="password" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="••••••" required minLength={6} />
        </Form.Group>
        <div className="d-flex justify-content-between align-items-center">
          <Button type="submit" variant="success" disabled={loading}>
            {loading ? (<><Spinner size="sm" className="me-2" /> Creando…</>) : 'Crear cuenta'}
          </Button>
          <div className="text-muted">
            ¿Ya tienes cuenta? <NavLink to="/login">Entrar</NavLink>
          </div>
        </div>
      </Form>
    </Container>
  );
};
