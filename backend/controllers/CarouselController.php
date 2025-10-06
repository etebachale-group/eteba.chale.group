<?php
require_once __DIR__ . '/../lib/auth.php';

class CarouselController {
  private array $cfg; private Auth $auth; private string $file;
  public function __construct(array $config) {
    $this->cfg = $config; $this->auth = new Auth($config['jwt']['secret']);
    $this->file = dirname(__DIR__, 2) . '/storage/carousel.json';
  }

  private function readSlides(): array {
    if (!is_file($this->file)) return [];
    $json = file_get_contents($this->file);
    $arr = json_decode($json, true);
    return is_array($arr) ? $arr : [];
  }
  private function writeSlides(array $items): void {
    $dir = dirname($this->file);
    if (!is_dir($dir)) @mkdir($dir, 0777, true);
    file_put_contents($this->file, json_encode($items, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_PRETTY_PRINT));
  }

  // GET /api/carousel
  public function list() {
    header('Content-Type: application/json');
    $slides = $this->readSlides();
    // Attach stable IDs to buttons derived from label+url so tracking is consistent across saves
    foreach ($slides as &$s) {
      if (!empty($s['buttons']) && is_array($s['buttons'])) {
        foreach ($s['buttons'] as &$b) {
          $label = (string)($b['label'] ?? ''); $url = (string)($b['url'] ?? '');
          $b['id'] = $this->buttonId($label, $url);
        }
        unset($b);
      }
    }
    unset($s);
    echo json_encode($slides);
  }

  // POST /api/admin/carousel { items: [ { image, title?, text?, buttons?: [{label, url, variant?}] } ] }
  public function saveAll() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $items = $data['items'] ?? null;
    if (!is_array($items)) { http_response_code(422); echo json_encode(['error'=>'Invalid items']); return; }
    $norm = [];
    foreach ($items as $i => $it) {
      $image = trim((string)($it['image'] ?? ''));
      if (!$image) continue;
      $title = trim((string)($it['title'] ?? ''));
      $text = trim((string)($it['text'] ?? ''));
      $buttons = [];
      foreach ((array)($it['buttons'] ?? []) as $b) {
        $label = trim((string)($b['label'] ?? ''));
        $url = trim((string)($b['url'] ?? ''));
        if ($label && $url) $buttons[] = ['label'=>$label, 'url'=>$url, 'variant'=> (string)($b['variant'] ?? 'primary')];
      }
      $norm[] = [ 'image'=>$image, 'title'=>$title, 'text'=>$text, 'buttons'=>$buttons ];
    }
    $this->writeSlides($norm);
    echo json_encode(['ok'=>true, 'count'=>count($norm)]);
  }

  // POST /api/admin/carousel/upload  (multipart: image)
  public function uploadImage() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    if (!isset($_FILES['image']) || !is_uploaded_file($_FILES['image']['tmp_name'])) { http_response_code(400); echo json_encode(['error'=>'No file']); return; }
    $allowed = ['image/png','image/jpeg','image/webp'];
    $mime = $_FILES['image']['type'] ?? 'application/octet-stream';
    if (!in_array($mime, $allowed, true)) { http_response_code(415); echo json_encode(['error'=>'Unsupported type']); return; }
    $uploadsPath = rtrim($this->cfg['storage']['uploads_path'] ?? (__DIR__.'/../../storage/uploads'), '/');
    $dir = $uploadsPath . '/carousel'; if (!is_dir($dir)) @mkdir($dir, 0777, true);
    $ext = strtolower(pathinfo($_FILES['image']['name'] ?? 'img', PATHINFO_EXTENSION) ?: ($mime==='image/png'?'png':($mime==='image/jpeg'?'jpg':'webp')));
    $fname = 'car_' . uniqid() . '.' . $ext;
    $dest = $dir . '/' . $fname;
    if (!move_uploaded_file($_FILES['image']['tmp_name'], $dest)) { http_response_code(500); echo json_encode(['error'=>'Upload failed']); return; }
    $baseUrl = rtrim($this->cfg['storage']['base_url'] ?? '', '/');
    $url = $baseUrl . '/carousel/' . $fname;
    echo json_encode(['url' => $url]);
  }

  // --- Click tracking ----------------------------------------------------
  private function clicksFile(): string { return dirname(__DIR__, 2) . '/storage/carousel_clicks.json'; }
  private function readClicks(): array {
    $f = $this->clicksFile();
    if (!is_file($f)) return [];
    $json = file_get_contents($f);
    $arr = json_decode($json, true);
    return is_array($arr) ? $arr : [];
  }
  private function writeClicks(array $map): void {
    $f = $this->clicksFile(); $dir = dirname($f);
    if (!is_dir($dir)) @mkdir($dir, 0777, true);
    file_put_contents($f, json_encode($map, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_PRETTY_PRINT));
  }
  private function buttonId(string $label, string $url): string {
    return sha1($label . '|' . $url);
  }

  // POST or GET /api/carousel/track-click  (public; body { id } or query ?id=)
  public function trackClick() {
    header('Content-Type: application/json');
    $id = null;
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
      $data = json_decode(file_get_contents('php://input'), true) ?: [];
      $id = isset($data['id']) ? (string)$data['id'] : null;
    } else {
      $id = isset($_GET['id']) ? (string)$_GET['id'] : null;
    }
    if (!$id) { http_response_code(400); echo json_encode(['error'=>'missing id']); return; }
    $map = $this->readClicks();
    $map[$id] = isset($map[$id]) ? (int)$map[$id] + 1 : 1;
    $this->writeClicks($map);
    echo json_encode(['ok'=>true]);
  }

  // GET /api/admin/carousel/click-stats  (admin only)
  public function clickStats() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    header('Content-Type: application/json');
    $slides = $this->readSlides();
    $counts = $this->readClicks();
    // Build a simple counts map keyed by derived ID
    $result = [ 'counts' => $counts, 'buttons' => [] ];
    foreach ($slides as $i => $s) {
      if (!empty($s['buttons']) && is_array($s['buttons'])) {
        foreach ($s['buttons'] as $b) {
          $label = (string)($b['label'] ?? ''); $url = (string)($b['url'] ?? ''); $variant = (string)($b['variant'] ?? 'primary');
          $id = $this->buttonId($label, $url);
          $result['buttons'][] = [ 'id'=>$id, 'label'=>$label, 'url'=>$url, 'variant'=>$variant, 'slideIndex'=>$i, 'slideTitle'=> (string)($s['title'] ?? '') , 'count'=> (int)($counts[$id] ?? 0) ];
        }
      }
    }
    echo json_encode($result);
  }
}
