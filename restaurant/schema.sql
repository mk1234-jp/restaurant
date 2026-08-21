-- ============================================================
-- Zola Innovations — Restaurant Reservation System — Schema
-- Run this once in Supabase → SQL Editor → New query
-- ============================================================

create extension if not exists "pgcrypto";

create table if not exists restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  capacity integer not null check (capacity > 0),
  area text,
  is_active boolean not null default true,
  -- Live status board (mirrors the lodge Room Status board)
  status text not null default 'Available', -- Available | Reserved | Occupied
  guest_note text,
  reservation_id uuid,
  created_at timestamptz default now()
);

create table if not exists menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(10,2),
  category text,
  image_url text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists reservations (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  party_size integer not null check (party_size > 0),
  table_id uuid references restaurant_tables(id) on delete set null,
  reservation_date date not null,
  start_time time not null,
  end_time time not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'completed')),
  special_requests text,
  deposit_paid numeric(10,2),
  payment_ref text,
  created_at timestamptz default now()
);

create table if not exists business_hours (
  id uuid primary key default gen_random_uuid(),
  weekday integer not null unique check (weekday between 0 and 6),
  is_open boolean not null default true,
  start_time time,
  end_time time
);

create table if not exists blocked_dates (
  id uuid primary key default gen_random_uuid(),
  blocked_date date not null unique,
  reason text,
  created_at timestamptz default now()
);

create table if not exists restaurant_settings (
  id uuid primary key default gen_random_uuid(),
  restaurant_name text not null default 'Your Restaurant',
  restaurant_email text,
  restaurant_phone text,
  restaurant_address text,
  slot_interval_minutes integer not null default 30,
  booking_notice_hours integer not null default 2,
  default_reservation_duration_minutes integer not null default 90,
  max_party_size integer not null default 10,
  deposit_amount numeric(10,2) not null default 50,
  created_at timestamptz default now()
);

create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz default now()
);

-- Website images (hero, about, footer — admin-editable)
create table if not exists site_images (
  id uuid primary key default gen_random_uuid(),
  image_key text unique not null,
  image_url text not null,
  updated_at timestamptz default now()
);

-- Public gallery
create table if not exists gallery_images (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  caption text,
  sort_order bigint default 0,
  created_at timestamptz default now()
);

-- Editable website text
create table if not exists site_content (
  id uuid primary key default gen_random_uuid(),
  content_key text unique not null,
  content_value text,
  updated_at timestamptz default now()
);

-- ============================================================
-- Starter data
-- ============================================================
insert into restaurant_tables (table_name, capacity, area) values
  ('Table 1', 2, 'Main Dining Room'),
  ('Table 2', 2, 'Main Dining Room'),
  ('Table 3', 4, 'Main Dining Room'),
  ('Table 4', 4, 'Main Dining Room'),
  ('Table 5', 6, 'Window Seating'),
  ('Table 6', 8, 'Private Corner')
on conflict do nothing;

insert into business_hours (weekday, is_open, start_time, end_time) values
  (0, true, '12:00', '22:00'),
  (1, true, '12:00', '22:00'),
  (2, true, '12:00', '22:00'),
  (3, true, '12:00', '22:00'),
  (4, true, '12:00', '23:00'),
  (5, true, '12:00', '23:00'),
  (6, true, '12:00', '22:00')
on conflict (weekday) do nothing;

insert into restaurant_settings (restaurant_name, restaurant_email, restaurant_phone, restaurant_address)
select 'Your Restaurant', 'hello@yourrestaurant.com', '0762883857', 'Kabwe, Zambia'
where not exists (select 1 from restaurant_settings);

-- ============================================================
-- Row Level Security
-- ============================================================
alter table restaurant_tables enable row level security;
alter table menu_items enable row level security;
alter table reservations enable row level security;
alter table business_hours enable row level security;
alter table blocked_dates enable row level security;
alter table restaurant_settings enable row level security;
alter table admin_users enable row level security;
alter table site_images enable row level security;
alter table gallery_images enable row level security;
alter table site_content enable row level security;

-- Public read policies
create policy "public read active tables" on restaurant_tables for select using (is_active = true);
create policy "public read active menu" on menu_items for select using (is_active = true);
create policy "public read hours" on business_hours for select using (true);
create policy "public read blocked" on blocked_dates for select using (true);
create policy "public read settings" on restaurant_settings for select using (true);
create policy "public read site_images" on site_images for select using (true);
create policy "public read gallery" on gallery_images for select using (true);
create policy "public read content" on site_content for select using (true);

-- Public can create reservations only (not read others')
create policy "public insert reservations" on reservations for insert with check (true);

-- Admin full access (single-action policies — "for all" is valid, comma-lists are not)
create policy "admin full access tables" on restaurant_tables for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access menu" on menu_items for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access reservations" on reservations for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access hours" on business_hours for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access blocked" on blocked_dates for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access settings" on restaurant_settings for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access site_images" on site_images for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access gallery" on gallery_images for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin full access content" on site_content for all
  using (auth.uid() in (select user_id from admin_users));
create policy "admin read own row" on admin_users for select
  using (auth.uid() = user_id);

-- ============================================================
-- After running this:
-- 1. Create your admin login in Supabase → Authentication → Users
-- 2. Copy that user's UUID
-- 3. Run: insert into admin_users (user_id) values ('34c1f6b7-6065-4677-8902-a20224c6d150');
-- ============================================================
