CREATE TABLE IF NOT EXISTS withdrawals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  status ENUM('requested','approved','paid','rejected') NOT NULL DEFAULT 'requested',
  requested_by INT NULL,
  note TEXT NULL,
  created_at DATETIME NOT NULL,
  processed_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
