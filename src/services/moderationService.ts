/**
 * What this file does:
 * Owns moderation-case workflow rules and audit logging.
 *
 * What calls it:
 * Moderation API routes under `src/app/api/moderation/.../route.ts`.
 *
 * What it calls:
 * Auth permission guards, moderation repositories, and audit logging through `ServiceDeps`.
 *
 * Junior pitfall:
 * Letting any admin close any case from any state without recording who resolved it and why.
 */

import { requirePermission } from "@/lib/auth/roles";
import { InvalidStateTransitionError, NotFoundError } from "@/lib/http/errors";
import { moderationListQuerySchema, resolveModerationCaseSchema, type ModerationListQuery, type ResolveModerationCaseInput } from "@/lib/validation/moderationSchemas";
import type { ModerationCaseRecord } from "@/repositories/moderationCaseRepository";
import { defaultServiceDeps, type ServiceDeps } from "@/services/serviceDeps";
import type { AuthSession, ModerationCaseListItem, PaginatedResult } from "@/types/domain";

export async function listModerationCases(
  session: AuthSession,
  filters: ModerationListQuery,
  deps: ServiceDeps = defaultServiceDeps
): Promise<PaginatedResult<ModerationCaseListItem>> {
  requirePermission(session, "moderation.read");
  return deps.moderationCaseRepository.listCases(moderationListQuerySchema.parse(filters));
}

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
