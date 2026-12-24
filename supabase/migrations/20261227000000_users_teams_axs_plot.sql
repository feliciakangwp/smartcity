-- PORT NEXUS: users, system teams and a small plot for AXS.
--   * app_users: the people who use Port Nexus, with a role (Admin or Team mate).
--     auth_user_id links a person to their Supabase Auth account once they sign in.
--   * system_team_members: which users are in each system's Project / Product Team.
--   * zone_plots: a small single-house plot beside the Banks plot (Sembawang); AXS moves there.
-- Row level security: names and emails are personal data, so they are NOT publicly readable.
-- Admins read and write everything; a signed-in user reads only their own user row and team rows.
-- Writes are admin-only. Who is an admin is still decided by public.admins (is_admin()).
-- Idempotent: safe to run more than once.

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  email text not null,
  role text not null default 'Team mate' check (role in ('Admin', 'Team mate')),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists app_users_email_key on public.app_users (lower(email));

create table if not exists public.system_team_members (
  system_id uuid not null references public.systems (id) on delete cascade,
  user_id uuid not null references public.app_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (system_id, user_id)
);

drop trigger if exists app_users_updated_at on public.app_users;
create trigger app_users_updated_at before update on public.app_users for each row execute function public.set_updated_at();

alter table public.app_users enable row level security;
alter table public.system_team_members enable row level security;

drop policy if exists app_users_read on public.app_users;
create policy app_users_read on public.app_users for select to authenticated
  using (public.is_admin() or auth_user_id = auth.uid());
drop policy if exists app_users_write on public.app_users;
create policy app_users_write on public.app_users for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists team_members_read on public.system_team_members;
create policy team_members_read on public.system_team_members for select to authenticated
  using (public.is_admin() or exists (select 1 from public.app_users u where u.id = user_id and u.auth_user_id = auth.uid()));
drop policy if exists team_members_write on public.system_team_members;
create policy team_members_write on public.system_team_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Small plot beside Sembawang (map px 246, 132; 24 x 24). Only for a database that already has
-- the seeded plots; on a fresh database seed.sql adds it.
insert into public.zone_plots (id, label, x, z, width, depth, ring)
select '10000000-0000-4000-8000-000000000111', 'Sembawang Annex', -86.4, -108.8, 24, 24, 1
where exists (select 1 from public.zone_plots where id = '10000000-0000-4000-8000-000000000108')
on conflict (id) do nothing;

-- AXS moves to the small plot if it is still on Jurong West and the small plot is free.
update public.zones set plot_id = '10000000-0000-4000-8000-000000000111', updated_at = now()
where id = 'a0000000-0000-4000-8000-000000000010'
  and plot_id = '10000000-0000-4000-8000-000000000107'
  and not exists (select 1 from public.zones z where z.plot_id = '10000000-0000-4000-8000-000000000111' and not z.archived);
