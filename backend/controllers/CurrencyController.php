<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';

class CurrencyController {
  private array $cfg; private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->cfg=$config; $this->db = new DB($config['db']); $this->auth=new Auth($config['jwt']['secret']); }
  private array $ALLOWED = ['EUR','USD','GHS','XAF'];

  private function requireAdmin() {
    $payload = $this->auth->verify(Auth::bearer());
    if (!$payload) { http_response_code(401); echo json_encode(['error'=>'Unauthorized']); exit; }
    if (($payload['role'] ?? '') !== 'admin') { http_response_code(403); echo json_encode(['error'=>'Forbidden']); exit; }
    return $payload;
  }

  private function ensureSettings(): void {
    $this->db->pdo->exec("CREATE TABLE IF NOT EXISTS settings ( `key` VARCHAR(64) NOT NULL PRIMARY KEY, `value` TEXT NULL ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
  }

  private function getSetting(string $key, $default=null) {
    $this->ensureSettings();
    $stmt = $this->db->pdo->prepare('SELECT value FROM settings WHERE `key`=?'); $stmt->execute([$key]);
    $v = $stmt->fetchColumn(); if ($v === false) return $default; return json_decode($v, true) ?? $v;
  }
  private function setSetting(string $key, $value): void {
    $this->ensureSettings();
    $v = is_string($value) ? $value : json_encode($value, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    $stmt = $this->db->pdo->prepare('REPLACE INTO settings(`key`,`value`) VALUES(?,?)'); $stmt->execute([$key, $v]);
  }

  // GET /api/admin/currency/settings
  public function settings() {
    $this->requireAdmin();
  $base = strtoupper($this->getSetting('currency.base', $this->cfg['stripe']['currency'] ?? 'USD'));
  // Coerce base to allowed set
  if (!in_array($base, $this->ALLOWED, true)) { $base = 'USD'; $this->setSetting('currency.base', $base); }
  // Make sure base is persisted at least once
  $this->setSetting('currency.base', $base);
    $provider = $this->getSetting('currency.provider', ['name'=>'exchangerate.host', 'base_url'=>'https://api.exchangerate.host/latest']);
    echo json_encode(['base'=>$base, 'provider'=>$provider]);
  }

  // POST /api/admin/currency/settings { base, provider }
  public function saveSettings() {
    $this->requireAdmin();
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $base = strtoupper(preg_replace('/[^A-Z]/','', (string)($data['base'] ?? 'USD')));
  if (strlen($base) !== 3 || !in_array($base, $this->ALLOWED, true)) { http_response_code(422); echo json_encode(['error'=>'Moneda base inválida']); return; }
    $provider = $data['provider'] ?? ['name'=>'exchangerate.host','base_url'=>'https://api.exchangerate.host/latest'];
    $this->setSetting('currency.base', $base);
    $this->setSetting('currency.provider', $provider);
    echo json_encode(['ok'=>true]);
  }

  // GET /api/currency/rates?base=USD
  public function rates() {
  $base = strtoupper($_GET['base'] ?? ($this->cfg['stripe']['currency'] ?? 'USD'));
  if (!in_array($base, $this->ALLOWED, true)) { $base = 'USD'; }
    // Cache in filesystem storage/cache for 30 minutes
    $cacheDir = dirname(__DIR__) . '/../storage/cache';
    if (!is_dir($cacheDir)) @mkdir($cacheDir, 0777, true);
    $cacheFile = $cacheDir . '/fx_' . $base . '.json';
    $fresh = false; $data = null;
    if (file_exists($cacheFile)) {
      $age = time() - filemtime($cacheFile);
      if ($age < 1800) { $data = json_decode(file_get_contents($cacheFile), true); }
    }
  if (!$data) {
      // Use exchangerate.host (no key required). If offline, fallback to last cache or 1:1.
      $url = 'https://api.exchangerate.host/latest?base=' . urlencode($base);
      $resp = @file_get_contents($url);
      if ($resp === false && function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_FOLLOWLOCATION=>true, CURLOPT_TIMEOUT=>10]);
        $resp = curl_exec($ch); curl_close($ch);
      }
      if ($resp !== false) {
        $json = json_decode($resp, true);
        if (isset($json['rates'])) {
          // Normalize and filter to allowed set only
          $rates = [];
          foreach ($json['rates'] as $k=>$v) {
            $code = strtoupper($k);
            if (in_array($code, $this->ALLOWED, true)) { $rates[$code] = (float)$v; }
          }
          // Ensure base present logically as 1
          $data = ['base'=>$base, 'rates'=>$rates, 'ts'=>time()]; $fresh = true;
        }
      }
      if (!$data) {
        if (file_exists($cacheFile)) { $data = json_decode(file_get_contents($cacheFile), true); }
        else { $data = ['base'=>$base, 'rates'=>[$base=>1.0], 'ts'=>time()]; }
      }
      if ($data && $fresh) { @file_put_contents($cacheFile, json_encode($data)); }
    }
    // Merge manual overrides if present and matching base (and allowed)
    $over = $this->getSetting('currency.manual_rates', null);
    $overrides = [];
    if (is_array($over) && strtoupper($over['base'] ?? '') === $base && is_array($over['rates'] ?? null)) {
      foreach ($over['rates'] as $k=>$v) {
        $code = strtoupper($k); $val = (float)$v; if ($val > 0 && in_array($code, $this->ALLOWED, true)) { $data['rates'][$code] = $val; $overrides[] = $code; }
      }
    }
    // Finally, reduce rates strictly to allowed list
    $filtered = [];
    foreach ($this->ALLOWED as $c) {
      if ($c === $base) { continue; } // base inferred as 1.0 on client
      if (isset($data['rates'][$c])) { $filtered[$c] = (float)$data['rates'][$c]; }
    }
    $data['rates'] = $filtered;
    $data['overrides'] = $overrides;
    echo json_encode($data);
  }
  
  // GET /api/admin/currency/overrides
  public function getOverrides() {
    $this->requireAdmin();
    $defBase = strtoupper($this->getSetting('currency.base', $this->cfg['stripe']['currency'] ?? 'USD'));
    if (!in_array($defBase, $this->ALLOWED, true)) { $defBase = 'USD'; }
    $v = $this->getSetting('currency.manual_rates', ['base'=>$defBase, 'rates'=>[]]);
    // sanitize to allowed set
    $base = strtoupper($v['base'] ?? $defBase);
    if (!in_array($base, $this->ALLOWED, true)) { $base = 'USD'; }
    $clean = [];
    foreach ((array)($v['rates'] ?? []) as $k=>$val) {
      $code = strtoupper($k); $num = (float)$val;
      if ($num > 0 && in_array($code, $this->ALLOWED, true)) { $clean[$code] = $num; }
    }
    echo json_encode(['base'=>$base, 'rates'=>$clean]);
  }

  // POST /api/admin/currency/overrides { base, rates:{ CODE:number } }
  public function saveOverrides() {
    $this->requireAdmin();
    $data = json_decode(file_get_contents('php://input'), true) ?: [];
    $base = strtoupper(preg_replace('/[^A-Z]/','', (string)($data['base'] ?? '')));
    $rates = (array)($data['rates'] ?? []);
    if (!$base || strlen($base)!==3 || !in_array($base, $this->ALLOWED, true)) { http_response_code(422); echo json_encode(['error'=>'Base inválida']); return; }
    $clean = [];
    foreach ($rates as $k=>$v) {
      $code = strtoupper(preg_replace('/[^A-Z]/','', (string)$k));
      $val = (float)$v;
      if ($code && strlen($code)===3 && $val>0 && in_array($code, $this->ALLOWED, true)) $clean[$code] = $val;
    }
    $this->setSetting('currency.manual_rates', ['base'=>$base, 'rates'=>$clean]);
    echo json_encode(['ok'=>true]);
  }
}
