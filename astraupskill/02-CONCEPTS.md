# Why validation and conditional writes both matter

A transaction and a state predicate solve different problems. A transaction groups the accepted row mutation and its audit so an exception can abort the unit of work. A conditional predicate rejects a decision whose expected state has already changed. Reading OPEN earlier and then updating only by ID allows a later request to overwrite RESOLVED even if each request uses a transaction. The predicate must reach the database write.

The service accepts only OPEN or IN_REVIEW as sources for resolution. It then passes that observed state into the repository. If another command wins first, updateMany returns a count other than one. A typed state-transition error carries conflict semantics to the HTTP boundary. A generic Error would become 500 and misleadingly present a normal stale-request outcome as an unexpected server failure.

Type annotations disappear at runtime. Parsing at the service boundary protects direct callers and future transports as well as today's route. Strict objects reject unrecognized fields rather than silently discarding them. The parsed result is used for writes, preserving trimmed strings and validated enums. A discriminated posting decision also prevents moderation-only fields from appearing in an approval command.

Ownership remains server-derived. Saved-search create and update use the session user ID even when repositories are injected. Partial updates retain omitted properties, and an empty patch is rejected by the existing refinement. Validation must not manufacture a filters object when the caller only changes a name.

Finally, deterministic ordering makes page boundaries reproducible when status and timestamp tie. Adding ID as the last sort key improves this property without claiming a snapshot across concurrent list/count reads. The application still needs a separate policy if it must show a perfectly consistent paginated snapshot during concurrent insertion.

## Source excerpt

From [src/repositories/moderationCaseRepository.ts](../src/repositories/moderationCaseRepository.ts). Use the linked file for its imports and fixture setup.

```ts
    async resolveCase(input) {
      const updated = await client.moderationCase.updateMany({
        where: { id: input.caseId, status: input.expectedCurrentStatus },
        data: {
          status: input.status,
          resolutionNotes: input.resolutionNotes,
          resolvedById: input.resolvedById,
          resolvedAt: new Date()
        }
      });
      if (updated.count !== 1) {
        throw new InvalidStateTransitionError("Moderation case changed before resolution.");
      }
      const row = await client.moderationCase.findUniqueOrThrow({
        where: { id: input.caseId },
        include: moderationInclude
      });

      return toRecord(row);
    }
  };
}
```


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
