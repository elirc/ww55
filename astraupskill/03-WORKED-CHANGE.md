# Move the read and guard the write

The earlier staged moderation service read the current case through deps.moderationCaseRepository before entering the transaction. It passed an expected status to the repository, which was a useful start, but the source plan required the actual read to share the transaction boundary. The draft repository also threw a generic Error on a stale update, producing an HTTP 500 instead of a conflict.

The completed service checks permission, parses resolveModerationCaseSchema, enters runInTransaction and reads from its supplied repositories. Missing cases produce NotFoundError. Terminal or unknown states produce InvalidStateTransitionError before a write. The accepted source status becomes expectedCurrentStatus. Only after the conditional update succeeds does the service create the audit, using the persisted result's ID and status.

Runtime parsing was added to posting creation/decision, moderation filters/resolution and saved-search create/update. Their schemas use strictObject so client actor or owner properties cannot be silently accepted. Existing role rules, saved-search ownership and posting transaction behavior were preserved. This is an extension of those boundaries, not a claim that they were previously absent.

Read the production function below and compare it with the original snapshot. Run `npm test -- -t "transaction-scoped repositories"` to see a test deliberately supply different repository sets outside and inside the callback. It should fail if you change the read back to deps. Then run the stale-write repository test: removing expectedCurrentStatus from the where clause should fail its argument assertion.

Do not use those temporary mutations as a replacement for reviewing the code. The tests show particular observable contracts; the production transaction helper must still be inspected to establish that the injected callback is actually backed by Prisma's transaction API.

## Source excerpt

From [src/services/moderationService.ts](../src/services/moderationService.ts). Use the linked file for its imports and fixture setup.

```ts
export async function resolveModerationCase(
  session: AuthSession,
  caseId: string,
  input: ResolveModerationCaseInput,
  deps: ServiceDeps = defaultServiceDeps
): Promise<ModerationCaseRecord> {
  requirePermission(session, "moderation.resolve");

  const parsed = resolveModerationCaseSchema.parse(input);
  return deps.runInTransaction(async (repositories) => {
    const existing = await repositories.moderationCaseRepository.findCaseById(caseId);
    if (!existing) throw new NotFoundError("Moderation case not found");
    if (existing.status !== "OPEN" && existing.status !== "IN_REVIEW") {
      throw new InvalidStateTransitionError(`Moderation case is already ${existing.status}`);
    }
    const resolvedCase = await repositories.moderationCaseRepository.resolveCase({
      caseId,
      expectedCurrentStatus: existing.status as "OPEN" | "IN_REVIEW",
      status: parsed.status,
      resolutionNotes: parsed.resolutionNotes,
      resolvedById: session.userId
    });

    await repositories.auditLogRepository.createAuditLog({
      actorId: session.userId,
      action: parsed.status === "RESOLVED" ? "MODERATION_CASE_RESOLVED" : "MODERATION_CASE_DISMISSED",
      entityType: "ModerationCase",
      entityId: resolvedCase.id,
      metadata: {
        postingId: resolvedCase.postingId,
        previousStatus: existing.status,
        nextStatus: resolvedCase.status
      }
    });

    return resolvedCase;
  });
}
```


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
