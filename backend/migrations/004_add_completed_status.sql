-- Add 'completed' status and completion timestamp
ALTER TABLE orders
  MODIFY COLUMN status ENUM('pending','accepted','rejected','paid','cancelled','completed') NOT NULL DEFAULT 'pending',
  ADD COLUMN completed_at DATETIME NULL AFTER created_at;
