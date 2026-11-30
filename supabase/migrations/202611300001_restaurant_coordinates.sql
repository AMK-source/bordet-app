-- Add precise restaurant coordinates for distance and turn-by-turn directions.
-- Run after the shared Bordet schema migration has created public.restaurants.
alter table public.restaurants
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;
