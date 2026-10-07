# Code Review Findings

Review date: 2026-04-20

Scope reviewed: `src/**`, `prisma/**`, `tests/**`, root config, and current `package.json` / `package-lock.json` state.

Verification attempted:
- `npm run typecheck` failed because `tsc` is not installed: `'tsc' is not recognized as an internal or external command`.
- `npm test` failed because `vitest` is not installed: `'vitest' is not recognized as an internal or external command`.

## Findings

### Critical - Auth can be forged from the browser

Where:
- `src/lib/auth/session.ts:20` reads `x-user-id` directly from the request.
- `src/lib/auth/session.ts:21` reads `x-user-role` directly from the request.
- `src/hooks/apiClient.ts:42` and `src/hooks/apiClient.ts:43` send those headers from the browser.

Why this matters:
Any client that can call the API can set `x-user-role: ADMIN` and bypass the intended RBAC model. The permission matrix in `src/lib/auth/roles.ts:18` is clean, but it is only as trustworthy as the session source.

Suggestion:
Replace header-derived identity with a server-verified session boundary. For example, use signed cookies/JWTs validated in `src/lib/auth/session.ts`, then load the user role from the database or a trusted auth provider. Keep `requirePermission()` in `src/lib/auth/roles.ts:38`, but never accept the role from client-controlled headers.

### High - The project cannot currently run typecheck or tests

Where:
- `package.json:9` defines `typecheck` as `tsc --noEmit`.
- `package.json:10` defines `test` as `vitest run`.
- `package.json:19` has runtime dependencies but no `devDependencies`.

Why this matters:
The codebase includes TypeScript, Vitest tests, Tailwind config, Prisma scripts, and `tsx` seed execution, but the tools are not installed. This blocks reliable review and makes CI impossible in its current state.

Suggestion:
Install and commit dev dependencies: `typescript`, `vitest`, `tsx`, `prisma`, `tailwindcss`, `postcss`, `autoprefixer`, `@types/node`, `@types/react`, and `@types/react-dom`. Then rerun `npm run typecheck` and `npm test`.

### High - Required architecture and learning docs are missing

Where:
- `docs/architecture/` exists but contains no required files.
- `docs/learning/` exists but only this review file exists after review.

Why this matters:
The original project requirements call for code-anchored architecture and learning docs. Those docs are part of the deliverable, not optional commentary. Without them, the project does not satisfy the teaching requirement.

Suggestion:
Add the required files: `docs/architecture/README.md`, `domain-model.md`, `auth-and-permissions.md`, `request-lifecycle.md`, plus the required `docs/learning/*.md` files. Anchor every claim to actual files such as `src/services/postingService.ts`, `src/repositories/postingRepository.ts`, and `src/app/api/postings/route.ts`.

### High - Posting decisions have a race condition

Where:
- `src/services/postingService.ts:98` reads the current posting before the transaction.
- `src/services/postingService.ts:103` validates the transition before the transaction.
- `src/services/postingService.ts:105` starts the transaction after the state check.
- `src/repositories/postingRepository.ts:148` updates by `id` only, without checking the previous status.

Why this matters:
Two reviewers can approve/reject/flag the same posting at the same time. Both requests can read `PENDING_REVIEW`, both can pass `assertPostingDecisionAllowed()`, and the later write can overwrite the earlier decision while creating misleading audit logs.

Suggestion:
Move the read and transition check inside the transaction, then make the update conditional on both `id` and the expected current `status`. Another good option is an optimistic-lock field such as `version` or a `reviewedAt: null` predicate for first-decision workflows.

### Medium - Malformed JSON request bodies return 500 instead of 400

Where:
- `src/app/api/postings/route.ts:35`
- `src/app/api/postings/[postingId]/decision/route.ts:31`
- `src/app/api/moderation/[caseId]/route.ts:31`
- `src/app/api/saved-searches/route.ts:33`
- `src/app/api/saved-searches/[searchId]/route.ts:31`
- `src/lib/http/errors.ts:80` maps unknown errors to 500.

Why this matters:
`request.json()` throws a `SyntaxError` for invalid JSON before Zod runs. The current `withApiHandler()` catches it as an unknown error and returns a generic 500, which misclassifies a client input problem as a server failure.

Suggestion:
Add a shared `parseJsonBody()` helper under `src/lib/http/` that catches JSON parse failures and throws an `AppError` with status 400. Use that helper before every Zod `.parse()`.

### Medium - Reviewer decision reasons are hardcoded in the UI

Where:
- `src/components/dashboard/PostingQueue.tsx:115` hardcodes the approval reason.
- `src/components/dashboard/PostingQueue.tsx:129` hardcodes the rejection reason.
- `src/components/dashboard/PostingQueue.tsx:147` hardcodes the flag notes.

Why this matters:
The backend correctly requires meaningful rejection and flag notes in `src/lib/validation/postingSchemas.ts`, but the UI bypasses reviewer intent by sending canned explanations. That weakens audit quality and employer support workflows.

Suggestion:
Add a small decision form or modal that collects a reviewer-entered reason for rejection and flagging. Keep approval optional, but still allow an optional note.

### Medium - Saved-search update re-reads by id only after an owner-scoped write

Where:
- `src/repositories/savedSearchRepository.ts:81` performs an owner-scoped `updateMany`.
- `src/repositories/savedSearchRepository.ts:96` re-reads with `findUniqueOrThrow({ where: { id: searchId } })`.

Why this matters:
The current code is mostly safe because `updateMany` returns zero if the owner does not match. Still, re-reading by id only weakens the local pattern and makes future changes, such as ownership transfer, soft deletion, or tenant scoping, easier to get wrong.

Suggestion:
Use `findFirst({ where: { id: searchId, ownerId } })` after the update, or wrap the update and scoped read in one repository helper that never drops the ownership predicate.

### Low - Seed error handling disconnects twice on failure

Where:
- `prisma/seed.ts:149` disconnects in `finally`.
- `prisma/seed.ts:154` disconnects again in `catch`.

Why this matters:
Double disconnect is usually harmless, but it makes error flow harder to reason about and can hide the original failure if cleanup ever throws.

Suggestion:
Use `main().catch(...).finally(...)`, and keep exactly one `$disconnect()` call in `finally`.

## Strengths

- The service/repository split is clear: `src/services/postingService.ts` owns workflow rules, while `src/repositories/postingRepository.ts` owns Prisma query shapes.
- RBAC rules are centralized in `src/lib/auth/roles.ts`, which is the right direction once the session source is hardened.
- Zod schemas in `src/lib/validation/*.ts` are explicit and close to the API boundary.
- Saved searches are designed around owner scoping in `src/services/savedSearchService.ts:28` and `src/repositories/savedSearchRepository.ts:47`.
- Tests are aimed at valuable risks: protected write access, bad validation input, invalid state transitions, and owner-scoped data isolation.

## Suggested Next Pass

1. Fix package/dev dependency state and rerun typecheck/tests.
2. Replace header-based auth with a trusted server session.
3. Make posting decisions status-conditional inside the transaction.
4. Add malformed JSON handling.
5. Complete the required architecture and learning docs.
6. Improve decision UI so reviewers provide real rejection and flagging context.

## Status in the current code (re-checked against this clone)

The review above is dated 2026-04-20 and describes an earlier state of the code; its line numbers no longer match. Re-reading the current source gives this status:

| Finding | Status now | Evidence |
|---|---|---|
| Critical - auth forged from headers | **Fixed, but replaced by a new gap.** No `x-user-*` header is read anywhere in `src/`; identity comes from an HMAC-signed cookie (`src/lib/auth/session.ts:62-94`, `:143-152`). However `POST /api/session` mints that cookie for any requested role without a credential (`src/app/api/session/route.ts:34-50`), and the signing secret falls back to a constant (`session.ts:32`). |
| High - typecheck/tests cannot run | Fixed: `package.json` now has a `devDependencies` block alongside the `typecheck` and `test` scripts. |
| High - docs missing | Fixed: `docs/architecture/` and `docs/learning/` contain the required files. |
| High - posting decision race | Fixed: the read and transition check moved inside `runInTransaction` (`src/services/postingService.ts:100-106`) and the update is conditional on the expected status (`src/repositories/postingRepository.ts:151-167`); a lost race returns `409`. Moderation-case resolution uses the same pattern (`src/repositories/moderationCaseRepository.ts:128-140`). |
| Medium - malformed JSON returns 500 | Fixed: `readJsonBody()` throws `AppError(400, "INVALID_JSON")` (`src/lib/http/body.ts:17-24`) and every body-reading route uses it. |
| Medium - hard-coded decision reasons in the UI | **Still present**: approve, reject and flag buttons send canned text (`src/components/dashboard/PostingQueue.tsx:117`, `:130`, `:146-147`). |
| Medium - saved-search re-read by id only | Fixed: the post-update read is `findFirstOrThrow({ where: { id, ownerId } })` (`src/repositories/savedSearchRepository.ts:96-100`). |
| Low - seed double disconnect | Fixed: one `$disconnect()` in `.finally` (`prisma/seed.ts:148-155`). |

## Additional findings from the re-check

- **High - unauthenticated role minting.** See the first row above. Any caller can become `ADMIN` with one request.
- **Medium - signed cookies never expire server-side.** The payload has no `exp` (`src/lib/auth/session.ts:96-106`); `Max-Age=28800` (`:115`) is advisory to the browser only. The cookie's user id is never checked against the `User` table.
- **Medium - posting and moderation-case lifecycles are not linked.** Resolving a case leaves the posting `FLAGGED` (`src/services/moderationService.ts:40-67` writes only the case and the audit), and approving or rejecting a `FLAGGED` posting leaves its case `OPEN` (`src/services/postingService.ts:126-134` only creates cases on `FLAG`).
- **Low - an unknown `companyId` becomes a 500.** `createPostingSchema` checks only that it is a UUID (`src/lib/validation/postingSchemas.ts:36`); the foreign-key failure from Prisma is an unknown error mapped to the generic 500 (`src/lib/http/errors.ts:83-93`).
- **Low - unused surface.** `audit.read` (`src/lib/auth/roles.ts:27`) and the saved-search `moderationStatus` filter (`src/lib/validation/savedSearchSchemas.ts:24`) have no consumers.
- **Low - the repository raises an HTTP-flavoured error.** `resolveCase()` throws `InvalidStateTransitionError` itself (`src/repositories/moderationCaseRepository.ts:138-140`), while `updatePostingDecision()` returns `null` and lets the service decide. Pick one convention.
