# Seed data for the local Supabase stack (`supabase db reset`).

# The local stack starts empty. Profile rows are created by the auth-user
# trigger, so seeding a user here would also seed a profile. Fixtures for
# integration tests live in `src/test/fixtures.ts` instead, because they must
# run against whichever test project the suite is pointed at.
#
# This file is intentionally a no-op so `config.jsonc`'s `seed.sql_paths`
# always resolves.
