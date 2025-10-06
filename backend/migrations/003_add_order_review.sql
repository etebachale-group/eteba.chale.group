-- Add review workflow columns to orders
ALTER TABLE orders
  ADD COLUMN preview_url VARCHAR(255) NULL AFTER created_at,
  ADD COLUMN review_status ENUM('none','awaiting_review','changes_requested','approved') NOT NULL DEFAULT 'none' AFTER preview_url,
  ADD COLUMN review_notes TEXT NULL AFTER review_status;
