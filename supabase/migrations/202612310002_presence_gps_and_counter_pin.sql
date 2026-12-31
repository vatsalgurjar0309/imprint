-- PrintFlow Migration 0008: Physical Presence Check (GPS Radius + 4-Digit Counter PIN)
-- Runs on the Central Admin Supabase database.

ALTER TABLE public.shop_settings
  ADD COLUMN IF NOT EXISTS require_presence_check boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS shop_latitude double precision,
  ADD COLUMN IF NOT EXISTS shop_longitude double precision,
  ADD COLUMN IF NOT EXISTS presence_radius_meters integer NOT NULL DEFAULT 200
    CHECK (presence_radius_meters >= 50 AND presence_radius_meters <= 2000),
  ADD COLUMN IF NOT EXISTS counter_pin text NOT NULL
    DEFAULT lpad((floor(random() * 9000 + 1000))::int::text, 4, '0');
