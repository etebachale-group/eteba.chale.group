<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';

class NotificationsController {
  private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->db = new DB($config['db']); $this->auth = new Auth($config['jwt']['secret']); }
  public function list() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { echo json_encode([]); return; }
    $stmt = $this->db->pdo->prepare('SELECT id, type, title, body, read_at FROM notifications WHERE user_id = ? ORDER BY id DESC');
    $stmt->execute([(int)$payload['uid']]);
    echo json_encode($stmt->fetchAll());
  }

  public function read(int $id) {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); return; }
    $stmt = $this->db->pdo->prepare('UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, (int)$payload['uid']]);
    echo json_encode(['ok'=>true]);
  }

  public function readAll() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); return; }
    $stmt = $this->db->pdo->prepare('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL');
    $stmt->execute([(int)$payload['uid']]);
    echo json_encode(['ok'=>true]);
  }

  public function deleteAll() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); return; }
    $stmt = $this->db->pdo->prepare('DELETE FROM notifications WHERE user_id = ?');
    $stmt->execute([(int)$payload['uid']]);
    echo json_encode(['ok'=>true]);
  }
}
