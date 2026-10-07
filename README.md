# Job-board administration dashboard

Next.js, Prisma and TypeScript teaching application for posting review, moderation cases and private saved searches. Four admin roles (`ADMIN`, `REVIEWER`, `MODERATOR`, `ANALYST`, permissions in `src/lib/auth/roles.ts:18-32`) review job postings submitted for companies, flag suspicious ones into moderation cases, resolve those cases, and keep private saved filters.

## Local setup and checks

Run `npm ci`, `npm run prisma:generate`, `npm test`, `npm run typecheck` and `npm run build`. Unit tests use injected repositories and do not require a database: every service function takes an optional `deps` argument that defaults to the Prisma-backed set (`src/services/serviceDeps.ts:17-25`), and `tests/unit/fakeServiceDeps.ts` supplies in-memory fakes. The full app requires a dedicated local PostgreSQL database configured with `.env.example`. Use `npm run prisma:migrate` and `npm run prisma:seed` only against that intended development database, then `npm run dev`.

## How a request is handled

```
route.ts (src/app/api/**)
  withApiHandler            src/lib/http/withApiHandler.ts:19-28   one try/catch → errorToResponse
  requireSession(request)   src/lib/auth/session.ts:143-152        HMAC-signed cookie → AuthSession (401)
  readJsonBody + schema     src/lib/http/body.ts:17-24             invalid JSON → 400 INVALID_JSON; Zod → 400
  service(session, input)   src/services/*.ts                      requirePermission (403), re-parse, transaction
    deps.runInTransaction   src/repositories/unitOfWork.ts:35-38   transaction-scoped repository set
      conditional updateMany on expected status → null/throw → 409 INVALID_STATE_TRANSITION
```

## Identity: read this before deploying anything

Demo role selection is for local learning and does not provide production identity verification. Concretely:

- `POST /api/session` with `{"role":"ADMIN"}` issues a signed admin cookie to **any caller**, with no credential (`src/app/api/session/route.ts:34-50`).
- If `AUTH_SESSION_SECRET` is unset, cookies are signed with the hard-coded fallback `"local-demo-session-secret"` (`src/lib/auth/session.ts:32`), so anyone who reads this repository can forge a cookie for any user id and role.
- The signed payload has no expiry; `Max-Age=28800` (`session.ts:115`) only tells the browser when to discard it. A copied cookie value stays valid until the secret changes.

## Learning material

[Start the moderation course](astraupskill/README.md) for service validation, conditional resolution, transaction boundaries and runnable regressions. [Architecture](docs/architecture/README.md) describes the wider app. [Verification](astraupskill/VERIFICATION.md) records the executed tests and their limits. [Code review findings](docs/learning/code-review-findings.md) is an earlier review with a status note showing which findings this clone has since fixed.
