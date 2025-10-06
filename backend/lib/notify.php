<?php
require_once __DIR__ . '/db.php';

function notify_user(DB $db, int $userId, string $title, string $body, string $type = 'info'): void {
  // Body can contain a JSON payload starting with { ... } to pass action URLs
  $stmt = $db->pdo->prepare('INSERT INTO notifications (user_id, type, title, body, read_at) VALUES (?,?,?,?,NULL)');
  $stmt->execute([$userId, $type, $title, $body]);
}

function email_send(array $smtp, string $to, string $subject, string $body): bool {
  // Minimal stub. Configure a proper mailer (PHPMailer/SendGrid) in production.
  $headers = 'From: ' . ($smtp['from'] ?? 'no-reply@example.com');
  @mail($to, $subject, $body, $headers);
  return true;
}

function notify_admins(DB $db, array $smtp, string $title, string $body): void {
  $q = $db->pdo->query("SELECT id, email FROM users WHERE role = 'admin'");
  foreach ($q->fetchAll() as $admin) {
    notify_user($db, (int)$admin['id'], $title, $body, 'admin');
    if (!empty($admin['email'])) email_send($smtp, $admin['email'], $title, $body);
  }
}
