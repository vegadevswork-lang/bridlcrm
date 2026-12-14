-- Bridl360 CRM: simplified unified schema.

create extension if not exists pg_trgm;
create extension if not exists citext;

create table users (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(name) between 1 and 120),
  email          citext not null unique,
  phone          text,
  password_hash  text not null,
  role           text not null default 'sales' check (role in ('admin', 'manager', 'sales')),
  active         boolean not null default true,
  last_login_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table refresh_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  family_id    uuid not null,
  token_hash   bytea not null unique,
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  replaced_by  uuid,
  created_at   timestamptz not null default now()
);
create index refresh_tokens_family on refresh_tokens (family_id);
create index refresh_tokens_user on refresh_tokens (user_id) where revoked_at is null;

create table properties (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  title       text not null,
  location    text not null,
  city        text not null default 'Hyderabad',
  type        text not null check (type in ('apartment', 'villa', 'plot', 'commercial', 'independent_house')),
  bhk         text,
  price       bigint not null default 0 check (price >= 0),
  area_sqft   integer check (area_sqft > 0),
  possession  text,
  status      text not null default 'available' check (status in ('available', 'upcoming', 'sold_out')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index properties_location on properties (location);

-- Unified leads table for all 3 website sources: project_enquiry, consultation, callback.
create table leads (
  id          bigint generated always as identity primary key,
  name        text not null check (length(name) between 1 and 160),
  phone       text not null unique,
  email       citext,
  source      text not null check (source in ('project_enquiry', 'consultation', 'callback')),
  summary     text not null,
  status      text not null default 'new' check (status in ('new', 'contacted', 'site_visit', 'closed')),
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index leads_created on leads (created_at desc, id desc);
create index leads_source on leads (source, created_at desc, id desc);
create index leads_status on leads (status, created_at desc, id desc);
create index leads_name_trgm on leads using gin (name gin_trgm_ops);
create index leads_phone_trgm on leads using gin (phone gin_trgm_ops);

create table lead_notes (
  id           bigint generated always as identity primary key,
  lead_id      bigint not null references leads(id) on delete cascade,
  user_id      uuid references users(id) on delete set null,
  author_name  text not null,
  body         text not null check (length(body) between 1 and 2000),
  created_at   timestamptz not null default now()
);
create index lead_notes_lead on lead_notes (lead_id, created_at desc, id desc);

create table lead_history (
  id          bigint generated always as identity primary key,
  lead_id     bigint not null references leads(id) on delete cascade,
  user_id     uuid references users(id) on delete set null,
  actor_name  text,
  kind        text not null check (kind in ('created', 'enquiry', 'status', 'note')),
  summary     text not null,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index lead_history_lead on lead_history (lead_id, created_at desc, id desc);
