<?php
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/auth.php';

class AuthController {
  private array $cfg; private DB $db; private Auth $auth;
  public function __construct(array $config) { $this->cfg=$config; $this->db = new DB($config['db']); $this->auth = new Auth($config['jwt']['secret']); }

  public function register() {
    $data = json_decode(file_get_contents('php://input'), true);
    $name = trim($data['name'] ?? '');
    $email = strtolower(trim($data['email'] ?? ''));
    $pass = (string)($data['password'] ?? '');
    if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 6) { http_response_code(422); echo json_encode(['error'=>'Invalid input']); return; }

    // ensure unique email
    $chk = $this->db->pdo->prepare('SELECT id FROM users WHERE email = ?'); $chk->execute([$email]); if ($chk->fetch()) { http_response_code(409); echo json_encode(['error'=>'Email already exists']); return; }

    $hash = password_hash($pass, PASSWORD_BCRYPT);
    $stmt = $this->db->pdo->prepare('INSERT INTO users (name,email,password_hash,role,created_at) VALUES (?,?,?,?,NOW())');
    $stmt->execute([$name,$email,$hash,'client']);
    $uid = (int)$this->db->pdo->lastInsertId();
    $token = $this->auth->token(['uid'=>$uid,'email'=>$email,'role'=>'client'], $this->cfg['jwt']['ttl']);
    echo json_encode(['token'=>$token]);
  }

  public function login() {
    $data = json_decode(file_get_contents('php://input'), true);
    $email = strtolower(trim($data['email'] ?? ''));
    $pass = (string)($data['password'] ?? '');
    if (!$email || !$pass) { http_response_code(422); echo json_encode(['error'=>'Invalid input']); return; }
    $stmt = $this->db->pdo->prepare('SELECT id,password_hash,role FROM users WHERE email = ?');
    $stmt->execute([$email]);
    $row = $stmt->fetch();
    if (!$row || !password_verify($pass, $row['password_hash'])) { http_response_code(401); echo json_encode(['error'=>'Invalid credentials']); return; }
    $token = $this->auth->token(['uid'=>(int)$row['id'],'email'=>$email,'role'=>$row['role']], $this->cfg['jwt']['ttl']);
    echo json_encode(['token'=>$token]);
  }
}
