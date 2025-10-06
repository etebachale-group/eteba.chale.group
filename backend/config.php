<?php
// Basic configuration (override with env vars in production)
// Make this file self-contained (no dependency on BASE_PATH)
$baseDir = dirname(__DIR__);
$baseUrlPrefix = rtrim(getenv('BASE_URL_PREFIX') ?: '/eteba.chale.group', '/');

return [
  'base_url_prefix' => $baseUrlPrefix,
  'db' => [
    'host' => getenv('DB_HOST') ?: '127.0.0.1',
    'port' => getenv('DB_PORT') ?: '3306',
    'name' => getenv('DB_NAME') ?: 'eteba',
    'user' => getenv('DB_USER') ?: 'root',
    'pass' => getenv('DB_PASS') ?: '',
    'charset' => 'utf8mb4',
  ],
  'jwt' => [
    'secret' => getenv('JWT_SECRET') ?: 'change_this_secret',
    'ttl' => 3600 * 24 * 7,
  ],
  'storage' => [
  'uploads_path' => $baseDir . '/storage/uploads',
  'base_url' => $baseUrlPrefix . '/storage/uploads',
  ],
  'stripe' => [
    'secret_key' => getenv('STRIPE_SECRET') ?: '',
  'publishable_key' => getenv('STRIPE_PUBLISHABLE_KEY') ?: '',
    'webhook_secret' => getenv('STRIPE_WEBHOOK_SECRET') ?: '',
  'currency' => getenv('STRIPE_CURRENCY') ?: 'USD',
  'success_url' => getenv('STRIPE_SUCCESS_URL') ?: 'http://localhost' . $baseUrlPrefix . '/index.html#/checkout/success',
  'cancel_url' => getenv('STRIPE_CANCEL_URL') ?: 'http://localhost' . $baseUrlPrefix . '/index.html#/checkout/cancel',
  ],
  'paypal' => [
    'client_id' => getenv('PAYPAL_CLIENT_ID') ?: '',
    'secret' => getenv('PAYPAL_SECRET') ?: '',
    'base_url' => getenv('PAYPAL_BASE_URL') ?: 'https://api-m.sandbox.paypal.com',
  'return_url' => getenv('PAYPAL_RETURN_URL') ?: 'http://localhost' . $baseUrlPrefix . '/index.html#/checkout/success',
  'cancel_url' => getenv('PAYPAL_CANCEL_URL') ?: 'http://localhost' . $baseUrlPrefix . '/index.html#/checkout/cancel',
  ],
  'smtp' => [
    'host' => getenv('SMTP_HOST') ?: '',
    'user' => getenv('SMTP_USER') ?: '',
    'pass' => getenv('SMTP_PASS') ?: '',
    'port' => getenv('SMTP_PORT') ?: '587',
    'from' => getenv('SMTP_FROM') ?: 'no-reply@eteba.test',
  ],
];
