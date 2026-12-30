-- Cygnet: Client-side encrypted page lock
-- Run this script in the Supabase Dashboard -> SQL Editor.

alter table public.pages
  add column if not exists is_locked boolean not null default false;
