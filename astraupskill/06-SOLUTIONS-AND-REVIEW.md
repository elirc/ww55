# Solutions and a review checklist

For exercise 1, create an actor with role MODERATOR and a fresh case record with status IN_REVIEW. Configure the transaction repository to return that record and its resolution method to return the resulting terminal record. The service must use the transaction-scoped read. Its write includes expectedCurrentStatus IN_REVIEW and the server actor ID. The audit metadata contains previousStatus IN_REVIEW and nextStatus RESOLVED. Switch to ANALYST for the denied case and assert runInTransaction was not called.

For exercise 2, use createModerationCaseRepository with a DbClient-shaped mock. The returned row must include posting.id, posting.title and posting.company.name because toRecord reads those fields. A count-one result followed by that row establishes successful mapping. A count-zero result must throw InvalidStateTransitionError and skip findUniqueOrThrow. Pass the caught error through errorToResponse to verify 409. Never change a mock to return a row missing a required relation and then weaken toRecord to accommodate the incomplete fixture.

For exercise 3, call updateSavedSearch with only name and expect exactly that parsed property in updateOwned's third argument. The existing name-only regression is reproduced below. For filters-only input, assert the name key is absent. Empty filters are accepted because the schema permits all filter fields to be omitted; the outer refinement still requires at least one provided patch property. An ownerId key is rejected by strictObject before the repository sees it.

Review any solution for accidental weak assertions. Check that positive results are nonempty, error tests reach their intended branch, and snapshots are detached from mutable state. Verify that the owner originates from the actor and that writes and audits share a transaction repository set. A helper that merely returns a constant conflict can satisfy a negative assertion, so preserve a positive path alongside every failure case. Keep database-specific concurrency claims limited to the evidence actually executed.

## Source excerpt

From [tests/unit/boundaries.test.ts](../tests/unit/boundaries.test.ts). Use the linked file for its imports and fixture setup.

```ts
  it("preserves omitted saved-search fields and trims provided names", async () => {
    const deps = createFakeServiceDeps();
    deps.savedSearchRepository.updateOwned = vi.fn().mockResolvedValue({ id: "s", name: "Renamed" });
    await updateSavedSearch(actor, "s", { name: " Renamed " }, deps);
    expect(deps.savedSearchRepository.updateOwned).toHaveBeenCalledWith("s", actor.userId, { name: "Renamed" });
  });
});
```


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
