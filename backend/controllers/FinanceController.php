<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';

class FinanceController {
  private array $cfg; private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->cfg=$config; $this->db = new DB($config['db']); $this->auth=new Auth($config['jwt']['secret']); }

  private function requireAdmin() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); exit; }
    if (($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); exit; }
    return $payload;
  }

  private function ensureWithdrawals(): void {
    $sql = "CREATE TABLE IF NOT EXISTS withdrawals (\n"
         . "  id INT AUTO_INCREMENT PRIMARY KEY,\n"
         . "  amount DECIMAL(10,2) NOT NULL,\n"
         . "  currency VARCHAR(10) NOT NULL DEFAULT 'USD',\n"
         . "  status ENUM('requested','approved','paid','rejected') NOT NULL DEFAULT 'requested',\n"
         . "  requested_by INT NULL,\n"
         . "  note TEXT NULL,\n"
         . "  created_at DATETIME NOT NULL,\n"
         . "  processed_at DATETIME NULL\n"
         . ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;";
    $this->db->pdo->exec($sql);
  }

  // GET /api/admin/finance/summary
  public function summary() {
    $this->requireAdmin();
    $this->ensureWithdrawals();
    $pdo = $this->db->pdo;
    // totals from payments (succeeded)
    $total = (float)($pdo->query("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status='succeeded'")->fetchColumn() ?: 0);
    // withdrawals
    $withdrawn = (float)($pdo->query("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status IN ('approved','paid')")->fetchColumn() ?: 0);
    $pending = (float)($pdo->query("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='requested'")->fetchColumn() ?: 0);
    $available = max(0, $total - $withdrawn - $pending);
    // recent
    $recent = $pdo->query("SELECT id, amount, currency, status, note, created_at, processed_at FROM withdrawals ORDER BY id DESC LIMIT 50")->fetchAll(PDO::FETCH_ASSOC);
    // build last 12 months series from payments
    $rows = $pdo->query("SELECT DATE_FORMAT(created_at,'%Y-%m') ym, COALESCE(SUM(amount),0) amt FROM payments WHERE status='succeeded' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 11 MONTH) GROUP BY ym ORDER BY ym")->fetchAll(PDO::FETCH_ASSOC);
    $map = [];
    foreach ($rows as $r) { $map[$r['ym']] = (float)$r['amt']; }
    $series = [];
    $start = new DateTime(date('Y-m-01', strtotime('-11 months')));
    for ($i=0; $i<12; $i++) {
      $m = clone $start; $m->modify("+{$i} month"); $key = $m->format('Y-m');
      $series[] = ['month' => $key, 'total' => isset($map[$key]) ? (float)$map[$key] : 0.0];
    }
    echo json_encode([
      'total' => $total,
      'withdrawn' => $withdrawn,
      'pending' => $pending,
      'available' => $available,
      'currency' => ($this->cfg['stripe']['currency'] ?? 'USD'),
      'withdrawals' => $recent,
      'series' => $series,
    ]);
  }

  // POST /api/admin/finance/withdraw { amount, note }
  public function createWithdraw() {
    $user = $this->requireAdmin();
  $this->ensureWithdrawals();
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $amount = (float)($data['amount'] ?? 0);
    $note = trim((string)($data['note'] ?? ''));
    if ($amount <= 0) { http_response_code(422); echo json_encode(['error'=>'Monto inválido']); return; }
    // Ensure available balance
    $pdo = $this->db->pdo;
    $total = (float)($pdo->query("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status='succeeded'")->fetchColumn() ?: 0);
    $withdrawn = (float)($pdo->query("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status IN ('approved','paid')")->fetchColumn() ?: 0);
    $pending = (float)($pdo->query("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='requested'")->fetchColumn() ?: 0);
    $available = max(0, $total - $withdrawn - $pending);
    if ($amount > $available) { http_response_code(422); echo json_encode(['error'=>'Monto excede el saldo disponible', 'available'=>$available]); return; }
    $stmt = $pdo->prepare('INSERT INTO withdrawals(amount, currency, status, requested_by, note, created_at) VALUES (?,?,?,?,?,NOW())');
    $stmt->execute([$amount, ($this->cfg['stripe']['currency'] ?? 'USD'), 'requested', (int)$user['uid'], $note]);
    echo json_encode(['ok'=>true, 'id'=>$pdo->lastInsertId()]);
  }

  // POST /api/admin/finance/withdrawals/{id}/status { status }
  public function updateWithdrawStatus(int $id) {
    $this->requireAdmin();
  $this->ensureWithdrawals();
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $status = strtolower(trim((string)($data['status'] ?? '')));
    if (!in_array($status, ['approved','paid','rejected'], true)) { http_response_code(422); echo json_encode(['error'=>'Estado inválido']); return; }
    $stmt = $this->db->pdo->prepare('UPDATE withdrawals SET status=?, processed_at=NOW() WHERE id=?');
    $stmt->execute([$status, $id]);
    echo json_encode(['ok'=>true]);
  }
}
