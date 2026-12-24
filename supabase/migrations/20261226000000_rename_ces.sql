-- PORT NEXUS: Customs eServices goes by its acronym CES.
-- Only the seeded record is renamed, and only while it still carries the old acronym.
-- Idempotent: safe to run more than once.
update public.systems
   set acronym = 'CES'
 where id = 'b0000000-0000-4000-8000-000000000001'
   and acronym = 'eServices'
   and not exists (select 1 from public.systems where upper(acronym) = 'CES');
