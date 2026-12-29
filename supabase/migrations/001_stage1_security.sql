-- Cygnet Stage 1: Security, Profiles, Private Notes (for RLS verification), and Media Bucket
-- Run this entire script in the Supabase Dashboard -> SQL Editor.

-- 1. Helper function: true ONLY when the caller is signed in AND has completed 2FA (AAL2).
create or replace function public.is_authenticated_aal2()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- 2. Profiles table (one row per user)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default 'little swan',
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Owner AAL2 can read own profile" on public.profiles;
create policy "Owner AAL2 can read own profile"
  on public.profiles
  for select
  using (auth.uid() = id and public.is_authenticated_aal2());

drop policy if exists "Owner AAL2 can insert own profile" on public.profiles;
create policy "Owner AAL2 can insert own profile"
  on public.profiles
  for insert
  with check (auth.uid() = id and public.is_authenticated_aal2());

drop policy if exists "Owner AAL2 can update own profile" on public.profiles;
create policy "Owner AAL2 can update own profile"
  on public.profiles
  for update
  using (auth.uid() = id and public.is_authenticated_aal2())
  with check (auth.uid() = id and public.is_authenticated_aal2());

drop policy if exists "Owner AAL2 can delete own profile" on public.profiles;
create policy "Owner AAL2 can delete own profile"
  on public.profiles
  for delete
  using (auth.uid() = id and public.is_authenticated_aal2());

-- 3. Private test table for Stage 1 RLS verification
create table if not exists public.private_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.private_notes enable row level security;

drop policy if exists "Owner AAL2 can read own private_notes" on public.private_notes;
create policy "Owner AAL2 can read own private_notes"
  on public.private_notes
  for select
  using (auth.uid() = user_id and public.is_authenticated_aal2());

drop policy if exists "Owner AAL2 can insert own private_notes" on public.private_notes;
create policy "Owner AAL2 can insert own private_notes"
  on public.private_notes
  for insert
  with check (auth.uid() = user_id and public.is_authenticated_aal2());

drop policy if exists "Owner AAL2 can update own private_notes" on public.private_notes;
create policy "Owner AAL2 can update own private_notes"
  on public.private_notes
  for update
  using (auth.uid() = user_id and public.is_authenticated_aal2())
  with check (auth.uid() = user_id and public.is_authenticated_aal2());

drop policy if exists "Owner AAL2 can delete own private_notes" on public.private_notes;
create policy "Owner AAL2 can delete own private_notes"
  on public.private_notes
  for delete
  using (auth.uid() = user_id and public.is_authenticated_aal2());

-- 4. Private Storage Bucket for images (Stage 3+ media, secured from Stage 1)
insert into storage.buckets (id, name, public)
values ('cygnet-media', 'cygnet-media', false)
on conflict (id) do update set public = false;

drop policy if exists "Owner AAL2 can read own cygnet-media" on storage.objects;
create policy "Owner AAL2 can read own cygnet-media"
  on storage.objects
  for select
  using (
    bucket_id = 'cygnet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authenticated_aal2()
  );

drop policy if exists "Owner AAL2 can upload own cygnet-media" on storage.objects;
create policy "Owner AAL2 can upload own cygnet-media"
  on storage.objects
  for insert
  with check (
    bucket_id = 'cygnet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authenticated_aal2()
  );

drop policy if exists "Owner AAL2 can update own cygnet-media" on storage.objects;
create policy "Owner AAL2 can update own cygnet-media"
  on storage.objects
  for update
  using (
    bucket_id = 'cygnet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authenticated_aal2()
  )
  with check (
    bucket_id = 'cygnet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authenticated_aal2()
  );

drop policy if exists "Owner AAL2 can delete own cygnet-media" on storage.objects;
create policy "Owner AAL2 can delete own cygnet-media"
  on storage.objects
  for delete
  using (
    bucket_id = 'cygnet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_authenticated_aal2()
  );
