# Job-board administration dashboard

Next.js, Prisma and TypeScript teaching application for posting review, moderation cases and private saved searches.

## Local setup and checks

Run `npm ci`, `npm run prisma:generate`, `npm test`, `npm run typecheck` and `npm run build`. Unit tests use injected repositories and do not require a database. The full app requires a dedicated local PostgreSQL database configured with `.env.example`. Use `npm run prisma:migrate` and `npm run prisma:seed` only against that intended development database, then `npm run dev`.

Demo role selection is for local learning and does not provide production identity verification.

## Learning material

[Start the moderation course](astraupskill/README.md) for service validation, conditional resolution, transaction boundaries and runnable regressions. [Architecture](docs/architecture/README.md) describes the wider app. [Verification](astraupskill/VERIFICATION.md) records the executed tests and their limits.
