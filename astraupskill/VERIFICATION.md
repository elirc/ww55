# Verification scope and reproduction

The resumed delivery runs the project's complete Vitest suite, TypeScript check and Next production build. Exact terminal command records and their logs are preserved with the delivery evidence. The tests now include service validation, two competing actions sharing an initial snapshot, transaction-scoped repository usage, typed HTTP conflict mapping and production Prisma argument checks. Earlier staged summaries are historical evidence and are not used as proof of the expanded implementation.

Reproduce with npm ci, npm run prisma:generate, npm test, npm run typecheck and npm run build from the project root. Prisma generation creates the client from the checked-in schema; it does not apply a migration or initialize the application database. The unit tests pass fake repositories or fake Prisma clients, so they do not require a live PostgreSQL service. The build verifies route and client compilation without demonstrating an operational deployed database.

The transaction-aware fixture deliberately snapshots its state before invoking the service callback and restores it when the audit fails. That checks error propagation and write grouping. The competing-read fixture makes both calls observe OPEN before either conditional write. That checks the expected-state contract and one-audit behavior. The real repository test then checks that the expected state actually appears in Prisma's where clause. These are complementary proofs at different boundaries, not substitutes for a database concurrency test.

No original database was reset, migrated or seeded by this verification. No external provider was contacted. The project's existing demo session endpoint remains a local teaching mechanism; the course does not claim production authentication. Paged list ordering is deterministic for equal status and timestamp, but separate list/count operations do not guarantee a single concurrent snapshot.

The delivery manifest lists every source, schema, configuration, test, snapshot and learning file that was applied. Generated caches and dependency trees are excluded. Re-run the relevant checks after later edits and update this record rather than assuming the old results still apply to a changed source tree.


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)

## Final recorded checks, September 19, 2026

**20 tests passed.** All commands below completed with exit code zero.

| Command | Result | Evidence |
| --- | --- | --- |
| `npm.cmd test` | Passed | [Record](evidence/resume14-tests-01.json) / [Log](evidence/resume14-tests-01.log) |
| `npm.cmd run typecheck` | Passed | [Record](evidence/resume14-types-01.json) / [Log](evidence/resume14-types-01.log) |
| `npm.cmd run build` | Passed | [Record](evidence/resume14-build-01.json) / [Log](evidence/resume14-build-01.log) |
