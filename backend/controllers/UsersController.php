<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';

class UsersController {
  private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->db = new DB($config['db']); $this->auth = new Auth($config['jwt']['secret']); }
  private function requireAdmin() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? 'client') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); exit; }
    return $payload;
  }
  public function list() {
    $this->requireAdmin();
    $rows = $this->db->pdo->query('SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC')->fetchAll();
    echo json_encode($rows);
  }
  public function promote(int $id) {
    $this->requireAdmin();
    $stmt = $this->db->pdo->prepare('UPDATE users SET role="admin" WHERE id=?');
    $stmt->execute([$id]);
    echo json_encode(['ok'=>true]);
  }
}
