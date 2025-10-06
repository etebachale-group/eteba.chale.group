window.Login = function Login() {
  const { Container, Row, Col, Form, Button, Alert, Spinner } = ReactBootstrap;
  const { NavLink, useNavigate, useLocation } = ReactRouterDOM;
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null); setLoading(true);
    try {
      const res = await api.login({ email, password });
      if (res && res.token) {
        api.setToken(res.token);
        const params = new URLSearchParams(location.search || '');
        const from = params.get('from');
        const redirectTo = from ? decodeURIComponent(from) : (location.state && location.state.from) || '/account';
        navigate(redirectTo, { replace: true });
      } else {
        setError('No se recibió token.');
      }
    } catch (err) {
      setError((err && err.message) || 'Error de autenticación');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Container className="py-5" style={{maxWidth: 560}}>
      <h2 className="mb-3">Iniciar sesión</h2>
      {error && <Alert variant="danger">{error}</Alert>}
      <Form onSubmit={onSubmit} className="border rounded p-3">
        <Form.Group className="mb-3" controlId="loginEmail">
          <Form.Label>Email</Form.Label>
          <Form.Control type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="tu@correo.com" required />
        </Form.Group>
        <Form.Group className="mb-3" controlId="loginPassword">
          <Form.Label>Contraseña</Form.Label>
          <Form.Control type="password" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="••••••" required minLength={6} />
        </Form.Group>
        <div className="d-flex justify-content-between align-items-center">
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? (<><Spinner size="sm" className="me-2" /> Entrando…</>) : 'Entrar'}
          </Button>
          <div className="text-muted">
            ¿No tienes cuenta? <NavLink to="/register">Regístrate</NavLink>
          </div>
        </div>
      </Form>
    </Container>
  );
};
