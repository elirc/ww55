# Request Lifecycle

Every route body is wrapped in `withApiHandler` (`src/lib/http/withApiHandler.ts:19-28`), whose single `catch` maps errors through `errorToResponse` (`src/lib/http/errors.ts:56-94`). Every route calls `requireSession()` first, then parses input, then calls exactly one service function. Services check the permission first, re-parse their input with the same Zod schema, and run all writes through `deps.runInTransaction` (`src/services/serviceDeps.ts:17-25` → `src/repositories/unitOfWork.ts:35-38`), which hands the callback a repository set bound to the Prisma transaction client.

Request: Load the posting review queue
1. `src/app/api/postings/route.ts:25-32` - `GET` calls `requireSession()`, then `postingListQuerySchema.parse(searchParamsToObject(request.url))`.
2. `src/lib/auth/session.ts:143-152` - `requireSession()` verifies the signed admin cookie.
3. `src/lib/validation/postingSchemas.ts:24-32` - strict query schema: unknown parameters are a `400`; `page` ≥ 1, `pageSize` 1–50 (default 20); empty strings become `undefined`.
4. `src/services/postingService.ts:56-63` - `listPostingQueue()` checks `posting.read` and parses again.
5. `src/repositories/postingRepository.ts:97-121` - `listPostings()` builds one `where` (`:36-50`) and uses it for both `findMany` and `count` in parallel, ordered by status, `submittedAt` desc, then `id` for stable pages (`:108`).
6. Returns `200` with `{ items, page, pageSize, total }`. No transaction: the count and the page can disagree if a posting changes between the two queries.

Request: Flag a posting for moderation
1. `src/app/api/postings/[postingId]/decision/route.ts:30-38` - `POST` calls `requireSession()`, then `postingDecisionSchema.parse(await readJsonBody(request))`; the posting id comes from the path.
2. `src/lib/http/body.ts:17-24` - malformed JSON becomes `400 INVALID_JSON` before Zod runs.
3. `src/lib/validation/postingSchemas.ts:59-70` - the discriminated union requires, for `FLAG`, a `moderationReason` enum and `notes` of 10–1000 characters, and rejects extra keys.
4. `src/services/postingService.ts:91-150` - `decidePosting()` checks `posting.decide` (`:97`), re-parses (`:98`), and opens the transaction (`:100`). **Inside** it:
   - `findPostingById()` reads the current posting (`:101-104`, 404 if missing);
   - `assertPostingDecisionAllowed()` checks the action against the current status (`:106`; table at `:28-35` — only `PENDING_REVIEW` can be flagged);
   - `updatePostingDecision()` updates with `where: { id, status: expectedCurrentStatus }` (`src/repositories/postingRepository.ts:151-175`) and returns `null` if nothing matched, which the service turns into `409` (`postingService.ts:120-124`);
   - `createCase()` opens an `OPEN` moderation case (`:126-134`, repository at `src/repositories/moderationCaseRepository.ts:113-126`);
   - `createAuditLog()` records `POSTING_FLAGGED` with `fromStatus`, `toStatus` and `moderationCaseId` (`:136-146`).
5. Any throw inside the callback rolls back the whole transaction, including the status change and the case.
6. Returns `200` with `{ posting, moderationCase }`.

Request: Resolve a moderation case
1. `src/app/api/moderation/[caseId]/route.ts:30-38` - `PATCH` with `{ status: "RESOLVED" | "DISMISSED", resolutionNotes }` (10–1000 chars, `src/lib/validation/moderationSchemas.ts:26-29`).
2. `src/services/moderationService.ts:31-68` - checks `moderation.resolve`, then in a transaction: load the case (404), require `OPEN` or `IN_REVIEW` (409), `resolveCase()` with the expected status in the `where` (`moderationCaseRepository.ts:128-147`, which throws `409` itself when the count is not 1), audit `MODERATION_CASE_RESOLVED` or `..._DISMISSED`.
3. Returns `200` with `{ moderationCase }`.
4. The posting is **not** touched. A posting flagged into this case stays `FLAGGED` until a reviewer approves or rejects it, and approving or rejecting a `FLAGGED` posting does not close its case. The two state machines are linked only by `postingId`.

Request: Save a private posting filter
1. `src/app/api/saved-searches/route.ts:32-38` - `POST` verifies the session and parses with `createSavedSearchSchema`.
2. `src/lib/validation/savedSearchSchemas.ts:18-30` - name 3–80 chars; `filters` is a strict object of known keys only.
3. `src/services/savedSearchService.ts:31-52` - checks `savedSearch.writeOwn`, then in a transaction creates the row for `session.userId` and audits `SAVED_SEARCH_CREATED`.
4. Returns `201` with `{ savedSearch }`.

Saved searches are only stored; no endpoint runs one. The `moderationStatus` filter key (`savedSearchSchemas.ts:24`) is accepted but has no consumer anywhere in `src/`.

Request: Reject an analyst trying to approve a posting
1. `src/app/api/postings/[postingId]/decision/route.ts` - `requireSession()` accepts the signed analyst cookie and `postingDecisionSchema.parse()` accepts `{"action":"APPROVE"}`.
2. `src/services/postingService.ts:97` - `requirePermission(session, "posting.decide")` throws `ForbiddenError`; no transaction is opened and no row is read.
3. `withApiHandler` maps it to `403 { error: { code: "FORBIDDEN", message } }`.

## Exercises
**Goal:** show that two reviewers cannot both approve the same posting.
**Check:** both read `PENDING_REVIEW`; the second `updateMany` finds no row with that status and returns `null`; the service throws `409` at `postingService.ts:120-124`. This is pinned by `tests/unit/boundaries.test.ts:60`.

**Goal:** list what a moderator must do to fully clear a flagged posting.
**Check:** resolve the case (moderator) **and** have a reviewer or admin approve or reject the posting; no single role but `ADMIN` can do both.
