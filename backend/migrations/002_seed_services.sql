-- Idempotent seed: insert only if slug does not exist
INSERT INTO services (slug, title, description, base_price, options)
SELECT 'portfolios','Portafolios','Sitios web de portafolio profesionales.', 150.00, JSON_OBJECT('packages', JSON_ARRAY('basic','standard','premium'))
WHERE NOT EXISTS (SELECT 1 FROM services WHERE slug='portfolios');

INSERT INTO services (slug, title, description, base_price, options)
SELECT 'ecommerce','E-commerce','Tiendas online con pasarela de pago.', 400.00, JSON_OBJECT('packages', JSON_ARRAY('basic','standard','premium'))
WHERE NOT EXISTS (SELECT 1 FROM services WHERE slug='ecommerce');

INSERT INTO services (slug, title, description, base_price, options)
SELECT 'elearning','E-learning','Plataformas de aprendizaje.', 600.00, JSON_OBJECT('packages', JSON_ARRAY('basic','standard','premium'))
WHERE NOT EXISTS (SELECT 1 FROM services WHERE slug='elearning');

INSERT INTO services (slug, title, description, base_price, options)
SELECT 'remote-systems','Sistemas remotos','Sistemas a medida y remotos.', 800.00, JSON_OBJECT('packages', JSON_ARRAY('basic','standard','premium'))
WHERE NOT EXISTS (SELECT 1 FROM services WHERE slug='remote-systems');
