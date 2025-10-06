<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/notify.php';

class OrdersController {
  private array $cfg; private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->cfg=$config; $this->db = new DB($config['db']); $this->auth = new Auth($config['jwt']['secret']); }

  private function ensureReviewColumns(): void {
    try {
      $dbName = $this->db->pdo->query('SELECT DATABASE()')->fetchColumn();
      $need = [];
      $cols = ['preview_url','review_status','review_notes'];
      foreach ($cols as $c) {
        $stmt = $this->db->pdo->prepare("SELECT COUNT(1) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'orders' AND COLUMN_NAME = ?");
        $stmt->execute([$dbName, $c]);
        if ((int)$stmt->fetchColumn() === 0) $need[] = $c;
      }
      if ($need) {
        $sql = [];
        if (in_array('preview_url',$need,true)) $sql[] = 'ADD COLUMN preview_url VARCHAR(255) NULL AFTER created_at';
        if (in_array('review_status',$need,true)) $sql[] = "ADD COLUMN review_status ENUM('none','awaiting_review','changes_requested','approved') NOT NULL DEFAULT 'none'";
        if (in_array('review_notes',$need,true)) $sql[] = 'ADD COLUMN review_notes TEXT NULL';
        $this->db->pdo->exec('ALTER TABLE orders ' . implode(', ', $sql));
      }
    } catch (\Throwable $e) {
      // Best-effort; ignore in runtime
    }
  }

  private function ensureCompletedStatus(): void {
    try {
      $dbName = $this->db->pdo->query('SELECT DATABASE()')->fetchColumn();
      // Ensure completed_at column
      $stmt = $this->db->pdo->prepare("SELECT COUNT(1) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='orders' AND COLUMN_NAME='completed_at'");
      $stmt->execute([$dbName]);
      if ((int)$stmt->fetchColumn() === 0) {
        $this->db->pdo->exec("ALTER TABLE orders ADD COLUMN completed_at DATETIME NULL AFTER created_at");
      }
      // Ensure 'completed' exists in ENUM
      $row = $this->db->pdo->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch();
      $type = $row['Type'] ?? '';
      if (strpos($type, "'completed'") === false) {
        // Expand enum to include completed
        $this->db->pdo->exec("ALTER TABLE orders MODIFY COLUMN status ENUM('pending','accepted','rejected','paid','cancelled','completed') NOT NULL DEFAULT 'pending'");
      }
    } catch (\Throwable $e) { /* ignore */ }
  }

  private function requireUser() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); exit; }
    return $payload;
  }

  public function create() {
    $user = $this->requireUser();
    // multipart with field 'payload' + attachments[]
    $payload = json_decode($_POST['payload'] ?? 'null', true);
    if (!$payload) { http_response_code(422); echo json_encode(['error'=>'Payload inválido']); return; }
    $serviceId = (int)($payload['service_id'] ?? 0);
    $package = $payload['package'] ?? 'basic';
    $details = $payload['details'] ?? [];

    // naive pricing
    $svc = $this->db->pdo->prepare('SELECT base_price FROM services WHERE id = ?');
    $svc->execute([$serviceId]);
    $row = $svc->fetch();
    if (!$row) { http_response_code(404); echo json_encode(['error'=>'Service not found']); return; }
    $base = (float)$row['base_price'];
    $total = $base + (float)(($details['pages'] ?? 1) - 1) * 10.0;

    $this->db->pdo->beginTransaction();
    $stmt = $this->db->pdo->prepare('INSERT INTO orders (user_id,total,status,created_at) VALUES (?,?,"pending",NOW())');
    $stmt->execute([(int)$user['uid'], $total]);
    $orderId = (int)$this->db->pdo->lastInsertId();

    $stmt = $this->db->pdo->prepare('INSERT INTO order_items (order_id, service_id, qty, price, options) VALUES (?,?,?,?,?)');
    $stmt->execute([$orderId, $serviceId, 1, $total, json_encode(['package'=>$package,'details'=>$details])]);

    // handle attachments
    $uploadsPath = $this->cfg['storage']['uploads_path'];
    if (!is_dir($uploadsPath)) @mkdir($uploadsPath, 0777, true);

    $allowedExt = ['png','jpg','jpeg','svg','pdf','zip'];
    $maxSize = 15 * 1024 * 1024;
    foreach (($_FILES['attachments'] ?? [])['name'] ?? [] as $idx => $name) {
      $tmp = $_FILES['attachments']['tmp_name'][$idx];
      $size = (int)$_FILES['attachments']['size'][$idx];
      $type = $_FILES['attachments']['type'][$idx] ?? 'application/octet-stream';
      $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
      if (!in_array($ext, $allowedExt) || $size > $maxSize) continue;
      $destName = $orderId . '_' . uniqid() . '_' . preg_replace('/[^a-zA-Z0-9_.-]/','_', $name);
      $dest = $uploadsPath . '/' . $destName;
      if (move_uploaded_file($tmp, $dest)) {
        $url = $this->cfg['storage']['base_url'] . '/' . $destName;
        $stmtA = $this->db->pdo->prepare('INSERT INTO attachments (order_id, filename, url, mimetype, size, created_at) VALUES (?,?,?,?,?,NOW())');
        $stmtA->execute([$orderId, $name, $url, $type, $size]);
      }
    }

  $this->db->pdo->commit();
  notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Nuevo pedido', "Pedido #$orderId creado y pendiente.");
    echo json_encode(['id'=>$orderId, 'total'=>$total, 'status'=>'pending']);
  }

  public function list() {
    $user = $this->requireUser();
    if (($user['role'] ?? '') === 'admin') {
      $sql = 'SELECT o.*, (SELECT COUNT(1) FROM order_items oi WHERE oi.order_id=o.id) AS items_count
              FROM orders o ORDER BY o.id DESC LIMIT 200';
      $stmt = $this->db->pdo->query($sql);
      echo json_encode($stmt->fetchAll());
      return;
    }
    $stmt = $this->db->pdo->prepare('SELECT o.*, (SELECT COUNT(1) FROM order_items oi WHERE oi.order_id=o.id) AS items_count
              FROM orders o WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 200');
    $stmt->execute([(int)$user['uid']]);
    echo json_encode($stmt->fetchAll());
  }

  public function get(int $id) {
    $user = $this->requireUser();
    $stmt = $this->db->pdo->prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, (int)$user['uid']]);
    $o = $stmt->fetch(); if (!$o) { http_response_code(404); echo json_encode(['error'=>'Not found']); return; }
    $items = $this->db->pdo->prepare('SELECT * FROM order_items WHERE order_id = ?'); $items->execute([$id]); $o['items'] = $items->fetchAll();
    $files = $this->db->pdo->prepare('SELECT * FROM attachments WHERE order_id = ?'); $files->execute([$id]); $o['attachments'] = $files->fetchAll();
    echo json_encode($o);
  }

  public function accept(int $id) {
    $user = $this->requireUser(); if (($user['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
  $stmt = $this->db->pdo->prepare('UPDATE orders SET status="accepted" WHERE id = ?'); $stmt->execute([$id]);
  // notify client
  $u = $this->db->pdo->prepare('SELECT user_id FROM orders WHERE id = ?'); $u->execute([$id]); $uid = (int)($u->fetch()['user_id'] ?? 0);
  if ($uid) {
    // Provide actionable link to checkout
    $payload = json_encode([
      'message' => "Tu pedido #$id fue aceptado.",
      'action' => [
        'label' => 'Pagar ahora',
        'href' => '/#/checkout?orderId=' . $id,
      ]
    ], JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);
    notify_user($this->db, $uid, 'Pedido aceptado', $payload, 'order');
  }
    echo json_encode(['ok'=>true]);
  }
  public function reject(int $id) {
    $user = $this->requireUser(); if (($user['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    $data = json_decode(file_get_contents('php://input'), true); $reason = $data['reason'] ?? '';
  $stmt = $this->db->pdo->prepare('UPDATE orders SET status="rejected" WHERE id = ?'); $stmt->execute([$id]);
  $u = $this->db->pdo->prepare('SELECT user_id FROM orders WHERE id = ?'); $u->execute([$id]); $uid = (int)($u->fetch()['user_id'] ?? 0);
  if ($uid) notify_user($this->db, $uid, 'Pedido rechazado', "Tu pedido #$id fue rechazado. Motivo: $reason", 'order');
    echo json_encode(['ok'=>true, 'reason'=>$reason]);
  }

  // Admin sets a preview URL for client review and notifies client
  public function sendPreview(int $id) {
  $this->ensureReviewColumns();
    $user = $this->requireUser(); if (($user['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $preview = trim((string)($data['preview_url'] ?? ''));
    if (!$preview || !preg_match('#^https?://#i', $preview)) { http_response_code(422); echo json_encode(['error'=>'preview_url inválida']); return; }
    $stmt = $this->db->pdo->prepare('UPDATE orders SET preview_url=?, review_status="awaiting_review" WHERE id=?');
    $stmt->execute([$preview, $id]);
    // notify client with action links to approve or request changes
    $u = $this->db->pdo->prepare('SELECT user_id FROM orders WHERE id = ?'); $u->execute([$id]); $uid = (int)($u->fetch()['user_id'] ?? 0);
    if ($uid) {
      $payload = json_encode([
        'message' => "Tu propuesta del pedido #$id está lista para revisar.",
        'preview' => $preview,
        'actions' => [
          ['label' => 'Ver preview', 'href' => $preview],
          ['label' => 'Aprobar', 'href' => '/#/account?approveOrderId='.$id],
          ['label' => 'Solicitar cambios', 'href' => '/#/account?changesOrderId='.$id]
        ]
      ], JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);
      notify_user($this->db, $uid, 'Propuesta lista para revisión', $payload, 'order');
    }
    echo json_encode(['ok'=>true, 'preview_url'=>$preview]);
  }

  // Client approves the preview; mark approved and optionally move order to completed (paid stays as-is)
  public function approveReview(int $id) {
  $this->ensureReviewColumns();
    $user = $this->requireUser();
    // Ensure order belongs to user and load status
    $chk = $this->db->pdo->prepare('SELECT user_id, status FROM orders WHERE id=?'); $chk->execute([$id]); $own = $chk->fetch();
    if (!$own || (int)$own['user_id'] !== (int)$user['uid']) { http_response_code(404); echo json_encode(['error'=>'Not found']); return; }
    if (($own['status'] ?? '') === 'paid') {
      $this->ensureCompletedStatus();
      // Mark as completed when approved and already paid
      $this->db->pdo->prepare('UPDATE orders SET review_status="approved", status="completed", completed_at=NOW() WHERE id=?')->execute([$id]);
    } else {
      $this->db->pdo->prepare('UPDATE orders SET review_status="approved" WHERE id=?')->execute([$id]);
    }
    // notify admins and (optionally) user confirmation
    notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Propuesta aprobada', "El cliente aprobó la propuesta del pedido #$id. Pedido marcado como completado si estaba pagado.");
    echo json_encode(['ok'=>true]);
  }

  // Client requests changes with notes
  public function requestChanges(int $id) {
  $this->ensureReviewColumns();
    $user = $this->requireUser();
    $chk = $this->db->pdo->prepare('SELECT user_id FROM orders WHERE id=?'); $chk->execute([$id]); $own = $chk->fetch();
    if (!$own || (int)$own['user_id'] !== (int)$user['uid']) { http_response_code(404); echo json_encode(['error'=>'Not found']); return; }
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $notes = trim((string)($data['notes'] ?? ''));
    if ($notes === '') { http_response_code(422); echo json_encode(['error'=>'notes requerido']); return; }
    $this->db->pdo->prepare('UPDATE orders SET review_status="changes_requested", review_notes=? WHERE id=?')->execute([$notes, $id]);
    // notify admins
    notify_admins($this->db, $this->cfg['smtp'] ?? [], 'Cambios solicitados', "Cliente solicitó cambios en el pedido #$id.");
    echo json_encode(['ok'=>true]);
  }
}
