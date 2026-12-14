-- The Clear Creek ISD parcel footprint.
--
-- Run this once in the Supabase SQL editor (or `supabase db execute`) before
-- scripts/ingestParcels.mjs. The app reads this table with the publishable
-- key only; writes happen solely through the service role key at ingest.
--
-- Two row kinds share the table:
--   harris     jurisdiction codes only — HCAD serves parcels live, and the
--              stored row is what says whether the account is in-district.
--   galveston  the whole parcel — GCAD publishes no query service, so this
--              table is the lookup. Every row carries its source_vintage.
--
-- After creating the table:
--   SUPABASE_URL=... SUPABASE_SERVICE_KEY=... node scripts/ingestParcels.mjs
-- Inputs land in ./data-drop first (see the script header for the URLs).

create table if not exists public.parcel (
  county            text    not null check (county in ('harris', 'galveston')),
  parcel_id         text    not null,
  situs             text,
  situs_number      text,
  situs_zip         text,
  entity_codes      jsonb   not null default '[]'::jsonb,
  exemption_codes   text,
  land_value        numeric,
  improvement_value numeric,
  total_value       numeric,
  land_use          text,
  centroid_lon      double precision,
  centroid_lat      double precision,
  source_vintage    text    not null,
  primary key (county, parcel_id)
);

-- The publishable key reads as the `anon` role. Everything else — inserts,
-- updates, deletes — stays service-role only: no policy grants it, and RLS
-- denies by default.
alter table public.parcel enable row level security;

drop policy if exists "public read" on public.parcel;
create policy "public read" on public.parcel
  for select to anon, authenticated using (true);
