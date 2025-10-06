<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/notify.php';

class PaymentsController {
  private array $cfg; private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->cfg=$config; $this->db = new DB($config['db']); $this->auth=new Auth($config['jwt']['secret']); }

  private function requireUser() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); exit; }
    return $payload;
  }

  public function createSession() {
    $user = $this->requireUser();
    $data = json_decode(file_get_contents('php://input'), true);
    $orderId = (int)($data['orderId'] ?? 0); $provider = strtolower($data['provider'] ?? 'stripe');
    $stmt = $this->db->pdo->prepare('SELECT total FROM orders WHERE id = ? AND user_id = ?');
    $stmt->execute([$orderId, (int)$user['uid']]);
    $order = $stmt->fetch(); if (!$order) { http_response_code(404); echo json_encode(['error'=>'Order not found']); return; }

    if ($provider === 'stripe') {
      $secret = $this->cfg['stripe']['secret_key'] ?? '';
      $currency = strtolower($this->cfg['stripe']['currency'] ?? 'USD');
      $success = ($this->cfg['stripe']['success_url'] ?? '') . '?orderId=' . $orderId;
      $cancel = ($this->cfg['stripe']['cancel_url'] ?? '') . '?orderId=' . $orderId;
      if ($secret) {
        // Create a real Checkout Session via Stripe API using cURL (no SDK required)
        $amount = (int)round(((float)$order['total']) * 100);
        $payload = [
          'mode' => 'payment',
          'payment_method_types[]' => 'card',
          'success_url' => $success,
          'cancel_url' => $cancel,
          'line_items[0][quantity]' => 1,
          'line_items[0][price_data][currency]' => $currency,
          'line_items[0][price_data][unit_amount]' => $amount,
          'line_items[0][price_data][product_data][name]' => 'Pedido #' . $orderId,
          'metadata[orderId]' => (string)$orderId,
        ];
        $ch = curl_init('https://api.stripe.com/v1/checkout/sessions');
        curl_setopt_array($ch, [
          CURLOPT_RETURNTRANSFER => true,
          CURLOPT_POST => true,
          CURLOPT_POSTFIELDS => http_build_query($payload),
          CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $secret,
            'Content-Type: application/x-www-form-urlencoded'
          ],
        ]);
        $resp = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($resp === false || $code >= 400) {
          http_response_code(500); echo json_encode(['error'=>'Stripe API error', 'detail'=>$err ?: $resp]); return;
        }
        $data = json_decode($resp, true);
        echo json_encode(['url' => $data['url'] ?? $success]);
        return;
      } else {
        // Fallback: simulate
        echo json_encode(['url'=> $success, 'cancel_url' => $cancel]);
        return;
      }
    }
    if ($provider === 'paypal') {
      $return = ($this->cfg['paypal']['return_url'] ?? '') . '?orderId=' . $orderId;
      $cancel = ($this->cfg['paypal']['cancel_url'] ?? '') . '?orderId=' . $orderId;
      echo json_encode(['approval_url' => $return, 'cancel_url' => $cancel]);
      return;
    }
    http_response_code(400); echo json_encode(['error'=>'Unsupported provider']);
  }

  // Stripe publishable key for front-end SDKs
  public function config() {
    $pk = $this->cfg['stripe']['publishable_key'] ?? '';
    echo json_encode(['publishableKey' => $pk, 'currency' => ($this->cfg['stripe']['currency'] ?? 'USD')]);
  }

  // Placeholder: return a fake clientSecret for a PaymentIntent (replace with Stripe SDK)
  public function createIntent() {
    $user = $this->requireUser();
    $data = json_decode(file_get_contents('php://input'), true);
    $orderId = (int)($data['orderId'] ?? 0);
    $stmt = $this->db->pdo->prepare('SELECT total FROM orders WHERE id = ? AND user_id = ?');
    $stmt->execute([$orderId, (int)$user['uid']]);
    $order = $stmt->fetch(); if (!$order) { http_response_code(404); echo json_encode(['error'=>'Order not found']); return; }
    $secret = $this->cfg['stripe']['secret_key'] ?? '';
    $currency = strtolower($this->cfg['stripe']['currency'] ?? 'USD');
    if (!$secret) {
      // Fallback to demo client secret
      $fake = 'pi_demo_client_secret_' . bin2hex(random_bytes(8));
      echo json_encode(['clientSecret' => $fake, 'demo' => true]);
      return;
    }
    $amount = (int)round(((float)$order['total']) * 100);
    $payload = [
      'amount' => $amount,
      'currency' => $currency,
      'automatic_payment_methods[enabled]' => 'true',
      'metadata[orderId]' => (string)$orderId,
    ];
    $ch = curl_init('https://api.stripe.com/v1/payment_intents');
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => http_build_query($payload),
      CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . $secret,
        'Content-Type: application/x-www-form-urlencoded'
      ],
    ]);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($resp === false || $code >= 400) {
      http_response_code(500); echo json_encode(['error'=>'Stripe API error', 'detail'=>$err ?: $resp]); return;
    }
    $pi = json_decode($resp, true);
    echo json_encode(['clientSecret' => $pi['client_secret'] ?? null]);
  }

  // Example webhook validating a Stripe-like signature header
  public function webhook() {
    $sigHeader = $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '';
    $payload = file_get_contents('php://input');
    $secret = $this->cfg['stripe']['webhook_secret'] ?? '';
    if (!$secret) { http_response_code(400); echo json_encode(['error'=>'Webhook secret not configured']); return; }

    // Very simplified verification placeholder (replace with Stripe SDK)
    $expected = hash_hmac('sha256', $payload, $secret);
    if (!hash_equals($expected, $sigHeader)) { http_response_code(400); echo json_encode(['error'=>'Invalid signature']); return; }

    $event = json_decode($payload, true);
    if (($event['type'] ?? '') === 'checkout.session.completed') {
      $orderId = (int)($event['data']['object']['metadata']['orderId'] ?? 0);
      if ($orderId) {
        $stmt = $this->db->pdo->prepare('UPDATE orders SET status="paid" WHERE id = ?'); $stmt->execute([$orderId]);
        $u = $this->db->pdo->prepare('SELECT user_id FROM orders WHERE id = ?'); $u->execute([$orderId]); $uid = (int)($u->fetch()['user_id'] ?? 0);
        if ($uid) notify_user($this->db, $uid, 'Pago recibido', "Pago confirmado para el pedido #$orderId.", 'payment');
        notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Pedido pagado', "El pedido #$orderId fue pagado.");
      }
    }
    echo json_encode(['received'=>true]);
  }

  // DEMO endpoint: simulate capturing a payment without external providers
  public function demoCapture() {
    $user = $this->requireUser();
    $data = json_decode(file_get_contents('php://input'), true);
    $orderId = (int)($data['orderId'] ?? 0);
    $provider = preg_replace('/[^a-z]/','', strtolower($data['provider'] ?? 'card'));
    if ($orderId <= 0) { http_response_code(400); echo json_encode(['error'=>'Invalid orderId']); return; }

    // Validate ownership and that order is accepted or pending
    $stmt = $this->db->pdo->prepare('SELECT id, user_id, total, status FROM orders WHERE id = ?');
    $stmt->execute([$orderId]);
    $order = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$order || (int)$order['user_id'] !== (int)$user['uid']) {
      http_response_code(404); echo json_encode(['error'=>'Order not found']); return;
    }
    if (in_array($order['status'], ['paid','cancelled'], true)) {
      echo json_encode(['ok'=>true, 'status'=>$order['status']]); return;
    }

    // Insert payment row
    $p = $this->db->pdo->prepare('INSERT INTO payments(order_id, provider, amount, currency, status, created_at) VALUES (?,?,?,?,?,NOW())');
    $p->execute([$orderId, $provider, $order['total'], 'USD', 'succeeded']);

    // Update order status
    $u = $this->db->pdo->prepare('UPDATE orders SET status = "paid" WHERE id = ?');
    $u->execute([$orderId]);

    // Notify
    notify_user($this->db, (int)$user['uid'], 'Pago recibido', "Pago confirmado para el pedido #$orderId.", 'payment');
    notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Pedido pagado (demo)', "El pedido #$orderId fue marcado como pagado (demo).");

    echo json_encode(['ok'=>true, 'status'=>'paid']);
  }

  // PayPal: create an order via server (returns order id)
  public function paypalCreateOrder() {
    $user = $this->requireUser();
    $data = json_decode(file_get_contents('php://input'), true);
    $orderId = (int)($data['orderId'] ?? 0);
    $stmt = $this->db->pdo->prepare('SELECT total FROM orders WHERE id = ? AND user_id = ?');
    $stmt->execute([$orderId, (int)$user['uid']]);
    $order = $stmt->fetch(); if (!$order) { http_response_code(404); echo json_encode(['error'=>'Order not found']); return; }
    $clientId = $this->cfg['paypal']['client_id'] ?? '';
    $secret = $this->cfg['paypal']['secret'] ?? '';
    $base = rtrim($this->cfg['paypal']['base_url'] ?? 'https://api-m.sandbox.paypal.com', '/');
    if (!$clientId || !$secret) { http_response_code(400); echo json_encode(['error'=>'PayPal not configured']); return; }
    // Get OAuth token
    $ch = curl_init($base . '/v1/oauth2/token');
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => 'grant_type=client_credentials',
      CURLOPT_USERPWD => $clientId . ':' . $secret,
      CURLOPT_HTTPHEADER => ['Accept: application/json', 'Accept-Language: en_US', 'Content-Type: application/x-www-form-urlencoded'],
    ]);
    $resp = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($resp === false || $code >= 400) { http_response_code(500); echo json_encode(['error'=>'PayPal auth error', 'detail'=>$err ?: $resp]); return; }
    $tok = json_decode($resp, true)['access_token'] ?? '';
    if (!$tok) { http_response_code(500); echo json_encode(['error'=>'Missing PayPal token']); return; }
    // Create order
    $payload = json_encode([
      'intent' => 'CAPTURE',
      'purchase_units' => [[ 'amount' => [ 'currency_code' => ($this->cfg['stripe']['currency'] ?? 'USD'), 'value' => (string)((float)$order['total']) ] ]],
      'application_context' => [ 'brand_name' => 'Eteba Chale Group', 'user_action' => 'PAY_NOW' ],
    ]);
    $ch = curl_init($base . '/v2/checkout/orders');
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => $payload,
      CURLOPT_HTTPHEADER => [ 'Authorization: Bearer ' . $tok, 'Content-Type: application/json' ],
    ]);
    $resp = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($resp === false || $code >= 400) { http_response_code(500); echo json_encode(['error'=>'PayPal create error', 'detail'=>$err ?: $resp]); return; }
    $data = json_decode($resp, true);
    echo json_encode(['id' => $data['id'] ?? null]);
  }

  // PayPal: capture order id, then mark our local order as paid
  public function paypalCaptureOrder() {
    $user = $this->requireUser();
    $data = json_decode(file_get_contents('php://input'), true);
    $ppOrderId = (string)($data['paypalOrderId'] ?? '');
    $orderId = (int)($data['orderId'] ?? 0);
    if (!$ppOrderId || !$orderId) { http_response_code(400); echo json_encode(['error'=>'Missing parameters']); return; }
    $stmt = $this->db->pdo->prepare('SELECT id, user_id, total FROM orders WHERE id = ?');
    $stmt->execute([$orderId]); $order = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$order || (int)$order['user_id'] !== (int)$user['uid']) { http_response_code(404); echo json_encode(['error'=>'Order not found']); return; }
    $clientId = $this->cfg['paypal']['client_id'] ?? '';
    $secret = $this->cfg['paypal']['secret'] ?? '';
    $base = rtrim($this->cfg['paypal']['base_url'] ?? 'https://api-m.sandbox.paypal.com', '/');
    if (!$clientId || !$secret) { http_response_code(400); echo json_encode(['error'=>'PayPal not configured']); return; }
    // OAuth token
    $ch = curl_init($base . '/v1/oauth2/token');
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_POST => true,
      CURLOPT_POSTFIELDS => 'grant_type=client_credentials',
      CURLOPT_USERPWD => $clientId . ':' . $secret,
      CURLOPT_HTTPHEADER => ['Accept: application/json', 'Accept-Language: en_US', 'Content-Type: application/x-www-form-urlencoded'],
    ]);
    $resp = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($resp === false || $code >= 400) { http_response_code(500); echo json_encode(['error'=>'PayPal auth error', 'detail'=>$err ?: $resp]); return; }
    $tok = json_decode($resp, true)['access_token'] ?? '';
    if (!$tok) { http_response_code(500); echo json_encode(['error'=>'Missing PayPal token']); return; }
    // Capture
    $ch = curl_init($base . '/v2/checkout/orders/' . urlencode($ppOrderId) . '/capture');
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_POST => true,
      CURLOPT_HTTPHEADER => [ 'Authorization: Bearer ' . $tok, 'Content-Type: application/json' ],
    ]);
    $resp = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($resp === false || $code >= 400) { http_response_code(500); echo json_encode(['error'=>'PayPal capture error', 'detail'=>$err ?: $resp]); return; }
    $data = json_decode($resp, true);
    $status = $data['status'] ?? '';
    if (strtoupper($status) === 'COMPLETED') {
      // record payment and mark order paid
      $p = $this->db->pdo->prepare('INSERT INTO payments(order_id, provider, amount, currency, status, created_at) VALUES (?,?,?,?,?,NOW())');
      $p->execute([$orderId, 'paypal', $order['total'], ($this->cfg['stripe']['currency'] ?? 'USD'), 'succeeded']);
      $u = $this->db->pdo->prepare('UPDATE orders SET status = "paid" WHERE id = ?'); $u->execute([$orderId]);
      notify_user($this->db, (int)$user['uid'], 'Pago recibido', "Pago confirmado para el pedido #$orderId.", 'payment');
      notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Pedido pagado (PayPal)', "El pedido #$orderId fue pagado (PayPal).");
      echo json_encode(['ok'=>true, 'status'=>'paid']);
      return;
    }
    http_response_code(400); echo json_encode(['error'=>'Unexpected PayPal status', 'detail'=>$data]);
  }

  // Stripe: confirm a PaymentIntent by fetching from Stripe API and mark order paid
  public function stripeConfirmIntent() {
    $user = $this->requireUser();
    $data = json_decode(file_get_contents('php://input'), true);
    $piId = (string)($data['paymentIntentId'] ?? '');
    $orderId = (int)($data['orderId'] ?? 0);
    if (!$piId || !$orderId) { http_response_code(400); echo json_encode(['error'=>'Missing parameters']); return; }
    $secret = $this->cfg['stripe']['secret_key'] ?? '';
    if (!$secret) { http_response_code(400); echo json_encode(['error'=>'Stripe not configured']); return; }
    // Retrieve PaymentIntent
    $ch = curl_init('https://api.stripe.com/v1/payment_intents/' . urlencode($piId));
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_HTTPHEADER => [ 'Authorization: Bearer ' . $secret ],
    ]);
    $resp = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
    if ($resp === false || $code >= 400) { http_response_code(500); echo json_encode(['error'=>'Stripe API error', 'detail'=>$err ?: $resp]); return; }
    $pi = json_decode($resp, true);
    $status = $pi['status'] ?? '';
    $metaOrderId = (int)($pi['metadata']['orderId'] ?? 0);
    if (strtolower($status) !== 'succeeded' || $metaOrderId !== $orderId) { http_response_code(400); echo json_encode(['error'=>'Invalid status or orderId mismatch', 'status'=>$status, 'metaOrderId'=>$metaOrderId]); return; }
    // Validate ownership
    $stmt = $this->db->pdo->prepare('SELECT id, user_id FROM orders WHERE id = ?');
    $stmt->execute([$orderId]); $order = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$order || (int)$order['user_id'] !== (int)$user['uid']) { http_response_code(404); echo json_encode(['error'=>'Order not found']); return; }
    // Record payment and mark paid
    $amount = (float)(($pi['amount_received'] ?? $pi['amount'] ?? 0) / 100);
    $currency = strtoupper($pi['currency'] ?? ($this->cfg['stripe']['currency'] ?? 'USD'));
    $p = $this->db->pdo->prepare('INSERT INTO payments(order_id, provider, amount, currency, status, created_at) VALUES (?,?,?,?,?,NOW())');
    $p->execute([$orderId, 'stripe', $amount, $currency, 'succeeded']);
    $u = $this->db->pdo->prepare('UPDATE orders SET status = "paid" WHERE id = ?'); $u->execute([$orderId]);
    notify_user($this->db, (int)$user['uid'], 'Pago recibido', "Pago confirmado para el pedido #$orderId.", 'payment');
    notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Pedido pagado (Stripe)', "El pedido #$orderId fue pagado (Stripe).");
    echo json_encode(['ok'=>true, 'status'=>'paid']);
  }
}
