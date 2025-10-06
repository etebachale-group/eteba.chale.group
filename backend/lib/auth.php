<?php
class Auth {
  private string $secret;
  public function __construct(string $secret) { $this->secret = $secret; }
  public function token(array $payload, int $ttl) {
    $header = base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload['exp'] = time() + $ttl;
    $payloadB64 = base64_encode(json_encode($payload));
    $sig = hash_hmac('sha256', "$header.$payloadB64", $this->secret, true);
    return "$header.$payloadB64." . base64_encode($sig);
  }
  public function verify(?string $jwt) {
    if (!$jwt) return null;
    [$h,$p,$s] = explode('.', $jwt) + [null,null,null];
    if (!$h || !$p || !$s) return null;
    $sig = base64_encode(hash_hmac('sha256', "$h.$p", $this->secret, true));
    if (!hash_equals($sig, $s)) return null;
    $payload = json_decode(base64_decode($p), true);
    if (($payload['exp'] ?? 0) < time()) return null;
    return $payload;
  }
  public static function bearer(): ?string {
    $hdr = $_SERVER['HTTP_AUTHORIZATION']
      ?? $_SERVER['Authorization']
      ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
      ?? null;
    if (!$hdr && function_exists('apache_request_headers')) {
      $all = apache_request_headers();
      foreach ($all as $k => $v) { if (strcasecmp($k, 'Authorization') === 0) { $hdr = $v; break; } }
    }
  if ($hdr && stripos($hdr, 'Bearer ') === 0) return substr($hdr, 7);
  // Dev fallbacks: allow token via query/body if header is stripped by server
  if (!empty($_GET['access_token'])) return (string)$_GET['access_token'];
  if (!empty($_GET['token'])) return (string)$_GET['token'];
  if (!empty($_POST['access_token'])) return (string)$_POST['access_token'];
  if (!empty($_POST['token'])) return (string)$_POST['token'];
  return null;
  }
}
