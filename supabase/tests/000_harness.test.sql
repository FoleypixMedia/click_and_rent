-- Connectivity check for the SQL test runner.
-- Runs first (alphabetical order) and proves the connection and transaction
-- wrapper work before the real suites execute.

begin;

do $$
begin
  if current_database() is null then
    raise exception 'connected to no database';
  end if;
end $$;

rollback;
