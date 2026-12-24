-- PORT NEXUS: mark data flows whose interface is not built yet.
--   * system_data_inputs.built / system_data_outputs.built (default true)
--   * data_flow_tally gains a `built` column: false when every row of the pair is not built
-- Row level security is unchanged (public read, admin-only writes).
-- Idempotent: safe to run more than once.

alter table public.system_data_inputs add column if not exists built boolean not null default true;
alter table public.system_data_outputs add column if not exists built boolean not null default true;

-- A new column is added at the end, so the view can be replaced in place.
create or replace view public.data_flow_tally with (security_invoker = true) as
with inputs as (
  select i.from_system_id as from_id, i.system_id as to_id, array_agg(i.data order by i.data) as items, bool_or(i.built) as built
    from public.system_data_inputs i group by 1, 2
), outputs as (
  select o.system_id as from_id, o.to_system_id as to_id, array_agg(o.data order by o.data) as items, bool_or(o.built) as built
    from public.system_data_outputs o group by 1, 2
)
select coalesce(i.from_id, o.from_id) as from_system_id,
       coalesce(i.to_id, o.to_id) as to_system_id,
       case when o.from_id is null then 'missing-output'
            when i.from_id is null then 'missing-input'
            else 'ok' end as status,
       coalesce(i.items, '{}') as input_data,
       coalesce(o.items, '{}') as output_data,
       coalesce(i.built, false) or coalesce(o.built, false) as built
  from inputs i
  full join outputs o on o.from_id = i.from_id and o.to_id = i.to_id
  join public.systems sf on sf.id = coalesce(i.from_id, o.from_id) and not sf.archived
  join public.systems st on st.id = coalesce(i.to_id, o.to_id) and not st.archived;
