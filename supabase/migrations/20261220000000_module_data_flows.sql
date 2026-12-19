-- Port Nexus: modules carry data.
--   * system_modules.description            what the module does (optional)
--   * system_data_inputs.module_id           module of this system that receives the data (optional)
--   * system_data_inputs.from_module_id      module of the sending system (optional)
--   * system_data_outputs.module_id          module of this system that sends the data (optional)
--   * system_data_outputs.to_module_id       module of the receiving system (optional)
--   * system_module_flows                    data passed between modules of the same system
-- The data_flow_tally view is unchanged: the tally is checked per pair of systems.
-- Idempotent: safe to run more than once.

alter table public.system_modules add column if not exists description text;

alter table public.system_data_inputs add column if not exists module_id uuid references public.system_modules (id) on delete set null;
alter table public.system_data_inputs add column if not exists from_module_id uuid references public.system_modules (id) on delete set null;
alter table public.system_data_outputs add column if not exists module_id uuid references public.system_modules (id) on delete set null;
alter table public.system_data_outputs add column if not exists to_module_id uuid references public.system_modules (id) on delete set null;

create table if not exists public.system_module_flows (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems (id) on delete cascade,
  data text not null check (length(trim(data)) > 0),
  from_module_id uuid not null references public.system_modules (id) on delete cascade,
  to_module_id uuid not null references public.system_modules (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_module_id <> to_module_id)
);
create index if not exists system_module_flows_system_idx on public.system_module_flows (system_id);

-- A module named on a row must belong to the system that row says it belongs to.
create or replace function public.assert_module_of(mid uuid, sid uuid) returns void
language plpgsql as $$
begin
  if mid is not null and not exists (select 1 from public.system_modules m where m.id = mid and m.system_id = sid) then
    raise exception 'Module % is not a module of system %', mid, sid using errcode = '23514';
  end if;
end $$;

create or replace function public.check_data_input_modules() returns trigger
language plpgsql as $$
begin
  perform public.assert_module_of(new.module_id, new.system_id);
  perform public.assert_module_of(new.from_module_id, new.from_system_id);
  return new;
end $$;
drop trigger if exists data_input_modules on public.system_data_inputs;
create trigger data_input_modules before insert or update on public.system_data_inputs
  for each row execute function public.check_data_input_modules();

create or replace function public.check_data_output_modules() returns trigger
language plpgsql as $$
begin
  perform public.assert_module_of(new.module_id, new.system_id);
  perform public.assert_module_of(new.to_module_id, new.to_system_id);
  return new;
end $$;
drop trigger if exists data_output_modules on public.system_data_outputs;
create trigger data_output_modules before insert or update on public.system_data_outputs
  for each row execute function public.check_data_output_modules();

create or replace function public.check_module_flow_modules() returns trigger
language plpgsql as $$
begin
  perform public.assert_module_of(new.from_module_id, new.system_id);
  perform public.assert_module_of(new.to_module_id, new.system_id);
  return new;
end $$;
drop trigger if exists module_flow_modules on public.system_module_flows;
create trigger module_flow_modules before insert or update on public.system_module_flows
  for each row execute function public.check_module_flow_modules();

-- Timestamps, audit, row level security (public read, admin-only writes)
drop trigger if exists system_module_flows_updated_at on public.system_module_flows;
create trigger system_module_flows_updated_at before update on public.system_module_flows for each row execute function public.set_updated_at();
drop trigger if exists system_module_flows_audit on public.system_module_flows;
create trigger system_module_flows_audit after insert or update or delete on public.system_module_flows for each row execute function public.write_audit_log();
alter table public.system_module_flows enable row level security;

drop policy if exists system_module_flows_read on public.system_module_flows;
create policy system_module_flows_read on public.system_module_flows for select using (
  exists (select 1 from public.systems s where s.id = system_id and not s.archived) or public.is_admin());
drop policy if exists system_module_flows_admin_insert on public.system_module_flows;
drop policy if exists system_module_flows_admin_update on public.system_module_flows;
drop policy if exists system_module_flows_admin_delete on public.system_module_flows;
create policy system_module_flows_admin_insert on public.system_module_flows for insert to authenticated with check (public.is_admin());
create policy system_module_flows_admin_update on public.system_module_flows for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy system_module_flows_admin_delete on public.system_module_flows for delete to authenticated using (public.is_admin());
