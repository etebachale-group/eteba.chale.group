const { Card, Button, Badge } = ReactBootstrap;
const { motion } = window.framerMotion || {};

function ServiceCard({ service, onSelect }) {
  const Motion = motion?.div || 'div';
  const img = service?.options?.image_url;
  const features = Array.isArray(service?.options?.features) ? service.options.features.slice(0, 3) : [];
  return (
    <Motion className="card-hover" whileHover={{ scale: 1.01 }}>
      <Card className="h-100">
        {img && (
          <div className="ratio ratio-16x9 bg-dark-subtle">
            <img src={img} alt={service.title} className="card-img-top object-fit-cover" style={{ maxHeight: 160 }} />
          </div>
        )}
        <Card.Body>
          <Card.Title>{service.title}</Card.Title>
          <Card.Text className="text-muted">{service.description}</Card.Text>
          {features.length > 0 && (
            <div className="mb-2 d-flex flex-wrap gap-1">
              {features.map((f, i) => (
                <Badge bg="secondary" key={i}>{String(f)}</Badge>
              ))}
            </div>
          )}
          <div className="d-flex justify-content-between align-items-center">
            <strong>${service.base_price?.toFixed?.(2) ?? service.base_price}</strong>
            <Button variant="primary" onClick={() => onSelect?.(service)}>Configurar</Button>
          </div>
        </Card.Body>
      </Card>
    </Motion>
  );
}

window.ServiceCard = ServiceCard;
