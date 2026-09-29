# Job-board moderation: one terminal decision

This course studies a small administrative job board built with Next.js, Prisma and TypeScript. Its central change is a moderation workflow in which two operators cannot both close the same case and write contradictory terminal audits. The associated improvements make service-level input validation explicit and keep paged lists deterministic when timestamps tie. You will read the real service, repository and tests before proposing another workflow command.

Prerequisites are async functions, object types, HTTP methods and basic relational tables. A case is OPEN or IN_REVIEW before resolution and RESOLVED or DISMISSED afterwards. A conditional write updates a row only while its expected state still matches. A unit of work supplies repositories sharing one transaction client. An audit is a retained record of the accepted command, not an independent best-effort logging message. These terms appear in moderationService.ts, moderationCaseRepository.ts and unitOfWork.ts.

Install using `npm ci` in the project root, generate the Prisma client with `npm run prisma:generate`, then run `npm test`, `npm run typecheck` and `npm run build`. The unit suite does not require a database. Running the full application requires your own local PostgreSQL setup as described in the root documentation. The verification in this course does not initialize or reset an existing database.

Read chapters 01 through 04, do the exercises before reading their solutions, then explain the competing-request trace in chapter 07 aloud. The tests distinguish orchestration with fakes from actual Prisma query arguments. Neither is presented as a live PostgreSQL concurrency run. The signed demo-session mechanism is retained for learning; requesting a role from a demo endpoint does not establish a production identity system. Treat deployment authentication, database provisioning and operational monitoring as separate work, not hidden guarantees of this change.


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
