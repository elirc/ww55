# From HTTP command to transaction repositories

The moderation route resolves the demo session, parses input and calls resolveModerationCase. The service repeats runtime validation so an internal caller cannot bypass the schema merely because TypeScript accepted its declared type. Permission is checked before parsing or reading the case. The service then enters runInTransaction and obtains the current case through the repositories supplied to that callback.

Read src/services/serviceDeps.ts next. It defines the injectable dependency set. Its production implementation uses withRepositoryTransaction from unitOfWork.ts. That function constructs new repositories around the transaction client. The distinction matters: reading through the module's default repository inside an otherwise transactional function still uses the wrong connection. The regression suite passes distinct outer and transaction repository objects to expose this mistake.

moderationCaseRepository.ts owns the conditional updateMany predicate. Its where clause includes both case ID and expected current status. Zero affected rows throws InvalidStateTransitionError, which errorToResponse maps to HTTP 409. A successful write is followed by a reread using the same transaction client, returning a populated record for the audit and response.

The posting and saved-search services already had useful transactional structure. The new work parses their runtime inputs with strict schemas before entering that structure. Saved-search ownership continues to come from session.userId; a client ownerId is rejected as an unknown field. Posting decisions retain their original conditional state update. Both posting and moderation list queries now end their ordering with a stable ID.

Read tests/unit/boundaries.test.ts after these files. It proves correct dependency use, malformed-input rejection, a controlled competing read, and repository query shapes. The existing focused tests remain part of the full suite rather than being replaced by a standalone demonstration.

## Source excerpt

From [src/repositories/unitOfWork.ts](../src/repositories/unitOfWork.ts). Use the linked file for its imports and fixture setup.

```ts
export function createRepositorySet(client: DbClient = prisma) {
  return {
    postingRepository: createPostingRepository(client),
    moderationCaseRepository: createModerationCaseRepository(client),
    savedSearchRepository: createSavedSearchRepository(client),
    auditLogRepository: createAuditLogRepository(client)
  };
}

export type RepositorySet = ReturnType<typeof createRepositorySet>;

export const defaultRepositories = createRepositorySet(prisma);

export async function withRepositoryTransaction<T>(callback: (repositories: RepositorySet) => Promise<T>): Promise<T> {
  // ⚠️ SENIOR NOTE: Passing transaction-scoped repositories prevents services from accidentally mixing transactional and non-transactional clients.
  return prisma.$transaction(async (transactionClient) => callback(createRepositorySet(transactionClient)));
}
```


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
