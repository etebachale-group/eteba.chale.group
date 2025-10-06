window.Checkout = function Checkout() {
  const { Container, Button } = ReactBootstrap;
  const { useLocation } = ReactRouterDOM;
  const location = useLocation();
  const orderFromState = location.state?.order;
  const [loading, setLoading] = React.useState(false);
  const params = new URLSearchParams(location.search || '');
  const orderIdFromQuery = params.get('orderId');
  const [loadedOrder, setLoadedOrder] = React.useState(orderFromState || null);

  React.useEffect(() => {
    if (!orderFromState && orderIdFromQuery) {
      api.getOrder(Number(orderIdFromQuery)).then(setLoadedOrder).catch(()=>{});
    }
  }, [orderFromState, orderIdFromQuery]);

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
          <Button disabled={loading} onClick={()=>startPayment('stripe')} variant="dark">Pagar con Stripe</Button>
          <Button disabled={loading} onClick={()=>startPayment('paypal')} variant="primary">Pagar con PayPal</Button>
        </div>
      </div>
    </Container>
  );
};
