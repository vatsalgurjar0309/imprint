-- PrintFlow Migration 0006: Support 4-day retention & ensure deletion cleanup support
-- Updates shop_settings.retention_days check constraint to allow 0, 1, 3, 4, 5, 7 days.

ALTER TABLE public.shop_settings
  DROP CONSTRAINT IF EXISTS shop_settings_retention_days_check;

ALTER TABLE public.shop_settings
  ADD CONSTRAINT shop_settings_retention_days_check
  CHECK (retention_days IN (0, 1, 3, 4, 5, 7));
