<?php
// One-time helper to create or promote an admin user on localhost.
// IMPORTANT: Remove this file after running.

require_once __DIR__ . '/../lib/db.php';

// Only allow from localhost for safety
$client = $_SERVER['REMOTE_ADDR'] ?? '';
if (!in_array($client, ['127.0.0.1', '::1'])) {
  http_response_code(403);
  header('Content-Type: application/json');
  echo json_encode(['error' => 'Forbidden']);
  exit;
}

$base = dirname(__DIR__);
$config = require $base . '/config.php';
$db = new DB($config['db']);

// Credentials provided by the project owner (development only)
$name = 'Administrator';
$email = 'etebachalegroup@gmail.com';
$password = 'mX7#Aq!D9v^H5tPz@w3*LuG2s$RkJ8yBn%fC1eQxZo6T!MhKjVr4pW0Nd^Ub';

$hash = password_hash($password, PASSWORD_BCRYPT);

header('Content-Type: application/json');
try {
  $db->pdo->beginTransaction();
  $sel = $db->pdo->prepare('SELECT id FROM users WHERE email = ?');
  $sel->execute([$email]);
  $row = $sel->fetch();
  if ($row) {
    $upd = $db->pdo->prepare('UPDATE users SET name=?, password_hash=?, role="admin" WHERE id=?');
    $upd->execute([$name, $hash, (int)$row['id']]);
    $id = (int)$row['id'];
    $db->pdo->commit();
    echo json_encode(['ok' => true, 'id' => $id, 'action' => 'updated_to_admin']);
    exit;
  }
  $ins = $db->pdo->prepare('INSERT INTO users (name,email,password_hash,role,created_at) VALUES (?,?,?,?,NOW())');
  $ins->execute([$name, $email, $hash, 'admin']);
  $id = (int)$db->pdo->lastInsertId();
  $db->pdo->commit();
  echo json_encode(['ok' => true, 'id' => $id, 'action' => 'created_admin']);
} catch (Throwable $e) {
  if ($db->pdo->inTransaction()) $db->pdo->rollBack();
  http_response_code(500);
  echo json_encode(['error' => $e->getMessage()]);
}
