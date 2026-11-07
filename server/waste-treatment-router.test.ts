import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWasteTreatmentContractRouter } from "./waste-treatment-router";
import {
  EMPTY_WASTE_TREATMENT,
  buildWasteTreatmentStored,
} from "../shared/waste-treatment";
import type { TrpcContext } from "./_core/context";
const mock = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb: mock.getDb }));
const access = {
  assertPartnerProjectModuleAccess: vi.fn().mockResolvedValue(null),
};
let record: any;
let execute: ReturnType<typeof vi.fn>;
let insert: ReturnType<typeof vi.fn>;
let audit: ReturnType<typeof vi.fn>;
let lock: ReturnType<typeof vi.fn>;
let transaction: ReturnType<typeof vi.fn>;
function caller(role = "ee", companyId: number | null = 20, userId = 30) {
  return createWasteTreatmentContractRouter(access).createCaller({
    user: {
      id: userId,
      role,
      companyId,
      name: "SYNTHETIC ONLY",
      twoFactorEnabled: true,
      mustChangePassword: false,
      email: "synthetic@example.test",
    },
    req: {},
    res: {},
  } as unknown as TrpcContext);
}
const input = () => ({
  projectId: 10,
  id: 1,
  expectedRevision: 0,
  values: { ...EMPTY_WASTE_TREATMENT, recycling: 50 },
});
beforeEach(() => {
  vi.clearAllMocks();
  access.assertPartnerProjectModuleAccess.mockResolvedValue(null);
  record = {
    id: 1,
    projectId: 10,
    companyId: 20,
    parentCompanyId: 20,
    createdBy: 30,
    treatmentBreakdown: null,
  };
  execute = vi.fn().mockResolvedValue([]);
  audit = vi.fn().mockResolvedValue(undefined);
  insert = vi.fn(() => ({ values: audit }));
  lock = vi.fn().mockImplementation(async () => [record]);
  const tx = {
    execute,
    insert,
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({ limit: vi.fn(() => ({ for: lock })) })),
      })),
    })),
  };
  transaction = vi.fn(async callback => callback(tx));
  mock.getDb.mockResolvedValue({ transaction, execute });
});
describe("waste treatment tRPC — synthetic database only", () => {
  it("reuses partner module/project authorization and locks before writing audited values", async () => {
    const result = await caller().wasteEgars.setTreatmentBreakdown(input());
    expect(access.assertPartnerProjectModuleAccess).toHaveBeenCalledWith(
      expect.objectContaining({ id: 30 }),
      10,
      "waste"
    );
    expect(lock).toHaveBeenCalledWith("update");
    expect(result.treatmentBreakdown).toMatchObject({
      version: 1,
      revision: 1,
      updatedBy: 30,
      values: { recycling: 50, landfillDisposal: null },
    });
    expect(transaction).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledOnce();
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "waste_treatment_updated",
        entity: "waste_egars",
        entityId: 1,
        userId: 30,
      })
    );
    const entry = audit.mock.calls[0][0];
    expect(JSON.parse(entry.oldValue).treatmentBreakdown).toBeNull();
    expect(JSON.parse(entry.newValue).treatmentBreakdown.values.recycling).toBe(
      50
    );
  });
  it("rejects inaccessible project before touching database", async () => {
    access.assertPartnerProjectModuleAccess.mockRejectedValueOnce(
      new Error("denied")
    );
    await expect(
      caller().wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toThrow();
    expect(mock.getDb).not.toHaveBeenCalled();
  });
  it("does not expose cross-project records or write partner-network records as EE", async () => {
    record.projectId = 11;
    await expect(
      caller().wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    record.projectId = 10;
    record.companyId = 21;
    record.createdBy = 31;
    await expect(
      caller().wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(execute).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });
  it("permits authorized partner own-company, author or Admin/DO writes but not read-only roles", async () => {
    await expect(
      caller("ee_partner").wasteEgars.setTreatmentBreakdown(input())
    ).resolves.toMatchObject({ success: true });
    await expect(
      caller("admin", null, 99).wasteEgars.setTreatmentBreakdown(input())
    ).resolves.toMatchObject({ success: true });
    await expect(
      caller("dono_obra", null, 99).wasteEgars.setTreatmentBreakdown(input())
    ).resolves.toMatchObject({ success: true });
    await expect(
      caller("observador").wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller("ee_partner", 99).wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("prevents stale overwrites and malformed JSON from silently becoming unknown", async () => {
    record.treatmentBreakdown = buildWasteTreatmentStored(
      input().values,
      30,
      2
    );
    await expect(
      caller().wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toMatchObject({ code: "CONFLICT" });
    record.treatmentBreakdown = { recycling: 100 };
    await expect(
      caller().wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(execute).not.toHaveBeenCalled();
  });
  it("clearing shares saves null values with monotonic revision, not a reset to column NULL", async () => {
    record.treatmentBreakdown = buildWasteTreatmentStored(
      input().values,
      30,
      2
    );
    const result = await caller().wasteEgars.setTreatmentBreakdown({
      ...input(),
      expectedRevision: 2,
      values: EMPTY_WASTE_TREATMENT,
    });
    expect(result.treatmentBreakdown).toMatchObject({
      revision: 3,
      values: {
        recycling: null,
        landfillDisposal: null,
        incineration: null,
        other: null,
      },
    });
  });
  it("fails rather than reporting success if the transactional audit fails", async () => {
    audit.mockRejectedValueOnce(new Error("synthetic audit failure"));
    await expect(
      caller().wasteEgars.setTreatmentBreakdown(input())
    ).rejects.toThrow();
    expect(transaction).toHaveBeenCalledOnce();
    // Both operations share the same Drizzle transaction, which rolls back on rejection.
  });
  it("rejects invalid percentages before any write and capability returns no private data", async () => {
    await expect(
      caller().wasteEgars.setTreatmentBreakdown({
        ...input(),
        values: { ...input().values, recycling: 101 },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(transaction).not.toHaveBeenCalled();
    expect(
      await caller().wasteEgars.treatmentCapability({ projectId: 10 })
    ).toEqual({ available: true });
    expect(execute).toHaveBeenCalledOnce();
  });
});
