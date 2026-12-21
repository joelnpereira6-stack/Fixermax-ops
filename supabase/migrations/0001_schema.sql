-- Fixermax Ops: tables
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._]{3,30}$'),
  full_name text not null,
  phone text,
  role text not null check (role in ('main_admin','manager','technician','telecaller')),
  sections text[] not null default '{}',
  active boolean not null default true,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  check_in_at timestamptz not null default now(),
  check_in_lat double precision not null,
  check_in_lng double precision not null,
  check_in_photo text,
  check_out_at timestamptz,
  check_out_lat double precision,
  check_out_lng double precision,
  unique (user_id, day)
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  job_no bigint generated always as identity (start with 1001) unique,
  customer_name text not null,
  customer_phone text not null,
  address text,
  map_url text,
  ac_brand text,
  ac_type text,
  ac_tonnage text,
  job_type text not null default 'service',
  scheduled_at timestamptz,
  notes text,
  technician_id uuid references public.profiles(id),
  status text not null default 'assigned'
    check (status in ('assigned','accepted','reached_site','completed','billed','cancelled')),
  photos_required_reached boolean not null default false,
  photos_required_complete boolean not null default false,
  work_done jsonb not null default '[]',
  work_notes text,
  parts_used text,
  lead_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index jobs_tech_idx on public.jobs (technician_id, status);

create table public.job_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  status text not null,
  by_user uuid default auth.uid(),
  at timestamptz not null default now(),
  lat double precision,
  lng double precision,
  note text,
  unique (job_id, status)
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  owner_table text not null check (owner_table in ('attendance','jobs','leads','documents')),
  owner_id uuid not null,
  step text,
  path text not null,
  taken_by uuid not null default auth.uid(),
  at timestamptz not null default now()
);
create index photos_owner_idx on public.photos (owner_table, owner_id);

create table public.rate_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null,
  rate_paise integer not null check (rate_paise >= 0),
  active boolean not null default true,
  sort integer not null default 0
);

create table public.doc_counters (
  kind text primary key check (kind in ('invoice','quotation')),
  last integer not null default 0
);
insert into public.doc_counters(kind) values ('invoice'), ('quotation');

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invoice','quotation')),
  number text unique,
  job_id uuid references public.jobs(id),
  customer_name text not null,
  customer_phone text,
  customer_address text,
  doc_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  valid_until date,
  lines jsonb not null default '[]',
  discount_paise integer not null default 0,
  gst_percent numeric,
  subtotal_paise integer not null default 0,
  gst_paise integer not null default 0,
  total_paise integer not null default 0,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','partly_paid','paid')),
  payment_mode text check (payment_mode in ('cash','upi','card','bank')),
  paid_paise integer not null default 0,
  notes text,
  client_key uuid unique,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  area text,
  source text,
  notes text,
  telecaller_id uuid references public.profiles(id),
  status text not null default 'new' check (status in ('new','follow_up','converted','closed')),
  follow_up_on date,
  last_called_at timestamptz,
  converted_job_id uuid references public.jobs(id),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index leads_tele_idx on public.leads (telecaller_id, status, follow_up_on);

create table public.lead_calls (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  by_user uuid not null default auth.uid(),
  at timestamptz not null default now(),
  outcome text not null check (outcome in ('converted','closed','rescheduled','no_answer')),
  note text,
  follow_up_on date
);

create table public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  action text not null,
  table_name text,
  row_id text,
  before jsonb,
  after jsonb
);
create index activity_at_idx on public.activity_log (at desc);
