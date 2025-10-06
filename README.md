# Eteba Chale Group – MVP

Stack: PHP 8 + MySQL (XAMPP), React (UMD) + Bootstrap 5.

Quick start:

1. Create MySQL database `eteba` and run migrations in `backend/migrations/*.sql`.
2. Configure credentials in `backend/config.php` or via environment variables.
3. Visit `http://localhost/eteba.chale.group/` in your browser.

API base: `/backend/public` (see `src/utils/api.js`).

Notes:
- Payments controller returns mock URLs; replace with Stripe/PayPal SDK to go live.
- JWT is minimal; rotate `JWT_SECRET` in production.
