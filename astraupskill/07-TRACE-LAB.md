# Follow two competing moderation decisions

Start with one case C in OPEN state. Operator A intends RESOLVED and operator B intends DISMISSED. Both have moderation.resolve permission and valid resolution notes. The HTTP routes establish their sessions and parse their requests. Each service call validates again at its direct boundary, then starts a repository transaction. Pause both traces immediately after reading C as OPEN.

Resume A first. Its repository calls updateMany where id equals C and status equals OPEN. One row matches. The repository writes RESOLVED, the actor, notes and resolvedAt, then rereads the included record. The service writes a MODERATION_CASE_RESOLVED audit with previousStatus OPEN and nextStatus RESOLVED. Both changes remain inside A's transaction callback.

Resume B. Its expected status is still OPEN. The database predicate now matches no row, so the repository throws InvalidStateTransitionError. The service does not catch it and does not write an audit. The transaction aborts, and the HTTP error mapper returns 409. B's UI should refresh before trying another action. Simply repeating the request cannot overwrite A's accepted terminal state.

Now change the scenario: A's audit write fails after its conditional update. Trace the exception through the callback to Prisma's transaction runner. The intended production behavior is rollback of both operations. The local rollback-fixture test proves the callback grouping and exception propagation; it is not a live observation of PostgreSQL. Explain where the real database integration check would be added.

Finally, trace an invalid saved-search patch containing ownerId. The strict service schema rejects it before entering a transaction, so neither the repository nor audit receives the attacker-selected identity. Contrast that with a valid name-only patch, whose repository owner is taken from the established session and whose omitted filters remain omitted. Use this exercise to distinguish authority, validation, concurrency and atomicity rather than calling all four simply a transaction.


## Course navigation

[README](README.md) / [01-CODEBASE-MAP](01-CODEBASE-MAP.md) / [02-CONCEPTS](02-CONCEPTS.md) / [03-WORKED-CHANGE](03-WORKED-CHANGE.md) / [04-TESTING-AND-DEBUGGING](04-TESTING-AND-DEBUGGING.md) / [05-PRACTICE](05-PRACTICE.md) / [06-SOLUTIONS-AND-REVIEW](06-SOLUTIONS-AND-REVIEW.md) / [07-TRACE-LAB](07-TRACE-LAB.md) / [VERIFICATION](VERIFICATION.md)
