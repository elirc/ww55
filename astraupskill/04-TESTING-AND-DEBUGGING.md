# Three layers of evidence

The suite uses three kinds of test. Validation tests invoke actual services with malformed inputs and require rejection before runInTransaction. Dependency tests supply distinct transaction repositories and assert that the service uses them for read, write and audit. Repository tests construct the real Prisma adapter with a fake client and inspect the actual where and data arguments sent to updateMany. Each layer catches a different way an apparently correct helper can be disconnected from the application.

The competing-action test synchronizes two reads using a promise barrier. Both calls receive an OPEN snapshot before either writes. The fake conditional write changes its shared state synchronously; the second call observes a mismatch and rejects. The test requires one fulfilled result, one rejected result and one audit. A sequential retry test alone would not establish that the service propagates a stale expected state correctly.

The audit-failure test supplies a rollback-capable fixture. Its transaction runner snapshots the fixture state, restores it when the callback throws, and rethrows the error. This establishes that the service keeps the audit inside the callback and does not swallow its failure. It does not prove PostgreSQL rollback: that requires a disposable database integration run.

When debugging a failed case, first establish which boundary failed. A short resolution note should cause schema rejection rather than reach the concurrency branch. An ANALYST must be forbidden before the transaction. A missing case is 404, an already decided case is 409, and an unexpected provider outage is still 500. Avoid rewriting all failures as conflicts.

After focused tests pass, run the full suite and typecheck. A passing focused test can miss unrelated contract changes in the posting or saved-search services. The production build then checks framework integration. Verification records retain exact commands and explain the absence of a live database race test.

## Source excerpt

From [tests/unit/boundaries.test.ts](../tests/unit/boundaries.test.ts). Use the linked file for its imports and fixture setup.

```ts
  it("allows one of two actions holding the same initial snapshot", async () => {
    const deps = createFakeServiceDeps();
    let status: string = "OPEN";
    let readers = 0;
    let release!: () => void;
    const bothRead = new Promise<void>((resolve) => { release = resolve; });
    deps.moderationCaseRepository.findCaseById = vi.fn(async () => {
      const snapshot = caseRecord();
      readers += 1; if (readers === 2) release();
      await bothRead; return snapshot;
    });
    deps.moderationCaseRepository.resolveCase = vi.fn(async (input) => {
      if (status !== input.expectedCurrentStatus) throw new InvalidStateTransitionError("stale");
      status = input.status;
      return { ...caseRecord(), ...input, id: "case-1", resolutionNotes: input.resolutionNotes, resolvedById: actor.userId, resolvedAt: new Date() };
    });
    const results = await Promise.allSettled([
      resolveModerationCase(actor, "case-1", decision, deps),
      resolveModerationCase(actor, "case-1", { ...decision, status: "DISMISSED" }, deps),
    ]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((x) => x.status === "rejected")).toHaveLength(1);
    expect(deps.auditLogRepository.createAuditLog).toHaveBeenCalledTimes(1);
  });
```


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
