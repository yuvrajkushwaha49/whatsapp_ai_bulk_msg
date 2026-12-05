-- Migration 017: Add per-company feature toggles (Automation messages toggle & allowed limit)

ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS automation_enabled TINYINT(1) NOT NULL DEFAULT 1 AFTER description,
  ADD COLUMN IF NOT EXISTS automations_limit INT UNSIGNED NOT NULL DEFAULT 5 AFTER automation_enabled;
