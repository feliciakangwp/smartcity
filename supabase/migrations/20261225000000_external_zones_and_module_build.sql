-- PORT NEXUS: external zones and module build status.
--   * zones.kind accepts 'external': systems of other ministries, agencies, banks and providers.
--     An external zone is not a division, so it cannot own or use systems.
--   * system_modules.built (default true): false while a module is not built yet.
-- Row level security is unchanged (public read, admin-only writes).
-- Idempotent: safe to run more than once.

alter table public.zones drop constraint if exists zones_kind_check;
alter table public.zones add constraint zones_kind_check check (kind in ('division', 'shared', 'external'));

alter table public.system_modules add column if not exists built boolean not null default true;
