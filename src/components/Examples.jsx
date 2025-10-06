const { Container, Row, Col, Card, Button, Badge } = ReactBootstrap;

function Examples() {
  const [samples, setSamples] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    (async () => {
      try {
        const base = await api.getExamples();
        // Fetch previews in parallel (best-effort)
        const withPrev = await Promise.all(base.map(async (s) => {
          try {
            const p = await api.request(`/api/examples/preview?url=${encodeURIComponent(s.url)}`);
            const prox = (u) => u ? `${window.API_BASE}/api/examples/proxy-image?url=${encodeURIComponent(u)}` : '';
            return { ...s, _preview: { ...p, image: prox(p.image), favicon: prox(p.favicon) } };
          } catch { return s; }
        }));
        setSamples(withPrev);
      } catch (e) { setError(String(e.message||e)); }
      finally { setLoading(false); }
    })();
  }, []);

  return (
    <Container className="py-4">
      <div className="d-flex justify-content-between align-items-end mb-3">
        <div>
          <h2 className="mb-1">Ejemplos de sitios</h2>
          <div className="text-muted">Algunos trabajos y demos. Solicita más ejemplos según tu industria.</div>
        </div>
      </div>
  {loading && <div>Cargando…</div>}
  {error && <div className="text-danger">{error}</div>}
  <Row xs={1} md={2} lg={3} className="g-3">
        {samples.map((s, idx) => (
          <Col key={idx}>
            <Card className="h-100">
              { (s.image || s._preview?.image) ? (
                <div className="ratio ratio-16x9 bg-dark-subtle">
                  <img src={s.image || s._preview?.image} alt={s.title} className="card-img-top object-fit-cover" />
                </div>
              ) : (
                <div className="ratio ratio-16x9 d-flex align-items-center justify-content-center" style={{
                  background: 'linear-gradient(135deg, rgba(68,68,102,.5), rgba(29,29,54,.7))',
                  color: '#cfd8ff', fontWeight: 600
                }}>
                  {s.title.slice(0, 1)}
                </div>
              )}
              <Card.Body>
                <Card.Title>{s.title}</Card.Title>
                <Card.Text className="text-muted">{s.description}</Card.Text>
                {s._preview?.favicon && (
                  <img src={s._preview.favicon} alt="icon" width="16" height="16" className="me-1" />
                )}
                {Array.isArray(s.tags) && s.tags.length > 0 && (
                  <div className="mb-2 d-flex gap-1 flex-wrap">
                    {s.tags.map((t, i) => (<Badge bg="secondary" key={i}>{String(t)}</Badge>))}
                  </div>
                )}
                <div className="d-flex gap-2">
                  <Button as="a" href={s.url} target="_blank" rel="noopener noreferrer" variant="primary">Ver sitio</Button>
                </div>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>
    </Container>
  );
}

window.Examples = Examples;
