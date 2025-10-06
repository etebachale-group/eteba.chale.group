<?php
// $config is provided by public/index.php
require_once __DIR__ . '/../controllers/AuthController.php';
require_once __DIR__ . '/../controllers/ServicesController.php';
require_once __DIR__ . '/../controllers/UsersController.php';
require_once __DIR__ . '/../controllers/OrdersController.php';
require_once __DIR__ . '/../controllers/PaymentsController.php';
require_once __DIR__ . '/../controllers/FinanceController.php';
require_once __DIR__ . '/../controllers/NotificationsController.php';
require_once __DIR__ . '/../controllers/ExamplesController.php';
require_once __DIR__ . '/../controllers/CurrencyController.php';
require_once __DIR__ . '/../controllers/CarouselController.php';
require_once __DIR__ . '/../lib/auth.php';

// Minimal router
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

function json($data, $code = 200) {
  http_response_code($code);
  echo json_encode($data);
  exit;
}

// Normalize path to start after /backend/public even if hosted under a subfolder
$path = preg_replace('#^.*/backend/public#', '', $path);

try {
  if ($path === '/api/auth/register' && $method === 'POST') {
    (new AuthController($config))->register();
  } elseif ($path === '/api/auth/login' && $method === 'POST') {
    (new AuthController($config))->login();
  } elseif ($path === '/api/services' && $method === 'GET') {
    (new ServicesController($config))->list();
  } elseif (preg_match('#^/api/services/(\d+)$#', $path, $m) && $method === 'GET') {
    (new ServicesController($config))->get((int)$m[1]);
  } elseif ($path === '/api/admin/services' && in_array($method, ['POST','PUT'])) {
    (new ServicesController($config))->upsert();
  } elseif (preg_match('#^/api/admin/services/(\d+)$#', $path, $m) && $method === 'DELETE') {
    (new ServicesController($config))->delete((int)$m[1]);
  } elseif ($path === '/api/orders' && $method === 'GET') {
    (new OrdersController($config))->list();
  } elseif ($path === '/api/orders' && $method === 'POST') {
    (new OrdersController($config))->create();
  } elseif (preg_match('#^/api/orders/(\d+)$#', $path, $m) && $method === 'GET') {
    (new OrdersController($config))->get((int)$m[1]);
  } elseif (preg_match('#^/api/orders/(\d+)/accept$#', $path, $m) && $method === 'POST') {
    (new OrdersController($config))->accept((int)$m[1]);
  } elseif (preg_match('#^/api/orders/(\d+)/reject$#', $path, $m) && $method === 'POST') {
    (new OrdersController($config))->reject((int)$m[1]);
  } elseif (preg_match('#^/api/admin/orders/(\d+)/preview$#', $path, $m) && $method === 'POST') {
    (new OrdersController($config))->sendPreview((int)$m[1]);
  } elseif (preg_match('#^/api/orders/(\d+)/review/approve$#', $path, $m) && $method === 'POST') {
    (new OrdersController($config))->approveReview((int)$m[1]);
  } elseif (preg_match('#^/api/orders/(\d+)/review/request-changes$#', $path, $m) && $method === 'POST') {
    (new OrdersController($config))->requestChanges((int)$m[1]);
  } elseif ($path === '/api/payments/create-session' && $method === 'POST') {
    (new PaymentsController($config))->createSession();
  } elseif ($path === '/api/payments/config' && $method === 'GET') {
    (new PaymentsController($config))->config();
  } elseif ($path === '/api/payments/create-intent' && $method === 'POST') {
    (new PaymentsController($config))->createIntent();
  } elseif ($path === '/api/payments/webhook' && $method === 'POST') {
    (new PaymentsController($config))->webhook();
  } elseif ($path === '/api/payments/demo-capture' && $method === 'POST') {
    (new PaymentsController($config))->demoCapture();
  } elseif ($path === '/api/payments/paypal/create' && $method === 'POST') {
    (new PaymentsController($config))->paypalCreateOrder();
  } elseif ($path === '/api/payments/paypal/capture' && $method === 'POST') {
    (new PaymentsController($config))->paypalCaptureOrder();
  } elseif ($path === '/api/payments/stripe/confirm' && $method === 'POST') {
    (new PaymentsController($config))->stripeConfirmIntent();
  } elseif ($path === '/api/admin/finance/summary' && $method === 'GET') {
    (new FinanceController($config))->summary();
  } elseif ($path === '/api/admin/finance/withdraw' && $method === 'POST') {
    (new FinanceController($config))->createWithdraw();
  } elseif (preg_match('#^/api/admin/finance/withdrawals/(\d+)/status$#', $path, $m) && $method === 'POST') {
    (new FinanceController($config))->updateWithdrawStatus((int)$m[1]);
  } elseif ($path === '/api/notifications' && $method === 'GET') {
    (new NotificationsController($config))->list();
  } elseif (preg_match('#^/api/notifications/(\d+)/read$#', $path, $m) && $method === 'POST') {
    (new NotificationsController($config))->read((int)$m[1]);
  } elseif ($path === '/api/notifications/read-all' && $method === 'POST') {
    (new NotificationsController($config))->readAll();
  } elseif ($path === '/api/notifications/delete-all' && $method === 'POST') {
    (new NotificationsController($config))->deleteAll();
  } elseif ($path === '/api/auth/me' && $method === 'GET') {
    $auth = new Auth($config['jwt']['secret']);
    $payload = $auth->verify(Auth::bearer());
    if (!$payload) json(['error'=>'Unauthorized'], 401);
    json(['user'=>$payload]);
  } elseif ($path === '/api/admin/users' && $method === 'GET') {
    (new UsersController($config))->list();
  } elseif (preg_match('#^/api/admin/users/(\d+)/promote$#', $path, $m) && $method === 'POST') {
    (new UsersController($config))->promote((int)$m[1]);
  } elseif ($path === '/api/examples' && $method === 'GET') {
    (new ExamplesController($config))->list();
  } elseif ($path === '/api/admin/examples' && $method === 'POST') {
    (new ExamplesController($config))->saveAll();
  } elseif ($path === '/api/admin/examples/upload' && $method === 'POST') {
    (new ExamplesController($config))->uploadImage();
  } elseif ($path === '/api/examples/preview' && $method === 'GET') {
    (new ExamplesController($config))->preview();
  } elseif ($path === '/api/examples/proxy-image' && $method === 'GET') {
    (new ExamplesController($config))->proxyImage();
  } elseif ($path === '/api/admin/examples/clear-cache' && $method === 'POST') {
    (new ExamplesController($config))->clearCache();
  } elseif ($path === '/api/admin/currency/settings' && $method === 'GET') {
    (new CurrencyController($config))->settings();
  } elseif ($path === '/api/admin/currency/settings' && $method === 'POST') {
    (new CurrencyController($config))->saveSettings();
  } elseif ($path === '/api/admin/currency/overrides' && $method === 'GET') {
    (new CurrencyController($config))->getOverrides();
  } elseif ($path === '/api/admin/currency/overrides' && $method === 'POST') {
    (new CurrencyController($config))->saveOverrides();
  } elseif ($path === '/api/currency/rates' && $method === 'GET') {
    (new CurrencyController($config))->rates();
  } elseif ($path === '/api/carousel' && $method === 'GET') {
    (new CarouselController($config))->list();
  } elseif ($path === '/api/carousel/track-click' && in_array($method, ['GET','POST'])) {
    (new CarouselController($config))->trackClick();
  } elseif ($path === '/api/admin/carousel' && $method === 'POST') {
    (new CarouselController($config))->saveAll();
  } elseif ($path === '/api/admin/carousel/upload' && $method === 'POST') {
    (new CarouselController($config))->uploadImage();
  } elseif ($path === '/api/admin/carousel/click-stats' && $method === 'GET') {
    (new CarouselController($config))->clickStats();
  } else {
    json(['error' => 'Not Found', 'path' => $path], 404);
  }
} catch (Throwable $e) {
  json(['error' => $e->getMessage()], 500);
}
