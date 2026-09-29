import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { ForbiddenError, InvalidStateTransitionError, errorToResponse } from "@/lib/http/errors";
import { createPosting, decidePosting } from "@/services/postingService";
import { createSavedSearch, updateSavedSearch } from "@/services/savedSearchService";
import { resolveModerationCase } from "@/services/moderationService";
import { createModerationCaseRepository } from "@/repositories/moderationCaseRepository";
import { createPostingRepository } from "@/repositories/postingRepository";
import type { DbClient } from "@/repositories/dbClient";
import type { AuthSession } from "@/types/domain";
import { approvedPosting, createFakeServiceDeps } from "./fakeServiceDeps";

const actor: AuthSession = { userId: "00000000-0000-0000-0000-000000000001", role: "ADMIN" };
const decision = { status: "RESOLVED" as const, resolutionNotes: "Reviewed the evidence." };
const caseRecord = () => ({ id: "case-1", postingId: "posting-1", postingTitle: "Role", companyName: "Company", reason: "SPAM" as const, status: "OPEN" as const, notes: null, createdAt: new Date(), assignedToId: null, resolutionNotes: null, resolvedById: null, resolvedAt: null });

describe("runtime service validation", () => {
  it.each([
    ["create posting", (d: ReturnType<typeof createFakeServiceDeps>) => createPosting(actor, { title: "bad" } as never, d)],
    ["decide posting", (d: ReturnType<typeof createFakeServiceDeps>) => decidePosting(actor, "p", { action: "DELETE" } as never, d)],
    ["resolve case", (d: ReturnType<typeof createFakeServiceDeps>) => resolveModerationCase(actor, "c", { status: "OPEN", resolutionNotes: "no" } as never, d)],
    ["owner override", (d: ReturnType<typeof createFakeServiceDeps>) => createSavedSearch(actor, { name: "Search", filters: {}, ownerId: "other" } as never, d)],
    ["empty patch", (d: ReturnType<typeof createFakeServiceDeps>) => updateSavedSearch(actor, "s", {}, d)],
    ["filter injection", (d: ReturnType<typeof createFakeServiceDeps>) => updateSavedSearch(actor, "s", { filters: { sql: "unsafe" } } as never, d)],
  ] as const)("rejects %s before a transaction", async (_label, invoke) => {
    const deps = createFakeServiceDeps();
    await expect(invoke(deps)).rejects.toBeInstanceOf(ZodError);
    expect(deps.runInTransaction).not.toHaveBeenCalled();
    expect(deps.auditLogRepository.createAuditLog).not.toHaveBeenCalled();
  });
  it("uses parsed values and the server actor for valid creation", async () => {
    const deps = createFakeServiceDeps();
    deps.postingRepository.createPosting = vi.fn().mockResolvedValue(approvedPosting);
    const input = { companyId: "10000000-0000-4000-8000-000000000010", title: "  Backend Engineer  ", location: " Remote ", employmentType: "FULL_TIME" as const, description: "A".repeat(80) };
    await createPosting(actor, input, deps);
    expect(deps.postingRepository.createPosting).toHaveBeenCalledWith({ ...input, title: "Backend Engineer", location: "Remote", submittedById: actor.userId });
    expect(deps.auditLogRepository.createAuditLog).toHaveBeenCalledTimes(1);
  });
  it("preserves omitted saved-search fields and trims provided names", async () => {
    const deps = createFakeServiceDeps();
    deps.savedSearchRepository.updateOwned = vi.fn().mockResolvedValue({ id: "s", name: "Renamed" });
    await updateSavedSearch(actor, "s", { name: " Renamed " }, deps);
    expect(deps.savedSearchRepository.updateOwned).toHaveBeenCalledWith("s", actor.userId, { name: "Renamed" });
  });
});

describe("moderation transaction and stale-write contracts", () => {
  it("uses only transaction-scoped repositories for the state read, write and audit", async () => {
    const deps = createFakeServiceDeps();
    const tx = createFakeServiceDeps();
    tx.moderationCaseRepository.findCaseById = vi.fn().mockResolvedValue(caseRecord());
    tx.moderationCaseRepository.resolveCase = vi.fn().mockResolvedValue({ ...caseRecord(), ...decision });
    deps.runInTransaction = vi.fn(async (work) => work(tx));
    await resolveModerationCase(actor, "case-1", decision, deps);
    expect(deps.moderationCaseRepository.findCaseById).not.toHaveBeenCalled();
    expect(tx.moderationCaseRepository.findCaseById).toHaveBeenCalledWith("case-1");
    expect(tx.moderationCaseRepository.resolveCase).toHaveBeenCalledWith({ caseId: "case-1", expectedCurrentStatus: "OPEN", ...decision, resolvedById: actor.userId });
    expect(tx.auditLogRepository.createAuditLog).toHaveBeenCalledTimes(1);
  });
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
  it("propagates audit failure to the transaction runner for rollback", async () => {
    const deps = createFakeServiceDeps();
    let state = { status: "OPEN", audits: 0 };
    deps.moderationCaseRepository.findCaseById = vi.fn(async () => caseRecord());
    deps.moderationCaseRepository.resolveCase = vi.fn(async (input) => { state.status = input.status; return { ...caseRecord(), status: input.status }; });
    deps.auditLogRepository.createAuditLog = vi.fn(async () => { throw new Error("audit unavailable"); });
    deps.runInTransaction = vi.fn(async (work) => {
      const saved = structuredClone(state);
      try { return await work(deps); } catch (error) { state = saved; throw error; }
    });
    await expect(resolveModerationCase(actor, "case-1", decision, deps)).rejects.toThrow("audit unavailable");
    expect(state).toEqual({ status: "OPEN", audits: 0 });
  });
  it("rejects an unprivileged actor before reading state", async () => {
    const deps = createFakeServiceDeps();
    await expect(resolveModerationCase({ ...actor, role: "ANALYST" }, "case-1", decision, deps)).rejects.toBeInstanceOf(ForbiddenError);
    expect(deps.runInTransaction).not.toHaveBeenCalled();
  });
});

describe("actual Prisma repository contract", () => {
  it("includes expected state in conditional update and exposes conflict as HTTP 409", async () => {
    const client = { moderationCase: { updateMany: vi.fn().mockResolvedValue({ count: 0 }), findUniqueOrThrow: vi.fn() } };
    const repo = createModerationCaseRepository(client as unknown as DbClient);
    let caught: unknown;
    try { await repo.resolveCase({ caseId: "c", expectedCurrentStatus: "IN_REVIEW", ...decision, resolvedById: actor.userId }); } catch (error) { caught = error; }
    expect(client.moderationCase.updateMany).toHaveBeenCalledWith({ where: { id: "c", status: "IN_REVIEW" }, data: { ...decision, resolvedById: actor.userId, resolvedAt: expect.any(Date) } });
    expect(client.moderationCase.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(caught).toBeInstanceOf(InvalidStateTransitionError);
    expect(errorToResponse(caught).status).toBe(409);
  });
  it("uses stable ID ordering for both paged repositories", async () => {
    const findMany = vi.fn().mockResolvedValue([]); const count = vi.fn().mockResolvedValue(0);
    const client = { moderationCase: { findMany, count }, jobPosting: { findMany, count } };
    await createModerationCaseRepository(client as unknown as DbClient).listCases({ page: 1, pageSize: 20 });
    expect(findMany.mock.calls[0][0].orderBy).toContainEqual({ id: "asc" });
    await createPostingRepository(client as unknown as DbClient).listPostings({ page: 1, pageSize: 20 });
    expect(findMany.mock.calls[1][0].orderBy).toContainEqual({ id: "asc" });
  });
});
