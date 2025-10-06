window.Cart = function Cart() {
  const { Container, Button, Spinner, Badge, Table, Alert } = ReactBootstrap;
  const { NavLink, useLocation, useNavigate } = ReactRouterDOM;
  const location = useLocation();
  const navigate = useNavigate();
  const stateOrder = location.state?.order;
  const [order, setOrder] = React.useState(stateOrder || null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    if (stateOrder?.id) {
      api.setCartOrderId(stateOrder.id);
      setOrder(stateOrder);
      return;
    }
    const saved = api.getCartOrderId();
    if (!saved) return;
    setLoading(true);
    api.getOrder(saved)
      .then((o) => setOrder(o))
      .catch((e) => setError(e.message || String(e)))
      .finally(() => setLoading(false));
  }, [stateOrder?.id]);

  function clearCart() {
    api.clearCart();
    setOrder(null);
  }

  const goCheckout = () => {
    if (!order) return;
    navigate('/checkout', { state: { order } });
  };

  return (
    <Container className="py-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h2 className="m-0">Carrito</h2>
        <div>
          {order && <Button variant="outline-danger" size="sm" onClick={clearCart}>Vaciar</Button>}
        </div>
      </div>

      {loading && <div className="d-flex align-items-center gap-2"><Spinner size="sm" /><span>Cargando…</span></div>}
      {error && <Alert variant="danger">{error}</Alert>}

      {!order && !loading ? (
        <div>No hay pedidos en el carrito.</div>
      ) : order ? (
        <div className="card p-3">
          <div className="d-flex justify-content-between align-items-center">
            <div>
              <div className="small text-muted">Pedido</div>
              <div className="fw-bold">#{order.id}</div>
            </div>
            <div>
              <Badge bg={order.status==='pending'?'warning':order.status==='accepted'?'success':order.status==='paid'?'info':'secondary'}>
                {order.status}
              </Badge>
            </div>
          </div>

          {Array.isArray(order.items) && order.items.length > 0 && (
            <div className="mt-3">
              <Table size="sm" hover responsive>
                <thead>
                  <tr>
                    <th>Servicio</th>
                    <th>Paquete</th>
                    <th>Precio</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((it, i) => {
                    let pkg = '';
                    try { const opt = JSON.parse(it.options||'{}'); pkg = opt.package || ''; } catch {}
                    return (
                      <tr key={i}>
                        <td>#{it.service_id}</td>
                        <td>{pkg}</td>
                        <td>${Number(it.price).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}

          <div className="d-flex justify-content-end mt-2">
            <div className="fs-5">Total: <strong>${Number(order.total).toFixed(2)}</strong></div>
          </div>
          <div className="mt-3 d-flex gap-2 justify-content-end">
            <Button variant="primary" onClick={goCheckout}>Ir a pago</Button>
          </div>
        </div>
      ) : null}
    </Container>
  );
};
