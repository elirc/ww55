# Practice the boundaries independently

Exercise 1: add a service test for an IN_REVIEW case resolved by a MODERATOR. Use the fake dependency factory but return a detached case snapshot. Assert that expectedCurrentStatus is IN_REVIEW, resolvedById comes from the session, and the audit records the exact previous and next states. Add a negative version using an ANALYST and prove that no transaction begins. The accepted result must contain the intended case ID, not merely be truthy.

Exercise 2: test the successful Prisma repository branch. Supply updateMany returning count one and findUniqueOrThrow returning a realistic row including posting and company. Verify the update predicate, resolution timestamp and actor. Assert that the returned DTO contains companyName and postingTitle from the included relation. Then return count zero and prove that the reread is never called. This exercise tests the production adapter, not a separate reimplementation of it.

Exercise 3: add saved-search update tests for a name-only patch and a filters-only patch. The name should be trimmed without introducing filters. An empty filters object is an intentional accepted replacement; an entirely empty patch is rejected. A foreign ownerId property must be rejected and no write should occur. For accepted writes, the repository's owner argument must always be session.userId.

For each exercise, explain the service boundary, persistence boundary and response boundary. Record one positive case and the failure that protects a meaningful invariant. Use the existing fixture shapes and imports in boundaries.test.ts. Keep the fixtures independent between tests by constructing a fresh dependency set each time. Do not use clearAllMocks as if it replaced an incorrect mock implementation.

An optional later integration exercise is to repeat the competing-action case against a disposable PostgreSQL schema and observe exactly one terminal audit. Do not run it against an existing project database or describe the mocked race test as already completing this extension.


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
