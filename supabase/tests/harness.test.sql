-- Smoke test for the SQL test harness (`supabase test db`, which provides pgTAP).
-- Real RLS tests for `public.profiles` land with the profiles schema ticket.
begin;

select plan(1);

select ok(true, 'pgTAP is wired up for database tests');

select * from finish();

rollback;
