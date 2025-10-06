<?php
// Simple installer to create database and run migrations in dev
header('Content-Type: text/plain; charset=utf-8');

try {
  $config = require dirname(__DIR__) . '/config.php';
  $db = $config['db'];
  $charset = $db['charset'] ?? 'utf8mb4';

  // Connect without dbname to create database if needed
  $dsnNoDb = sprintf('mysql:host=%s;port=%s;charset=%s', $db['host'], $db['port'], $charset);
  $pdo = new PDO($dsnNoDb, $db['user'], $db['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

  $dbName = preg_replace('/[^a-zA-Z0-9_]/', '', $db['name']);
  $pdo->exec("CREATE DATABASE IF NOT EXISTS `$dbName` CHARACTER SET $charset COLLATE ${charset}_unicode_ci");
  echo "Database ensured: $dbName\n";

  // Reconnect to the target database
  $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=%s', $db['host'], $db['port'], $dbName, $charset);
  $pdo = new PDO($dsn, $db['user'], $db['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

  // Run migrations in order
  $migrationsDir = dirname(__DIR__) . '/migrations';
  $files = glob($migrationsDir . '/*.sql');
  natsort($files);
  foreach ($files as $file) {
    $sql = file_get_contents($file);
    // Split on semicolon followed by EOL or end-of-file
    $parts = preg_split('/;\s*(?=\r?\n|$)/', $sql);
    foreach ($parts as $raw) {
      $stmt = trim($raw);
      if ($stmt === '') continue;
      try {
        // Ensure each statement ends with semicolon for MySQL parser hygiene
        if (substr($stmt, -1) !== ';') { $stmt .= ';'; }
        $pdo->exec($stmt);
      } catch (PDOException $e) {
        // If it's a duplicate key or row exists, continue; otherwise rethrow
        $sqlState = $e->getCode();
        $msg = $e->getMessage();
        if ($sqlState === '23000' || stripos($msg, 'Duplicate entry') !== false || stripos($msg, 'already exists') !== false) {
          echo 'Skipped idempotent stmt in ' . basename($file) . " -> " . substr($stmt,0,80) . "...\n";
          continue;
        }
        echo 'Failed in ' . basename($file) . " -> " . substr($stmt,0,80) . "...\n";
        throw $e;
      }
    }
    echo 'Applied: ' . basename($file) . "\n";
  }

  // Ensure post-migration schema for review workflow and completed status
  try {
    echo "\nEnsuring review/completed columns...\n";
    $cols = [
      ['name'=>'preview_url',   'ddl'=>"ALTER TABLE orders ADD COLUMN preview_url VARCHAR(255) NULL AFTER created_at"],
      ['name'=>'review_status', 'ddl'=>"ALTER TABLE orders ADD COLUMN review_status ENUM('none','awaiting_review','changes_requested','approved') NOT NULL DEFAULT 'none'"],
      ['name'=>'review_notes',  'ddl'=>"ALTER TABLE orders ADD COLUMN review_notes TEXT NULL"],
      ['name'=>'completed_at',  'ddl'=>"ALTER TABLE orders ADD COLUMN completed_at DATETIME NULL AFTER created_at"],
    ];
    foreach ($cols as $c) {
      $stmt = $pdo->prepare("SELECT COUNT(1) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='orders' AND COLUMN_NAME=?");
      $stmt->execute([$dbName, $c['name']]);
      if ((int)$stmt->fetchColumn() === 0) {
        $pdo->exec($c['ddl'] . ';');
        echo "Added column: {$c['name']}\n";
      }
    }
    // Ensure 'completed' in status enum
    $row = $pdo->query("SHOW COLUMNS FROM orders LIKE 'status'")->fetch(PDO::FETCH_ASSOC);
    $type = $row['Type'] ?? '';
    if (strpos($type, "'completed'") === false) {
      $pdo->exec("ALTER TABLE orders MODIFY COLUMN status ENUM('pending','accepted','rejected','paid','cancelled','completed') NOT NULL DEFAULT 'pending';");
      echo "Extended status enum with 'completed'\n";
    }
  } catch (Throwable $e) {
    echo "Ensure schema skipped: " . $e->getMessage() . "\n";
  }

  // Ensure finance/currency tables
  try {
    echo "\nEnsuring finance tables...\n";
    $pdo->exec("CREATE TABLE IF NOT EXISTS withdrawals (\n"
      . "id INT AUTO_INCREMENT PRIMARY KEY, amount DECIMAL(10,2) NOT NULL, currency VARCHAR(10) NOT NULL DEFAULT 'USD',\n"
      . "status ENUM('requested','approved','paid','rejected') NOT NULL DEFAULT 'requested', requested_by INT NULL, note TEXT NULL, created_at DATETIME NOT NULL, processed_at DATETIME NULL\n"
      . ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
    $pdo->exec("CREATE TABLE IF NOT EXISTS settings ( `key` VARCHAR(64) NOT NULL PRIMARY KEY, `value` TEXT NULL ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
    echo "Finance tables ensured.\n";
  } catch (Throwable $e) {
    echo "Ensure finance tables skipped: " . $e->getMessage() . "\n";
  }

  echo "Install complete.\n";
  echo "Try: /eteba.chale.group/backend/public/api/services\n";
} catch (Throwable $e) {
  http_response_code(500);
  echo 'ERROR: ' . $e->getMessage() . "\n";
}
