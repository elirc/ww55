import { describe, expect, it, vi } from "vitest";
import { InvalidStateTransitionError, NotFoundError } from "@/lib/http/errors";
import { resolveModerationCase } from "@/services/moderationService";
import type { AuthSession } from "@/types/domain";
import type { ModerationCaseRecord } from "@/repositories/moderationCaseRepository";
import { createFakeServiceDeps } from "./fakeServiceDeps";

const session: AuthSession = { userId: "00000000-0000-0000-0000-000000000001", role: "ADMIN" };
const makeCase = (status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "DISMISSED"): ModerationCaseRecord => ({
  id: "case-1", postingId: "posting-1", postingTitle: "Role", companyName: "Company",
  reason: "SPAM", status, notes: null, createdAt: new Date(), assignedToId: null,
  resolutionNotes: null, resolvedById: null, resolvedAt: null
});

describe("moderation resolution concurrency contract", () => {
  it("allows one terminal decision and emits one audit with exact transition metadata", async () => {
    const deps = createFakeServiceDeps();
    let current = makeCase("OPEN");
    deps.moderationCaseRepository.findCaseById = vi.fn(async () => current);
    deps.moderationCaseRepository.resolveCase = vi.fn(async (input) => {
      if (current.status !== input.expectedCurrentStatus) throw new InvalidStateTransitionError("stale case");
      current = { ...current, status: input.status, resolutionNotes: input.resolutionNotes, resolvedById: input.resolvedById };
      return current;
    });

    await resolveModerationCase(session, current.id, { status: "RESOLVED", resolutionNotes: "Evidence reviewed and approved." }, deps);
    await expect(resolveModerationCase(session, current.id, { status: "DISMISSED", resolutionNotes: "Second decision must fail." }, deps)).rejects.toBeInstanceOf(InvalidStateTransitionError);
    expect(deps.moderationCaseRepository.resolveCase).toHaveBeenCalledTimes(1);
    expect(deps.auditLogRepository.createAuditLog).toHaveBeenCalledTimes(1);
    expect(deps.auditLogRepository.createAuditLog).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ previousStatus: "OPEN", nextStatus: "RESOLVED" }) }));
  });

  it("rejects missing and terminal cases without writes or audits", async () => {
    const deps = createFakeServiceDeps();
    deps.moderationCaseRepository.findCaseById = vi.fn(async () => null);
    await expect(resolveModerationCase(session, "missing", { status: "RESOLVED", resolutionNotes: "Missing case should fail." }, deps)).rejects.toBeInstanceOf(NotFoundError);
    deps.moderationCaseRepository.findCaseById = vi.fn(async () => makeCase("DISMISSED"));
    await expect(resolveModerationCase(session, "case-1", { status: "RESOLVED", resolutionNotes: "Terminal case should fail." }, deps)).rejects.toBeInstanceOf(InvalidStateTransitionError);
    expect(deps.moderationCaseRepository.resolveCase).not.toHaveBeenCalled();
    expect(deps.auditLogRepository.createAuditLog).not.toHaveBeenCalled();
  });
});
