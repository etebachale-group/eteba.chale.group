<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';

class ServicesController {
  private DB $db; private ?Auth $auth = null; private array $cfg = [];
  public function __construct(array $config) { $this->db = new DB($config['db']); $this->cfg=$config; $this->auth = new Auth($config['jwt']['secret']); }
  private function requireAdmin() {
    $payload = $this->auth?->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? 'client') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); exit; }
    return $payload;
  }
  public function list() {
    $q = $this->db->pdo->query('SELECT id, slug, title, description, base_price, options FROM services');
    $rows = $q->fetchAll();
    foreach ($rows as &$r) { $r['base_price'] = (float)$r['base_price']; $r['options'] = $r['options'] ? json_decode($r['options'], true) : null; }
    echo json_encode($rows);
  }
  public function get(int $id) {
    $stmt = $this->db->pdo->prepare('SELECT id, slug, title, description, base_price, options FROM services WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) { http_response_code(404); echo json_encode(['error'=>'Not found']); return; }
    $row['base_price'] = (float)$row['base_price']; $row['options'] = $row['options'] ? json_decode($row['options'], true) : null;
    echo json_encode($row);
  }

  // Admin: create/update service
  public function upsert() {
    $this->requireAdmin();
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    $isMultipart = stripos($ct, 'multipart/form-data') !== false;
    if ($isMultipart) {
      $raw = $_POST['payload'] ?? '';
      $data = $raw ? json_decode($raw, true) : null;
    } else {
      $data = json_decode(file_get_contents('php://input'), true);
    }
    $id = isset($data['id']) ? (int)$data['id'] : 0;
    $slug = trim($data['slug'] ?? '');
    $title = trim($data['title'] ?? '');
    $description = (string)($data['description'] ?? '');
  $price = is_numeric($data['base_price'] ?? null) ? (float)$data['base_price'] : null;
  $options = $data['options'] ?? null;
  if (!$slug || !$title) { http_response_code(422); echo json_encode(['error'=>'Missing slug/title']); return; }
  if (!preg_match('/^[a-z0-9-]+$/i', $slug)) { http_response_code(422); echo json_encode(['error'=>'Invalid slug format']); return; }
  if ($price === null || $price < 0) { http_response_code(422); echo json_encode(['error'=>'Invalid price']); return; }

  // Enforce slug uniqueness (db also has UNIQUE but this gives a friendly error)
  $chk = $this->db->pdo->prepare('SELECT id FROM services WHERE slug = ?' . ($id>0 ? ' AND id <> ?' : ''));
  $chk->execute($id>0 ? [$slug, $id] : [$slug]);
  if ($chk->fetch()) { http_response_code(409); echo json_encode(['error'=>'Slug already exists']); return; }
    // If multipart and image provided, store it and set options.image_url
    if ($isMultipart && isset($_FILES['image']) && is_uploaded_file($_FILES['image']['tmp_name'])) {
      $allowed = ['image/png','image/jpeg','image/webp'];
      $mime = $_FILES['image']['type'] ?? 'application/octet-stream';
      if (in_array($mime, $allowed, true)) {
        $uploadsPath = rtrim($this->cfg['storage']['uploads_path'] ?? (__DIR__.'/../../storage/uploads'), '/');
        $dir = $uploadsPath . '/services'; if (!is_dir($dir)) @mkdir($dir, 0777, true);
        $ext = strtolower(pathinfo($_FILES['image']['name'] ?? 'img', PATHINFO_EXTENSION) ?: ($mime==='image/png'?'png':($mime==='image/jpeg'?'jpg':'webp')));
        $fname = 'svc_' . ($id ?: 'new') . '_' . uniqid() . '.' . $ext;
        $dest = $dir . '/' . $fname;
        if (move_uploaded_file($_FILES['image']['tmp_name'], $dest)) {
          $baseUrl = rtrim($this->cfg['storage']['base_url'] ?? '', '/');
          $imgUrl = $baseUrl . '/services/' . $fname;
          $opts = is_array($options) ? $options : [];
          $opts['image_url'] = $imgUrl;
          $options = $opts;
        }
      }
    }

    if ($id > 0) {
  $stmt = $this->db->pdo->prepare('UPDATE services SET slug=?, title=?, description=?, base_price=?, options=? WHERE id=?');
      $stmt->execute([$slug,$title,$description,$price,$options?json_encode($options):null,$id]);
      echo json_encode(['ok'=>true,'id'=>$id]);
    } else {
      $stmt = $this->db->pdo->prepare('INSERT INTO services (slug,title,description,base_price,options) VALUES (?,?,?,?,?)');
      $stmt->execute([$slug,$title,$description,$price,$options?json_encode($options):null]);
      echo json_encode(['ok'=>true,'id'=>(int)$this->db->pdo->lastInsertId()]);
    }
  }

  // Admin: delete service
  public function delete(int $id) {
    $this->requireAdmin();
    $stmt = $this->db->pdo->prepare('DELETE FROM services WHERE id=?');
    $stmt->execute([$id]);
    echo json_encode(['ok'=>true]);
  }
}
