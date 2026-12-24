-- PORT NEXUS tables for a Postgres database (Databricks Lakebase, Postgres 16 compatible).
-- Mirrors the app's export format (Admin > Settings > Export JSON). Plain Postgres: no
-- Supabase auth schema. Safe to run more than once (IF NOT EXISTS everywhere).
-- All tables live in schema port_nexus.

create schema if not exists port_nexus;
set search_path = port_nexus;

-- Map plots a zone can stand on (world-space centre and size).
create table if not exists zone_plots (
  id uuid primary key,
  label text not null,
  x numeric not null,
  z numeric not null,
  width numeric not null check (width > 0),
  depth numeric not null check (depth > 0),
  ring smallint not null default 0 check (ring >= 0)
);

-- Zones: divisions, the shared services hub, and external groups (other agencies, banks, ...).
create table if not exists zones (
  id uuid primary key,
  name text not null,
  description text not null default '',
  color text not null,
  theme text not null check (theme in ('trade','compliance','enforcement','finance','traveller','integration','shared','generic')),
  kind text not null default 'division' check (kind in ('division','shared','external')),
  plot_id uuid references zone_plots (id),
  scale numeric not null default 1,
  visible boolean not null default true,
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ICT systems. display_zone_id = where the building stands; owning_zone_id = accountable division.
create table if not exists systems (
  id uuid primary key,
  name text not null,
  acronym text not null,
  description text not null default '',
  display_zone_id uuid not null references zones (id),
  owning_zone_id uuid references zones (id),
  business_purpose text not null default '',
  category text not null,
  status text not null check (status in ('Planned','In Development','Live','Enhancement','Sunsetting','Decommission','Retired')),
  criticality text not null check (criticality in ('Low','Medium','High','Mission Critical')),
  tech_stack text,
  owner text,
  endpoints text,
  slot integer,
  product_team text,
  year_originated integer,
  year_introduced integer,
  decommission_year integer,
  build_progress integer check (build_progress between 0 and 100),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Divisions that use a system.
create table if not exists system_division_usage (
  system_id uuid not null references systems (id) on delete cascade,
  zone_id uuid not null references zones (id) on delete cascade,
  primary key (system_id, zone_id)
);

create table if not exists system_docs (
  system_id uuid not null references systems (id) on delete cascade,
  position integer not null,
  label text not null,
  url text not null,
  primary key (system_id, position)
);

-- Modules: parts of one system (e.g. eCustoms, POLARIS). built = false while not built yet.
create table if not exists system_modules (
  id uuid primary key,
  system_id uuid not null references systems (id) on delete cascade,
  position integer not null default 0,
  name text not null,
  description text,
  built boolean not null default true
);

create table if not exists system_module_usage (
  module_id uuid not null references system_modules (id) on delete cascade,
  zone_id uuid not null references zones (id) on delete cascade,
  primary key (module_id, zone_id)
);

-- Data passed between two modules of the same system.
create table if not exists system_module_flows (
  id uuid primary key,
  system_id uuid not null references systems (id) on delete cascade,
  data text not null,
  from_module_id uuid not null references system_modules (id) on delete cascade,
  to_module_id uuid not null references system_modules (id) on delete cascade
);

create table if not exists system_revamps (
  id uuid primary key,
  system_id uuid not null references systems (id) on delete cascade,
  year integer not null,
  areas text not null default '',
  use_for_age boolean not null default false
);

-- Data a system receives (inputs) and sends (outputs). built = false: interface not built yet.
create table if not exists system_data_inputs (
  id uuid primary key,
  system_id uuid not null references systems (id) on delete cascade,
  data text not null,
  from_system_id uuid not null references systems (id) on delete cascade,
  module_id uuid references system_modules (id) on delete set null,
  from_module_id uuid references system_modules (id) on delete set null,
  built boolean not null default true
);

create table if not exists system_data_outputs (
  id uuid primary key,
  system_id uuid not null references systems (id) on delete cascade,
  data text not null,
  to_system_id uuid not null references systems (id) on delete cascade,
  module_id uuid references system_modules (id) on delete set null,
  to_module_id uuid references system_modules (id) on delete set null,
  built boolean not null default true
);

-- People who use Port Nexus, and the system teams they are in.
create table if not exists app_users (
  id uuid primary key,
  name text not null,
  email text not null,
  role text not null default 'Team mate' check (role in ('Admin','Team mate')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists app_users_email_key on app_users (lower(email));

create table if not exists system_team_members (
  system_id uuid not null references systems (id) on delete cascade,
  user_id uuid not null references app_users (id) on delete cascade,
  primary key (system_id, user_id)
);

-- Integrations and journeys (empty in the starting data; filled as they are added).
create table if not exists integrations (
  id uuid primary key,
  name text not null,
  source_id uuid not null references systems (id),
  destination_id uuid not null references systems (id),
  data_type text not null,
  mechanism text not null,
  direction text not null check (direction in ('one-way','bidirectional')),
  description text not null default '',
  trigger text not null default '',
  status text not null check (status in ('Planned','Live','Degraded','Retired')),
  via uuid[] not null default '{}',
  payload text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists journeys (
  id uuid primary key,
  name text not null,
  code text not null,
  description text not null default '',
  published boolean not null default false,
  speed numeric not null default 1,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists journey_steps (
  id uuid primary key,
  journey_id uuid not null references journeys (id) on delete cascade,
  step_order integer not null,
  integration_id uuid not null references integrations (id),
  label text not null default ''
);

create table if not exists journey_branches (
  id uuid primary key,
  journey_id uuid not null references journeys (id) on delete cascade,
  after_step_id uuid not null references journey_steps (id) on delete cascade,
  condition text not null,
  integration_id uuid not null references integrations (id)
);

-- Maritime animation settings.
create table if not exists berths (
  id uuid primary key,
  name text not null,
  port_id text not null,
  x numeric not null
);

create table if not exists ships (
  id uuid primary key,
  name text not null,
  port_id text not null,
  hull_color text not null,
  bays integer not null,
  rows integer not null,
  tiers integer not null,
  unload_count integer not null,
  load_count integer not null,
  sea_time numeric not null
);

-- One-row settings: branding, graphics quality, map rings, simulation, and the export version.
create table if not exists settings (
  id boolean primary key default true check (id),
  data_version integer not null,
  platform jsonb not null,
  simulation jsonb not null,
  updated_at timestamptz not null default now()
);
