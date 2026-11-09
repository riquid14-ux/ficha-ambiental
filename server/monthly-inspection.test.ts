import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type {
  User,
  MonthlyInspectionReport,
  MonthlyInspectionItem,
  MonthlyInspectionEvidence,
} from "../drizzle/schema";
import type { MonthlySnapshot } from "../shared/monthly-inspection";
import {
  canEditMonthly,
  canReadMonthly,
  sourceWeekInMonth,
  isoMondayUtc,
  finalizationProblems,
  monthlySummary,
  compileMonthlySnapshots,
  monthsInPeriod,
  monthlyCompileInput,
} from "../shared/monthly-inspection";
import {
  photoExportPlan,
  exportMonthlyCompilation,
  photoDimensions,
} from "./monthly-inspection-export";
import {
  createMonthlyInspectionRouter,
  decodeMonthlyPhoto,
  monthlySafeFilename,
} from "./monthly-inspection-router";
import type { TrpcContext } from "./_core/context";

vi.mock("./monthly-inspection-data", () => ({
  getMonthlyReport: vi.fn(),
  listMonthlyReports: vi.fn(),
  getMonthlyItems: vi.fn(),
  getMonthlyEvidence: vi.fn(),
  getMonthlyCandidates: vi.fn(),
  getMonthlyCatalogue: vi.fn(),
  getMonthlySnapshot: vi.fn(),
  saveMonthlyReport: vi.fn(),
  finalizeMonthlyReport: vi.fn(),
  reopenMonthlyReport: vi.fn(),
  ensureMonthlyWeeklyCatalogue: vi.fn(),
  createMonthlyReport: vi.fn(),
  compileMonthlyReports: vi.fn(),
  insertMonthlyEvidence: vi.fn(),
  editMonthlyEvidence: vi.fn(),
  saveMonthlyCatalogue: vi.fn(),
  importMonthlyWeeklyCatalogue: vi.fn(),
  listMonthlyRevisions: vi.fn(),
  syncMonthlyCatalogue: vi.fn(),
  isMonthlyStorageKey: (key: string) =>
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) && !key.split("/").includes(".."),
}));
vi.mock("./storage", () => ({
  storageGet: vi.fn(async (key: string) => ({
    key,
    url: `/api/storage/object/${key}`,
  })),
  storagePut: vi.fn(async (key: string) => ({
    key,
    url: `/api/storage/object/${key}`,
  })),
  storageGetSignedUrl: vi.fn(),
  storageFetchObject: vi.fn(async () => new Response(null, { status: 404 })),
}));
vi.mock("./db", () => ({ getUserById: vi.fn(), insertAuditLog: vi.fn() }));
import * as data from "./monthly-inspection-data";
import { storagePut } from "./storage";

const project = {
  id: 12,
  code: "SIN02",
  name: "Project",
  enabledModules: '["ficha"]',
};
function user(role: User["role"]): User {
  return {
    id: 8,
    role,
    name: "Inspector",
    email: "inspector@example.test",
    companyId: 3,
    totpEnabled: 1,
    mustChangePassword: 0,
    accountStatus: "active",
    createdAt: new Date(),
    lastSignedIn: new Date(),
    updatedAt: new Date(),
  } as User;
}
function report(
  value: Partial<MonthlyInspectionReport> = {}
): MonthlyInspectionReport {
  return {
    id: 51,
    projectId: 12,
    year: 2026,
    month: 10,
    status: "draft",
    revision: 1,
    conclusion: "Observed",
    ownerId: 8,
    dueAt: null,
    createdBy: 8,
    updatedBy: 8,
    finalizedBy: null,
    createdAt: 1,
    updatedAt: 2,
    finalizedAt: null,
    ...value,
  };
}
function item(
  value: Partial<MonthlyInspectionItem> = {}
): MonthlyInspectionItem {
  return {
    id: 91,
    reportId: 51,
    catalogId: 7,
    numberSnapshot: "1.2",
    descriptionSnapshot: "Exact source description",
    sectionNameSnapshot: "Section",
    orderIndexSnapshot: 0,
    status: "C",
    comment: "Confirmed on site",
    updatedBy: 8,
    updatedAt: 1,
    ...value,
  };
}
function evidence(
  value: Partial<MonthlyInspectionEvidence> = {}
): MonthlyInspectionEvidence {
  return {
    id: 1,
    itemId: 91,
    fileKey: "monthly-inspection/12/51/photo.png",
    url: "/api/storage/object/monthly-inspection/12/51/photo.png",
    filename: "photo.png",
    mimeType: "image/png",
    fileSize: 70,
    caption: "Own photo",
    sourceEvidenceId: null,
    sourceFileId: null,
    sourceSubmissionId: null,
    sourceResponseId: null,
    sourceMeasureId: null,
    sourceStatus: null,
    sourceWeekYear: null,
    sourceWeekNumber: null,
    createdBy: 8,
    createdAt: 2,
    ...value,
  };
}
function snapshot(
  r: Partial<MonthlyInspectionReport> = {},
  i: Partial<MonthlyInspectionItem> = {},
  photos: MonthlyInspectionEvidence[] = []
): MonthlySnapshot {
  return {
    formatVersion: 1,
    report: report({
      status: "finalized",
      finalizedAt: 20,
      finalizedBy: 8,
      ...r,
    }),
    items: [item(i)],
    evidence: photos,
  };
}
// Complete white 1×1 PNG generated from raw synthetic pixels, with valid CRCs.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC",
  "base64"
);
function setup(role: User["role"] = "raa", projectOverride = project) {
  const access = {
    assertProjectAccess: vi.fn(async () => projectOverride),
    assertProjectModuleAccess: vi.fn(async () => projectOverride),
    logFileUpload: vi.fn(async () => {}),
  };
  const caller = createMonthlyInspectionRouter(access).createCaller({
    user: user(role),
    req: { headers: {} },
    res: {},
  } as TrpcContext);
  return { caller, access };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(data.getMonthlyReport).mockResolvedValue(report());
  vi.mocked(data.getMonthlyItems).mockResolvedValue([item()]);
  vi.mocked(data.getMonthlyEvidence).mockResolvedValue([]);
  vi.mocked(data.getMonthlyCandidates).mockResolvedValue([]);
  vi.mocked(data.getMonthlyCatalogue).mockResolvedValue([]);
  vi.mocked(data.listMonthlyReports).mockResolvedValue([report()]);
  vi.mocked(data.getMonthlySnapshot).mockResolvedValue(snapshot());
});
describe("monthly inspection UTC and factual finalization", () => {
  it("uses ISO Monday's month across year boundaries, not ambiguous legacy strings", () => {
    expect(isoMondayUtc(2026, 1).toISOString()).toBe(
      "2025-12-29T00:00:00.000Z"
    );
    expect(sourceWeekInMonth(2026, 1, 2025, 12)).toBe(true);
    expect(sourceWeekInMonth(2026, 1, 2026, 1)).toBe(false);
    expect(sourceWeekInMonth(2026, 44, 2026, 10)).toBe(true);
    expect(sourceWeekInMonth(2026, 44, 2026, 11)).toBe(false);
    expect(sourceWeekInMonth(2025, 53, 2025, 12)).toBe(false);
  });
  it("NC does not block finalization, but pending/empty comments do", () => {
    expect(
      finalizationProblems([item({ status: "NC", comment: "Observed breach" })])
    ).toEqual([]);
    expect(
      finalizationProblems([item({ status: "NA", comment: "  " })])
    ).toHaveLength(1);
    expect(finalizationProblems([item({ status: "pendente" })])).toHaveLength(
      1
    );
    expect(finalizationProblems([])).toHaveLength(1);
    expect(
      monthlySummary([
        item(),
        item({ status: "NC" }),
        item({ status: "NA", comment: "" }),
      ])
    ).toEqual({ total: 3, evaluated: 2, C: 1, NC: 1, NA: 1, pendente: 0 });
  });
  it("permits exactly RAA/Admin edits and DO/PM finalized reads", () => {
    expect(["admin", "raa"].every(canEditMonthly)).toBe(true);
    expect(
      ["ee", "ee_partner", "rap", "observador", "user"].some(canReadMonthly)
    ).toBe(false);
    expect(canReadMonthly("dono_obra")).toBe(true);
    expect(canEditMonthly("dono_obra")).toBe(false);
    expect(canReadMonthly("pm")).toBe(true);
  });
  it("validates periods and explicitly identifies missing months", () => {
    expect(monthsInPeriod("2025-12", "2026-02")).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(
      monthlyCompileInput.safeParse({
        projectId: 12,
        startMonth: "2026-03",
        endMonth: "2026-01",
      }).success
    ).toBe(false);
    expect(
      monthlyCompileInput.safeParse({
        projectId: 12,
        startMonth: "2020-01",
        endMonth: "2030-01",
      }).success
    ).toBe(false);
  });
});
describe("monthly compilation immutable factual snapshots", () => {
  it("ignores drafts and foreign projects; preserves distinct monthly texts and revisions", () => {
    const compiled = compileMonthlySnapshots(
      project,
      { startMonth: "2026-09", endMonth: "2026-11" },
      [
        snapshot(
          { month: 9, revision: 2 },
          {
            comment: "September factual text",
            descriptionSnapshot: "September original",
          }
        ),
        snapshot({ month: 10 }, { comment: "October text", status: "NC" }),
        snapshot({ month: 11, status: "draft" }),
        snapshot({ projectId: 999, month: 11 }),
      ]
    );
    expect(compiled.missingMonths).toEqual(["2026-11"]);
    expect(compiled.months.map(m => m.revision)).toEqual([2, 1]);
    expect(compiled.measures).toHaveLength(1);
    expect(compiled.measures[0].monthly.map(m => m.comment)).toEqual([
      "September factual text",
      "October text",
    ]);
    expect(compiled.measures[0].monthly[0].description).toBe(
      "September original"
    );
    expect(compiled.measures[0].monthly[1].status).toBe("NC");
  });
  it("deduplicates original photos in Word without losing monthly references and caps embedding", () => {
    const photos = Array.from({ length: 122 }, (_, n) =>
      evidence({ id: n + 1, fileKey: `monthly-inspection/12/51/${n}.png` })
    );
    const compiled = compileMonthlySnapshots(
      project,
      { startMonth: "2026-09", endMonth: "2026-10" },
      [
        snapshot({ month: 9 }, {}, photos),
        snapshot({ month: 10 }, {}, [photos[0]]),
      ]
    );
    const plan = photoExportPlan(compiled);
    expect(plan.total).toBe(122);
    expect(plan.selected).toHaveLength(120);
    expect(plan.omitted).toHaveLength(2);
    expect(plan.selected[0].references).toHaveLength(2);
  });
  it("exports a real DOCX with bounded gallery and reports missing originals", async () => {
    const compiled = compileMonthlySnapshots(
      project,
      { startMonth: "2026-10", endMonth: "2026-11" },
      [snapshot({}, {}, [evidence()])]
    );
    const exported = await exportMonthlyCompilation(
      compiled,
      "en",
      async () => png
    );
    expect(
      Buffer.from(exported.base64, "base64").subarray(0, 2).toString()
    ).toBe("PK");
    expect(exported.filename).toMatch(/PAAO_SIN02/);
    expect(exported.warnings).toEqual([]);
    const unavailable = await exportMonthlyCompilation(
      compiled,
      "en",
      async () => {
        throw new Error("unavailable");
      }
    );
    expect(unavailable.warnings[0]).toContain("Original not embedded");
  });
});
describe("monthly Word resource guard", () => {
  it("rejects excessive aggregate image bytes with a clear error instead of skipping or allocating unbounded", async () => {
    const photos = Array.from({ length: 13 }, (_, n) =>
      evidence({
        id: n + 1,
        fileKey: `monthly-inspection/12/51/budget-${n}.png`,
      })
    );
    const compiled = compileMonthlySnapshots(
      project,
      { startMonth: "2026-10", endMonth: "2026-10" },
      [snapshot({}, {}, photos)]
    );
    const largePng = Buffer.alloc(5 * 1024 * 1024);
    png.copy(largePng);
    await expect(
      exportMonthlyCompilation(compiled, "en", async () => largePng)
    ).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
      message: expect.stringContaining("Reduce the selected months or photos"),
    });
  });
});
describe("monthly API guards and upload", () => {
  it.each(["ee", "ee_partner", "rap", "user", "observador"] as const)(
    "blocks %s before accessing IDs",
    async role => {
      const { caller } = setup(role);
      await expect(caller.workspace({ reportId: 51 })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(data.getMonthlyReport).not.toHaveBeenCalled();
    }
  );
  it("rejects missing fiche module and SIN01 even for admin", async () => {
    for (const override of [
      { ...project, code: "SIN01" },
      { ...project, enabledModules: '["timeline"]' },
    ]) {
      const { caller } = setup("admin", override);
      await expect(caller.list({ projectId: 12 })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(data.listMonthlyReports).not.toHaveBeenCalled();
    }
  });
  it("calls both injected project boundaries, derives project from report ID", async () => {
    const { caller, access } = setup();
    await caller.workspace({ reportId: 51 });
    expect(access.assertProjectAccess).toHaveBeenCalledWith(
      expect.objectContaining({ id: 8 }),
      12
    );
    expect(access.assertProjectModuleAccess).toHaveBeenCalledWith(
      expect.objectContaining({ id: 8 }),
      12,
      "ficha"
    );
  });
  it("DO/PM cannot access drafts or mutate even finalized reports", async () => {
    for (const role of ["dono_obra", "pm"] as const) {
      const { caller } = setup(role);
      await expect(caller.workspace({ reportId: 51 })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        caller.finalize({ reportId: 51, expectedRevision: 1 })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await caller.list({ projectId: 12 });
      expect(data.listMonthlyReports).toHaveBeenCalledWith(12, undefined, true);
    }
  });
  it("finalized workspace reads snapshot instead of mutable rows and hides GC candidates", async () => {
    vi.mocked(data.getMonthlyReport).mockResolvedValue(
      report({ status: "finalized" })
    );
    const { caller } = setup("pm");
    const ws = await caller.workspace({ reportId: 51 });
    expect(data.getMonthlySnapshot).toHaveBeenCalledWith(51, 1);
    expect(ws.canEdit).toBe(false);
    expect(ws.candidates).toEqual([]);
    expect(data.getMonthlyCandidates).not.toHaveBeenCalled();
    expect(data.getMonthlyItems).not.toHaveBeenCalled();
  });
  it("delegates catalogue bootstrap and creation to a single atomic data operation", async () => {
    const { caller } = setup();
    await caller.create({ projectId: 12, year: 2026, month: 11 });
    expect(data.ensureMonthlyWeeklyCatalogue).not.toHaveBeenCalled();
    expect(data.createMonthlyReport).toHaveBeenCalledWith(
      { projectId: 12, year: 2026, month: 11 },
      8
    );
  });
  it("rejects a foreign item before writing storage", async () => {
    const { caller } = setup();
    await expect(
      caller.uploadPhoto({
        reportId: 51,
        expectedRevision: 1,
        itemId: 999,
        filename: "photo.png",
        mimeType: "image/png",
        base64: png.toString("base64"),
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(storagePut).not.toHaveBeenCalled();
  });
  it("uploads under project namespace with different UUID per same filename and records metadata only", async () => {
    const { caller, access } = setup();
    const input = {
      reportId: 51,
      expectedRevision: 1,
      itemId: 91,
      filename: "photo.png",
      mimeType: "image/png" as const,
      base64: png.toString("base64"),
    };
    await caller.uploadPhoto(input);
    await caller.uploadPhoto(input);
    const keys = vi.mocked(storagePut).mock.calls.map(c => c[0]);
    expect(keys[0]).toMatch(
      /^monthly-inspection\/12\/51\/[a-f0-9-]+-photo.png$/
    );
    expect(keys[0]).not.toBe(keys[1]);
    expect(storagePut).toHaveBeenCalledTimes(2);
    for (const call of vi.mocked(storagePut).mock.calls) {
      expect(call[1]).toEqual(png);
      expect(call[2]).toBe("image/png");
    }
    expect(data.insertMonthlyEvidence).toHaveBeenCalledWith(
      51,
      1,
      91,
      8,
      expect.objectContaining({ filename: "photo.png", fileSize: png.length })
    );
    const metadata = vi.mocked(data.insertMonthlyEvidence).mock.calls[0][4];
    expect(metadata).not.toHaveProperty("base64");
    expect(metadata).not.toHaveProperty("bytes");
    expect(access.logFileUpload).toHaveBeenCalledWith(
      8, "photo.png", "image/png", true, [], "monthly-inspection"
    );
  });
  it("blocks incomplete image content even when the PNG header has valid dimensions", async () => {
    const { caller, access } = setup();
    const truncated = png.subarray(0, 33);
    expect(photoDimensions(truncated, "image/png")).toEqual({ width: 1, height: 1 });
    await expect(caller.uploadPhoto({
      reportId: 51,
      expectedRevision: 1,
      itemId: 91,
      filename: "photo.png",
      mimeType: "image/png",
      base64: truncated.toString("base64"),
    })).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Fotografia bloqueada pelo saneamento." });
    expect(storagePut).not.toHaveBeenCalled();
    expect(data.insertMonthlyEvidence).not.toHaveBeenCalled();
    expect(access.logFileUpload).toHaveBeenCalledWith(
      8, "photo.png", "image/png", false, expect.arrayContaining([expect.any(String)]), "monthly-inspection"
    );
  });
  it("only selection IDs enter GC attachment; no arbitrary URL/key is used", async () => {
    const { caller } = setup();
    await caller.selectGcPhoto({
      reportId: 51,
      expectedRevision: 1,
      itemId: 91,
      sourceEvidenceId: 40,
      caption: "Actual field observation",
      fileKey: "foreign/key",
      url: "https://evil.test/",
    } as any);
    expect(data.insertMonthlyEvidence).toHaveBeenCalledWith(
      51,
      1,
      91,
      8,
      undefined,
      40,
      "Actual field observation",
      "image"
    );
  });
  it("rejects wrong MIME content, invalid Base64 and oversize images", () => {
    expect(() => decodeMonthlyPhoto("PHNjcmlwdD4=", "image/png")).toThrow();
    expect(() => decodeMonthlyPhoto("!!!!", "image/jpeg")).toThrow();
    expect(() =>
      decodeMonthlyPhoto(
        Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64"),
        "image/png"
      )
    ).toThrow();
    expect(photoDimensions(png, "image/png")).toEqual({ width: 1, height: 1 });
    expect(monthlySafeFilename("../../pótō photo.png", "image/png")).toBe(
      "po_to__photo.png"
    );
  });
});
describe("source joins and transaction invariants", () => {
  const source = readFileSync(
    new URL("./monthly-inspection-data.ts", import.meta.url),
    "utf8"
  ).replace(/\s+/g, " ");
  it("joins source response/submission/weekly catalogue with soft-delete and UTC ISO filters", () => {
    expect(source).toMatch(/\.innerJoin\(\s*measureResponses/);
    expect(source).toMatch(/\.innerJoin\(\s*weeklySubmissions/);
    expect(source).toContain('eq(measures.catalogueScope, "weekly")');
    expect(source).toContain('eq(sections.catalogueScope, "weekly")');
    expect(source).toContain("isNull(weeklySubmissions.deletedAt)");
    expect(source).toMatch(
      /sourceWeekInMonth\(\s*row.weekYear,\s*row.weekNumber/
    );
    expect(source).toContain("inArray(measures.id, allowedIds)");
  });
  it("locks report and atomically inserts finalized snapshot; never modifies immutable revisions", () => {
    expect(source).toContain('.for("update")');
    expect(source).toMatch(/await tx\s*\.insert\(revisions\)\s*\.values/);
    expect(source).not.toContain("update(revisions)");
    expect(source).not.toContain("delete(revisions)");
    expect(source).toContain("revision: report.revision + 1");
    expect(source).toContain("finalizationProblems(reportItems)");
  });
});
