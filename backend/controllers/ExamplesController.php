<?php
require_once __DIR__ . '/../lib/auth.php';

class ExamplesController {
  private array $cfg; private Auth $auth; private string $file;
  public function __construct(array $config) {
    $this->cfg = $config; $this->auth = new Auth($config['jwt']['secret']);
    // Store JSON under storage/examples.json
    $this->file = dirname(__DIR__, 2) . '/storage/examples.json';
  }

  private function clientIp(): string {
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
  }
  private function checkRate(string $scope, int $limit, int $windowSec): bool {
    $cacheDir = dirname(__DIR__, 2) . '/storage/cache';
    if (!is_dir($cacheDir)) @mkdir($cacheDir, 0777, true);
    $key = sha1($scope . '|' . $this->clientIp());
    $file = $cacheDir . '/rate_' . $key . '.json';
    $now = time();
    $rec = ['count'=>0, 'reset'=>$now + $windowSec];
    if (is_file($file)) {
      $rec = json_decode(file_get_contents($file), true) ?: $rec;
      if ($now > ($rec['reset'] ?? 0)) { $rec['count']=0; $rec['reset']=$now + $windowSec; }
    }
    $rec['count'] = (int)$rec['count'] + 1;
    file_put_contents($file, json_encode($rec));
    return $rec['count'] <= $limit;
  }

  private function readExamples(): array {
    if (!is_file($this->file)) return [];
    $json = file_get_contents($this->file);
    $arr = json_decode($json, true);
    return is_array($arr) ? $arr : [];
  }
  private function writeExamples(array $items): void {
    $dir = dirname($this->file);
    if (!is_dir($dir)) @mkdir($dir, 0777, true);
    file_put_contents($this->file, json_encode($items, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_PRETTY_PRINT));
  }

  public function list() {
    header('Content-Type: application/json');
    echo json_encode($this->readExamples());
  }

  public function saveAll() {
    // Only admins
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    $data = json_decode(file_get_contents('php://input'), true);
    $items = $data['items'] ?? null;
    if (!is_array($items)) { http_response_code(422); echo json_encode(['error'=>'Invalid items']); return; }
    // Normalize entries
    $norm = [];
    foreach ($items as $i => $it) {
      $title = trim((string)($it['title'] ?? ''));
      $url = trim((string)($it['url'] ?? ''));
      if (!$title || !$url) continue;
      $norm[] = [
        'title' => $title,
        'url' => $url,
        'description' => (string)($it['description'] ?? ''),
        'tags' => array_values(array_filter(array_map('strval', (array)($it['tags'] ?? [])), fn($t)=>$t!=='')),
        'image' => (string)($it['image'] ?? ''),
      ];
    }
    $this->writeExamples($norm);
    echo json_encode(['ok'=>true, 'count'=>count($norm)]);
  }

  // Upload an example image and return its URL
  public function uploadImage() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    if (!isset($_FILES['image']) || !is_uploaded_file($_FILES['image']['tmp_name'])) { http_response_code(400); echo json_encode(['error'=>'No file']); return; }
    $allowed = ['image/png','image/jpeg','image/webp'];
    $mime = $_FILES['image']['type'] ?? 'application/octet-stream';
    if (!in_array($mime, $allowed, true)) { http_response_code(415); echo json_encode(['error'=>'Unsupported type']); return; }
    $uploadsPath = rtrim($this->cfg['storage']['uploads_path'] ?? (__DIR__.'/../../storage/uploads'), '/');
    $dir = $uploadsPath . '/examples'; if (!is_dir($dir)) @mkdir($dir, 0777, true);
    $ext = strtolower(pathinfo($_FILES['image']['name'] ?? 'img', PATHINFO_EXTENSION) ?: ($mime==='image/png'?'png':($mime==='image/jpeg'?'jpg':'webp')));
    $fname = 'ex_' . uniqid() . '.' . $ext;
    $dest = $dir . '/' . $fname;
    if (!move_uploaded_file($_FILES['image']['tmp_name'], $dest)) { http_response_code(500); echo json_encode(['error'=>'Upload failed']); return; }
    $baseUrl = rtrim($this->cfg['storage']['base_url'] ?? '', '/');
    $url = $baseUrl . '/examples/' . $fname;
    echo json_encode(['url' => $url]);
  }

  // Utility: absolute URL resolution
  private function absUrl(string $base, string $rel): string {
    if (!$rel) return $base;
    if (preg_match('#^https?://#i', $rel)) return $rel;
    $p = parse_url($base);
    $scheme = $p['scheme'] ?? 'http'; $host = $p['host'] ?? ''; $port = isset($p['port'])?':'.$p['port']:''; $path = $p['path'] ?? '/';
    if (str_starts_with($rel, '//')) return $scheme . ':' . $rel;
    if (str_starts_with($rel, '/')) return $scheme . '://' . $host . $port . $rel;
    $dir = preg_replace('#/[^/]*$#', '/', $path);
    return $scheme . '://' . $host . $port . $dir . $rel;
  }

  // GET /api/examples/preview?url=...
  public function preview() {
    $url = $_GET['url'] ?? '';
    if (!preg_match('#^https?://#i', $url)) { http_response_code(400); echo json_encode(['error'=>'Invalid URL']); return; }
  if (!$this->checkRate('preview', 30, 3600)) { http_response_code(429); echo json_encode(['error'=>'Rate limit']); return; }
    $cacheDir = dirname(__DIR__, 2) . '/storage/cache';
    if (!is_dir($cacheDir)) @mkdir($cacheDir, 0777, true);
    $key = sha1($url); $cacheFile = $cacheDir . '/prev_' . $key . '.json';
    if (is_file($cacheFile) && (time() - filemtime($cacheFile) < 86400)) {
      header('Content-Type: application/json'); readfile($cacheFile); return;
    }
    // Fetch HTML
    $ch = curl_init($url);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_FOLLOWLOCATION => true,
      CURLOPT_MAXREDIRS => 5,
      CURLOPT_TIMEOUT => 10,
      CURLOPT_USERAGENT => 'Mozilla/5.0 (PreviewBot)'
    ]);
    $html = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $origin = preg_replace('#^(https?://[^/]+).*$#i', '$1', $url);
    $title=''; $desc=''; $img=''; $favicon=''; $site='';
    if ($html !== false && $code < 400) {
      // Parse with regexes for simplicity
      if (preg_match('#<meta[^>]+property=[\"\']og:title[\"\'][^>]+content=[\"\']([^\"\']+)[\"\']#i', $html, $m)) $title = html_entity_decode($m[1]);
      if (!$title && preg_match('#<title[^>]*>(.*?)</title>#is', $html, $m)) $title = trim(strip_tags($m[1]));
      if (preg_match('#<meta[^>]+property=[\"\']og:description[\"\'][^>]+content=[\"\']([^\"\']+)[\"\']#i', $html, $m)) $desc = html_entity_decode($m[1]);
      if (preg_match('#<meta[^>]+name=[\"\']description[\"\'][^>]+content=[\"\']([^\"\']+)[\"\']#i', $html, $m) && !$desc) $desc = html_entity_decode($m[1]);
      if (preg_match('#<meta[^>]+property=[\"\']og:image[\"\'][^>]+content=[\"\']([^\"\']+)[\"\']#i', $html, $m)) $img = $this->absUrl($url, html_entity_decode($m[1]));
      if (preg_match('#<link[^>]+rel=[\"\'](?:shortcut )?icon[\"\'][^>]+href=[\"\']([^\"\']+)[\"\']#i', $html, $m)) $favicon = $this->absUrl($url, html_entity_decode($m[1]));
      if (preg_match('#<meta[^>]+property=[\"\']og:site_name[\"\'][^>]+content=[\"\']([^\"\']+)[\"\']#i', $html, $m)) $site = html_entity_decode($m[1]);
    }
    if (!$favicon) $favicon = $origin . '/favicon.ico';
    $out = [ 'title'=>$title, 'description'=>$desc, 'image'=>$img, 'favicon'=>$favicon, 'siteName'=>$site ];
    file_put_contents($cacheFile, json_encode($out, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES));
    header('Content-Type: application/json'); echo json_encode($out);
  }

  // Proxy images to comply with CSP (serve from same origin)
  public function proxyImage() {
    $url = $_GET['url'] ?? '';
    if (!preg_match('#^https?://#i', $url)) { http_response_code(400); echo 'Invalid URL'; return; }
  if (!$this->checkRate('proxy', 60, 3600)) { http_response_code(429); echo 'Rate limit'; return; }
    $cacheDir = dirname(__DIR__, 2) . '/storage/cache';
    if (!is_dir($cacheDir)) @mkdir($cacheDir, 0777, true);
    $key = sha1($url); $cacheFile = $cacheDir . '/img_' . $key;
    if (is_file($cacheFile)) {
      $meta = @json_decode(@file_get_contents($cacheFile . '.json'), true) ?: [];
      if (($meta['ct'] ?? '') !== '') header('Content-Type: ' . $meta['ct']);
      readfile($cacheFile); return;
    }
    // Fetch image
    $ch = curl_init($url);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_FOLLOWLOCATION => true,
      CURLOPT_MAXREDIRS => 5,
      CURLOPT_TIMEOUT => 10,
      CURLOPT_USERAGENT => 'Mozilla/5.0 (PreviewBot)'
    ]);
    $data = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $ct = curl_getinfo($ch, CURLINFO_CONTENT_TYPE); curl_close($ch);
    if ($data === false || $code >= 400 || stripos((string)$ct, 'image/') !== 0) { http_response_code(502); echo 'Bad image'; return; }
    file_put_contents($cacheFile, $data);
    file_put_contents($cacheFile . '.json', json_encode(['ct'=>$ct]));
    header('Content-Type: ' . $ct); echo $data;
  }

  // Admin: clear preview/proxy cache files
  public function clearCache() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload || ($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); return; }
    $cacheDir = dirname(__DIR__, 2) . '/storage/cache'; $removed = 0;
    if (is_dir($cacheDir)) {
      foreach (glob($cacheDir . '/{prev_*,img_*}', GLOB_BRACE) as $f) { if (@unlink($f)) $removed++; }
      foreach (glob($cacheDir . '/img_*.json') as $f) { if (@unlink($f)) $removed++; }
    }
    echo json_encode(['ok'=>true, 'removed'=>$removed]);
  }
}
