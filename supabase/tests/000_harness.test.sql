-- Connectivity and schema check for the SQL test runner.
-- Runs first (alphabetical order) and proves the connection works and the
-- migrations have been applied before the real suites execute.

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles is missing: push the migrations first';
  end if;
end $$;
