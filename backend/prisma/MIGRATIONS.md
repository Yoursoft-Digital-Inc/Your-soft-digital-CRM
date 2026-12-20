# Database migrations

`prisma/migrations/0_baseline` creates the whole schema (all 130 tables) from an
empty database. It was generated with:

    npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script

The earlier migrations are kept, unchanged, in `prisma/migrations-archive/`. They
could not build a fresh database (63 tables were only ever created with
`db push`; replay stops at `20260319190000_support_ticket_realtime` because
`SupportTicket` does not exist). New migrations go in `prisma/migrations/` after it, as usual (`0_baseline` sorts first).

## One-time switch for an existing database (production)

The release stops before `prisma migrate deploy` until this is done
(`deployment/check-migration-baseline.cjs`). On the server, in the new release's
`backend/` folder, with production `DATABASE_URL` set and a fresh backup taken:

1. Bring the database level with the baseline, i.e. the schema as of commit
   `f6a5d83d` (later migrations such as `20261220170000_add_scheduled_jobs` then
   run normally). Review the file before running it; it should contain only
   changes from old migrations that were never deployed (for example
   `ClientGroup.type`). Do not run it if it drops anything you need.

       git -C /var/www/zodo-crm show f6a5d83d:backend/prisma/schema.prisma > /tmp/baseline-schema.prisma
       npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel /tmp/baseline-schema.prisma --script > drift.sql
       npx prisma db execute --file drift.sql --schema prisma/schema.prisma

2. Record the baseline as already applied:

       npx prisma migrate resolve --applied 0_baseline

3. Re-run the release. Its `prisma migrate deploy` applies the migrations
   after the baseline. Afterwards this should report no difference:

       npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code

The old rows in `_prisma_migrations` stay; Prisma ignores them.
