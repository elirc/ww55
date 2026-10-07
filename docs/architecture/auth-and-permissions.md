# Auth And Permissions

## Session Flow

- Session cookies are created in `src/app/api/session/route.ts` inside the `POST` handler (`:34-50`). The body is `{ role }`, validated against the four demo roles (`:23-25`).
- The browser cannot choose its own user id or email: the route maps the requested role through `getDemoSessionForRole()` (`src/lib/auth/demoUsers.ts:44-46`) to one of four fixed sessions whose ids match `prisma/seed.ts` (`demoUsers.ts:18-39`). It **can** choose the role, and the endpoint has no authentication, so this is a role picker, not a login.
- The cookie value is `base64url(JSON payload) + "." + HMAC-SHA256(payload)` (`src/lib/auth/session.ts:96-106`, signing at `:42-44`). `createSessionCookieHeader()` (`:108-119`) sets `HttpOnly`, `SameSite=Lax`, `Max-Age=28800`, and `Secure` only in production.
- Every protected route calls `requireSession()` (`:143-152`) first. It parses the `Cookie` header by hand (`:46-60`), recomputes the signature, compares with `timingSafeEqual` after a length check (`:72-78`), parses the JSON and requires a known role (`:80-93`). Any failure throws `UnauthorizedError` → `401`.
- `GET /api/session` returns the current session or `null` and the role list (`route.ts:27-32`); `DELETE` clears the cookie (`:52-64`).

What the signature does and does not guarantee:

- It prevents editing the payload without the secret. The secret falls back to `"local-demo-session-secret"` when `AUTH_SESSION_SECRET` is unset (`session.ts:32`).
- There is no `exp` or issued-at inside the payload. Server-side, a cookie never expires and cannot be revoked short of rotating the secret.
- The user id inside the cookie is never looked up in the database; a deleted user's cookie keeps working.

## Role Checks

- Permission definitions live in `rolePermissions` (`src/lib/auth/roles.ts:18-32`); `requirePermission()` (`:38-43`) throws `ForbiddenError` → `403`.
- Routes do **not** check permissions. Services do, as their first statement, before parsing or reading data:
  - `src/services/postingService.ts` checks `posting.read` (`:61`), `posting.create` (`:70`), `posting.decide` (`:97`).
  - `src/services/moderationService.ts` checks `moderation.read` (`:27`) and `moderation.resolve` (`:37`).
  - `src/services/savedSearchService.ts` checks `savedSearch.readOwn` (`:25`) and `savedSearch.writeOwn` (`:36`, `:60`, `:86`).

## Role Matrix

| Permission | ADMIN | REVIEWER | MODERATOR | ANALYST |
|---|---|---|---|---|
| `posting.read` | yes | yes | yes | yes |
| `posting.create` | yes | yes | — | — |
| `posting.decide` (approve / reject / flag) | yes | yes | — | — |
| `moderation.read` | yes | yes | yes | yes |
| `moderation.resolve` | yes | — | yes | — |
| `savedSearch.readOwn`, `savedSearch.writeOwn` | yes | yes | yes | yes |
| `audit.read` | yes | — | — | — |

`audit.read` is defined but no route or service checks it, and there is no audit-log read endpoint.

## Where Rejection Happens

| Failure | Thrown at | Status |
|---|---|---|
| missing, unsigned or tampered cookie | `requireSession()` (`session.ts:147-149`) | 401 `UNAUTHORIZED` |
| malformed JSON body | `readJsonBody()` (`src/lib/http/body.ts:20-23`) | 400 `INVALID_JSON` |
| schema failure | route or service `.parse()`; mapped at `src/lib/http/errors.ts:57-68` | 400 `VALIDATION_ERROR` |
| wrong role | `requirePermission()` (`roles.ts:40-42`) | 403 `FORBIDDEN` |
| stale state / terminal case | `InvalidStateTransitionError` (`errors.ts:46-50`) | 409 |
| anything else | logged with `console.error`, generic body (`errors.ts:83-93`) | 500 |

Note the ordering consequence: routes parse the body **before** the service checks the role, so an `ANALYST` sending an invalid decision body gets `400`, not `403`. Only a well-formed body reaches `requirePermission`.

## Data Ownership Boundaries

- Saved-search ownership is enforced in two places: `savedSearchService` always passes `session.userId` (`src/services/savedSearchService.ts:28`, `:40`, `:64`, `:89`), and `src/repositories/savedSearchRepository.ts` scopes list, update, delete and the post-update re-read by `ownerId` (`:80-100` for update).
- Posting and moderation data are platform-wide admin data, so they use RBAC rather than owner scoping. Any `ANALYST` can read every moderation case, including reviewer notes.

## Multi-Tenancy Status

Multi-tenancy is not implemented. This is a single-platform admin dashboard, not an org-isolated SaaS surface. To add it: put `tenantId` on `Company`, `JobPosting`, `ModerationCase`, `SavedSearch` and `AuditLog` in `prisma/schema.prisma`; carry it in `AuthSession` (`src/types/domain.ts`) and the signed payload; and add it to every repository `where`. The repository-set factory (`src/repositories/unitOfWork.ts:22-29`) is the natural place to bind a tenant to all repositories at once.

## Exercises

**Goal:** become an admin from a terminal.
**Check:** one `POST /api/session` with `{"role":"ADMIN"}`; you can quote `route.ts:34-50` and explain why nothing stops it.

**Goal:** forge a cookie without calling the API.
**Check:** you describe signing `base64url({"userId":"x","role":"ADMIN"})` with the fallback secret from `session.ts:32`, and state the one environment variable that defeats it.

**Goal:** predict `POST /api/postings/:id/decision` as ANALYST with body `{"action":"REJECT"}`.
**Check:** `400 VALIDATION_ERROR` (missing `reason`), because the route's `postingDecisionSchema.parse` runs before `decidePosting` calls `requirePermission`.
