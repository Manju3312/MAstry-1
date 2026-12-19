# Supabase Migration History

## Important before using the Supabase CLI against production

The live database and the repository have the same application schema, but their historical migration identifiers are not a one-to-one match.

The repository currently keeps the original sequential source files (`0001`–`0016`). The connected Supabase project records many earlier migrations under timestamped versions, and records the recent changes under these remote versions:

| Live version | Live migration name | Repository source |
|---|---|---|
| `20261219140630` | `mastry_017_remove_unused_empty_tables` | `0017_remove_unused_empty_tables.sql` |
| `20261219141314` | `mastry_015_mastry_ai_agents_and_memory` | `0015_mastry_ai_agents_and_memory.sql` |
| `20261219143600` | `mastry_016_ai_tool_logs_and_eval_records` | `0016_ai_tool_logs_and_eval_records.sql` |
| `20261219153647` | `mastry_018_ai_foreign_key_indexes` | `0018_ai_foreign_key_indexes.sql` |

The local filenames are sequential source-history names while the live ledger uses timestamp IDs. This is why a plain `supabase db push` must **not** be run against production until the historical ledger is reconciled and a migration repair/baseline plan is reviewed. Reapplying old non-idempotent policies or schema operations can fail or cause drift.

The newer 0017 cleanup migration checks for table existence, data, and dependencies before dropping anything; 0018 uses `CREATE INDEX IF NOT EXISTS`. The live database already has these changes applied.

## Current live status

- Supabase project: `MAstry` (`ndzzjufygfkmiowinjak`)
- Database: PostgreSQL 17.12
- Application tables in `public`: 76
- Public tables with RLS: 76
- Public tables without a policy: 0

Use a non-production Supabase branch or disposable database to validate a full replay before attempting to normalize production migration history.
