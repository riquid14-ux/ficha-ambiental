import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import sharp from "sharp";
import type { User } from "../drizzle/schema";
vi.mock("./db", () => ({ getDb: vi.fn(), getUserById: vi.fn() }));
import { getDb, getUserById } from "./db";
import {
  addSiteReportPhoto, assertSiteReportPhotoLimits, canReadSiteReports, canWriteSiteReports,
  copiedSiteReportContent, createSiteReport, editSiteReportPhoto, finalizeSiteReport, getSiteReportCandidates,
  getSiteReportMappingDiagnostics, itemNumbersForFc, preloadSiteReport, saveSiteReport,
  siteReportFinalizationProblems, validateSiteReportContent, validateSiteReportPeriod,
} from "./leed-site-reports-data";
import { createLeedSiteReportsRouter, prepareSiteReportUpload, siteReportSafeFilename } from "./leed-site-reports-router";
import { blankSiteReportContent } from "../shared/leed-site-reports-templates";
import type { TrpcContext } from "./_core/context";

const actor = { id: 9, role: "ee", companyId: 2, name: "EE", fullName: null } as User;
const start = Date.UTC(2026, 10, 1);
const end = Date.UTC(2026, 11, 1) - 1;
const baseReport = { id: 51, projectId: 12, companyId: 2, type: "esq", cadence: "monthly", periodStart: start, periodEnd: end,
  status: "draft", revision: 1, reportNumber: 1, contentJson: JSON.stringify(blankSiteReportContent("esq")) };
const measure = { id: 201, number: "64.1" };
const candidate = { id: 7, fileKey: "evidence/12/weekly-photo.jpg", filename: "photo.jpg", mimeType: "image/jpeg",
  weekYear: 2026, weekNumber: 45, measureNumber: "64.1", submissionId: 10, companyName: "GC1", sourceStatus: "approved" };
const dialect = new MySqlDialect();
function mockDatabase(options: { report?: any; images?: any[]; files?: any[]; selected?: any[]; hasProject?: boolean; catalogue?: any[]; companyRows?: any[] } = {}) {
  const report = options.report ?? structuredClone(baseReport);
  const selected = options.selected ?? [];
  const queries: { table: string; sql: string; params: unknown[]; locked: boolean }[] = [];
  const inserts: { table: string; values: any }[] = [];
  const updates: any[] = [];
  let insertId = 100;
  const db: any = {
    select: (fields?: any) => {
      let table = ""; let predicate: any; let locked = false; let joined = false;
      const query: any = {
        from: (value: any) => { table = getTableName(value); return query; },
        innerJoin: () => { joined = true; return query; },
        where: (value: any) => { predicate = value; return query; }, orderBy: () => query, limit: () => query,
        for: () => { locked = true; return query; },
        then: (resolve: any, reject: any) => {
          queries.push({ table, ...(predicate ? dialect.sqlToQuery(predicate) : { sql: "", params: [] }), locked });
          const rows = table === "projects" ? [{ id: 12 }]
            : table === "companies" ? (options.companyRows ?? [{ company: { id: 2, name: "GC1", companyType: "ee", active: 1 } }])
            : table === "leed_site_reports" ? [report]
            : table === "leed_site_report_photos" ? selected
            : table === "measures" ? (joined ? options.catalogue ?? [measure] : options.hasProject === false ? [] : [measure])
            : table === "evidence_images" ? options.images ?? []
            : table === "evidence_files" ? options.files ?? [] : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return query;
    },
    transaction: async (callback: any) => callback(db),
    insert: (value: any) => ({ values: (values: any) => {
      const table = getTableName(value); inserts.push({ table, values });
      if (table === "leed_site_report_photos") for (const photo of Array.isArray(values) ? values : [values]) selected.push({ id: ++insertId, ...photo });
      const result = Promise.resolve([{ insertId }]) as any;
      result.onDuplicateKeyUpdate = async () => [{ insertId }];
      return result;
    } }),
    update: (value: any) => ({ set: (patch: any) => ({ where: async (predicate: any) => {
      updates.push({ table: getTableName(value), patch, ...dialect.sqlToQuery(predicate) });
      if (getTableName(value) === "leed_site_reports") Object.assign(report, patch);
    } }) }),
    delete: (value: any) => ({ where: async (predicate: any) => { updates.push({ table: getTableName(value), deleted: true, ...dialect.sqlToQuery(predicate) }); } }),
  };
  vi.mocked(getDb).mockResolvedValue(db);
  return { db, report, selected, queries, inserts, updates };
}
beforeEach(() => vi.clearAllMocks());

describe("site report structural rules", () => {
  it("uses canonical EE author permissions and excludes EEP and observers", () => {
    expect(canWriteSiteReports(actor, 2)).toBe(true);
    expect(canWriteSiteReports(actor, 3)).toBe(false);
    expect(canWriteSiteReports({ role: "admin", companyId: null }, 3)).toBe(true);
    for (const role of ["raa", "pm", "dono_obra", "ee_partner", "observador", "rap", "user"]) expect(canWriteSiteReports({ role, companyId: 2 } as User, 2)).toBe(false);
    for (const role of ["ee_partner", "observador", "rap", "user"]) expect(canReadSiteReports(role)).toBe(false);
  });
  it("validates exact full UTC monthly and 14-day inclusive periods", () => {
    expect(() => validateSiteReportPeriod("monthly", start, end)).not.toThrow();
    expect(() => validateSiteReportPeriod("fortnightly", start, start + 14 * 86400000 - 1)).not.toThrow();
    expect(() => validateSiteReportPeriod("monthly", Date.UTC(2024, 1, 1), Date.UTC(2024, 2, 1) - 1)).not.toThrow();
    for (const [a, b] of [[start + 1, end], [start, end - 1], [end, start], [Date.UTC(1999, 0, 1), end]]) expect(() => validateSiteReportPeriod("monthly", a, b)).toThrow();
    expect(() => validateSiteReportPeriod("fortnightly", start, start + 15 * 86400000 - 1)).toThrow();
  });
  it("matches decimal FC references exactly, without descriptions or prefix integer matching", () => {
    expect(itemNumbersForFc("esq", "FC 64,1")).toEqual([18, 20, 50, 52]);
    expect(itemNumbersForFc("esq", "64.2")).toEqual([18, 50, 53]);
    expect(itemNumbersForFc("esq", "64")).toEqual([11]);
    expect(itemNumbersForFc("esq", "64.10")).toEqual([]);
    expect(itemNumbersForFc("esq", "Work to FC 64.1")).toEqual([]);
  });
  it("copy retains identity/text/support, resets every status, closure table, and signoffs", () => {
    const content = blankSiteReportContent("esq"); content.identification.Project = "SIN02";
    content.items[0] = { number: 1, status: "C", comment: "Keep comment" };
    content.nonConformities = [{ action: "Check erosion" }]; content.logs = [{ LER: "17" }];
    content.closedActions = [{ action: "Previously closed" }]; content.signoff = { signature: "old signature" };
    const copied = copiedSiteReportContent("esq", content);
    expect(copied.identification.Project).toBe("SIN02"); expect(copied.items[0].comment).toBe("Keep comment");
    expect(copied.items.every(item => item.status === "pending")).toBe(true);
    expect(copied.nonConformities).toEqual(content.nonConformities); expect(copied.logs).toEqual(content.logs);
    expect(copied.closedActions).toEqual([]); expect(Object.values(copied.signoff).every(value => value === "")).toBe(true);
    expect(content.items[0].status).toBe("C");
  });
  it("requires the complete exact template item set even for drafts", () => {
    const content = blankSiteReportContent("iaq"); expect(() => validateSiteReportContent("iaq", content)).not.toThrow();
    content.items.pop(); expect(() => validateSiteReportContent("iaq", content)).toThrow();
    const invalid = blankSiteReportContent("esq"); invalid.items[0].number = 1000;
    expect(() => validateSiteReportContent("esq", invalid)).toThrow();
  });
  it("finalize requires human assessments, I corrective comments, and date/location for every selected photo", () => {
    const content = blankSiteReportContent("iaq"); expect(siteReportFinalizationProblems("iaq", content, []).length).toBe(38);
    content.items.forEach(item => item.status = "NA"); expect(siteReportFinalizationProblems("iaq", content, [])).toEqual([]);
    content.items[0].status = "I"; expect(siteReportFinalizationProblems("iaq", content, []).join(" ")).toContain("corretiva");
    content.items[0].comment = "Repair sealed end";
    expect(siteReportFinalizationProblems("iaq", content, [{ itemNumber: 1, takenAt: null, location: "" }])).toHaveLength(1);
    expect(siteReportFinalizationProblems("iaq", content, [{ itemNumber: 1, takenAt: start, location: "Zone A" }])).toEqual([]);
  });
  it("enforces per-item 20 and whole-report 300 limits atomically", () => {
    expect(() => assertSiteReportPhotoLimits(Array.from({ length: 20 }, () => ({ itemNumber: 1 })), [{ itemNumber: 1 }])).toThrow();
    expect(() => assertSiteReportPhotoLimits(Array.from({ length: 300 }, (_, i) => ({ itemNumber: i })), [{ itemNumber: 999 }])).toThrow();
    expect(() => assertSiteReportPhotoLimits(Array.from({ length: 19 }, () => ({ itemNumber: 1 })), [{ itemNumber: 1 }])).not.toThrow();
  });
});

describe("weekly catalogue evidence boundaries", () => {
  it("queries both evidence tables with exact project, company, weekly scope, status, MIME and overlap predicates", async () => {
    const { queries } = mockDatabase({ images: [candidate], files: [{ ...candidate, id: 8, fileKey: "evidence/12/new.png", mimeType: "image/png" }] });
    const rows = await getSiteReportCandidates(baseReport as any);
    expect(rows.map(row => row.sourceKind)).toEqual(["image", "file"]);
    expect(rows[0].itemNumbers).toEqual([18, 20, 50, 52]);
    for (const table of ["evidence_images", "evidence_files"]) {
      const query = queries.find(query => query.table === table)!;
      expect(query.sql).toContain("`weekly_submissions`.`projectId` = ?");
      expect(query.sql).toContain("`weekly_submissions`.`companyId` = ?");
      expect(query.sql).toContain("`weekly_submissions`.`deletedAt` is null");
      expect(query.sql).toContain("`weekly_submissions`.`weekStartDate` <= ?");
      expect(query.sql).toContain("`weekly_submissions`.`weekEndDate` >= ?");
      expect(query.sql).toContain("`companies`.`companyType` = ?");
      expect(query.sql).toContain("`evidence_" + (table === "evidence_images" ? "images" : "files") + "`.`mimeType` in");
      expect(query.params).toEqual(expect.arrayContaining([12, 2, 201, "weekly", "submitted", "under_review", "approved", "ee"]));
      expect(query.params).not.toContain("draft"); expect(query.params).not.toContain("dcape"); expect(query.params).not.toContain("ee_partner");
    }
    const catalogue = queries.filter(query => query.table === "measures").at(-1)!;
    expect(catalogue.sql).toContain("`measures`.`projectId` = ?"); expect(catalogue.sql).toContain("`sections`.`projectId` = ?");
  });
  it("uses null-project legacy weekly rows only when project weekly catalogue is empty", async () => {
    const { queries } = mockDatabase({ hasProject: false, files: [candidate] }); await getSiteReportCandidates(baseReport as any);
    const catalogue = queries.filter(query => query.table === "measures").at(-1)!;
    expect(catalogue.sql).toContain("`measures`.`projectId` is null"); expect(catalogue.sql).toContain("`sections`.`projectId` is null");
    expect(catalogue.params).not.toContain("dcape");
  });
  it("never falls back to legacy if a project catalogue exists with no matching weekly measure", async () => {
    const { queries } = mockDatabase({ catalogue: [] }); expect(await getSiteReportCandidates(baseReport as any)).toEqual([]);
    expect(queries.filter(query => query.table === "measures")).toHaveLength(2);
    expect(queries.some(query => query.table.startsWith("evidence_"))).toBe(false);
  });
  it("filters wrong MIME, invalid storage keys, invalid ISO weeks, and outside-period photos", async () => {
    mockDatabase({ files: [{ ...candidate, mimeType: "application/pdf" }, { ...candidate, fileKey: "../../private.jpg" }, { ...candidate, weekNumber: 53 }, { ...candidate, weekNumber: 1 }] });
    expect(await getSiteReportCandidates(baseReport as any)).toEqual([]);
  });
  it("includes the crossing ISO week and deduplicates shared legacy image/file originals", async () => {
    mockDatabase({ images: [{ ...candidate, weekNumber: 44 }], files: [{ ...candidate, weekNumber: 44 }] });
    const rows = await getSiteReportCandidates(baseReport as any); expect(rows).toHaveLength(1); expect(rows[0].weekNumber).toBe(44);
  });
  it("returns explicit missing and manual-only FC mapping diagnostics without modifying catalogue", async () => {
    const { inserts } = mockDatabase(); const mapping = await getSiteReportMappingDiagnostics(baseReport as any);
    expect(mapping.matchedFcRefs).toEqual(["64.1"]); expect(mapping.unmatchedFcRefs).toContain("64.2"); expect(mapping.manualOnlyItems).toContain(12); expect(inserts).toEqual([]);
  });
});

describe("locked revisions and audited report writes", () => {
  it("blank creation assigns a scoped sequential number without loading photos or assessing items", async () => {
    const { inserts, queries } = mockDatabase();
    expect(await createSiteReport({ projectId: 12, companyId: 2, type: "esq", cadence: "monthly", periodStart: start, periodEnd: end }, actor)).toEqual({ id: 100 });
    const created = inserts.find(row => row.table === "leed_site_reports")!.values;
    expect(created.reportNumber).toBe(2); expect(created.revision).toBe(1); expect(created.status).toBe("draft");
    expect(JSON.parse(created.contentJson).items.every((item: any) => item.status === "pending")).toBe(true);
    expect(inserts.some(row => row.table === "leed_site_report_photos")).toBe(false);
    expect(queries.some(query => query.table.startsWith("evidence_"))).toBe(false);
  });
  it("increments revision on every save, even when content is unchanged; audit is in the same transaction", async () => {
    const { report, queries, inserts, updates } = mockDatabase();
    expect(await saveSiteReport({ reportId: 51, expectedRevision: 1, content: blankSiteReportContent("esq") }, actor)).toEqual({ revision: 2 });
    expect(report.revision).toBe(2); expect(queries.some(query => query.table === "leed_site_reports" && query.locked)).toBe(true);
    expect(inserts.find(row => row.table === "audit_log")?.values.action).toBe("leed_site_report_save");
    expect(updates[0].sql).toContain("`leed_site_reports`.`revision` = ?");
  });
  it("rejects stale saves and finalized writes without evidence or audit mutations", async () => {
    for (const change of [{ revision: 2 }, { status: "finalized" }]) {
      const { inserts, updates } = mockDatabase({ report: { ...baseReport, ...change } });
      await expect(saveSiteReport({ reportId: 51, expectedRevision: 1, content: blankSiteReportContent("esq") }, actor)).rejects.toMatchObject({ code: "CONFLICT" });
      expect(inserts).toEqual([]); expect(updates).toEqual([]);
    }
  });
  it("re-checks author company inside the locked transaction", async () => {
    const { inserts } = mockDatabase();
    await expect(saveSiteReport({ reportId: 51, expectedRevision: 1, content: blankSiteReportContent("esq") }, { ...actor, companyId: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(inserts).toEqual([]);
  });
  it("preload is idempotent, applies each correct FC item, increments each revision, and never copies statuses", async () => {
    const { selected, report, inserts } = mockDatabase({ files: [candidate] });
    expect(await preloadSiteReport({ reportId: 51, expectedRevision: 1 }, actor)).toEqual({ added: 4, revision: 2 });
    expect(selected.map(photo => photo.itemNumber)).toEqual([18, 20, 50, 52]); expect(selected.every(photo => photo.location === "" && photo.takenAt === null)).toBe(true);
    expect(await preloadSiteReport({ reportId: 51, expectedRevision: 2 }, actor)).toEqual({ added: 0, revision: 3 });
    expect(selected).toHaveLength(4); expect(JSON.parse(report.contentJson).items.every((item: any) => item.status === "pending")).toBe(true);
    expect(inserts.filter(row => row.table === "audit_log")).toHaveLength(2);
  });
  it("rejects selecting an eligible weekly photo into a different item", async () => {
    const { inserts } = mockDatabase({ files: [candidate] });
    await expect(addSiteReportPhoto({ reportId: 51, expectedRevision: 1, itemNumber: 1, sourceId: 7, sourceKind: "file" }, actor)).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(inserts).toEqual([]);
  });
  it("adds source photos by both source id and kind and retains provenance without assessments", async () => {
    const { queries, selected } = mockDatabase({ files: [candidate] });
    expect(await addSiteReportPhoto({ reportId: 51, expectedRevision: 1, itemNumber: 18, sourceId: 7, sourceKind: "file", location: "Pit A", takenAt: start }, actor)).toMatchObject({ revision: 2 });
    expect(selected[0]).toMatchObject({ sourceKind: "file", sourceId: 7, submissionId: 10, measureNumber: "64.1", itemNumber: 18 });
    expect(queries.some(query => query.table === "evidence_images")).toBe(false);
    expect(queries.find(query => query.table === "evidence_files")?.sql).toContain("`evidence_files`.`id` = ?");
  });
  it("rejects photo edits when exact report-owned photo is absent", async () => {
    const { updates, inserts } = mockDatabase();
    await expect(editSiteReportPhoto({ reportId: 51, expectedRevision: 1, photoId: 99 }, actor, { caption: "", location: "", takenAt: null })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(updates).toEqual([]); expect(inserts).toEqual([]);
  });
  it("update and removal scope photo id to report id and advance revision", async () => {
    const { updates } = mockDatabase({ selected: [{ id: 3, reportId: 51, itemNumber: 18 }] });
    expect(await editSiteReportPhoto({ reportId: 51, expectedRevision: 1, photoId: 3 }, actor, { caption: "Inspection", location: "Pit A", takenAt: start })).toEqual({ revision: 2 });
    expect(updates[0].sql).toContain("`leed_site_report_photos`.`reportId` = ?");
    expect(await editSiteReportPhoto({ reportId: 51, expectedRevision: 2, photoId: 3 }, actor)).toEqual({ revision: 3 });
  });
  it("finalize blocks incomplete assessments, then increments immutable finalized report", async () => {
    mockDatabase(); await expect(finalizeSiteReport({ reportId: 51, expectedRevision: 1 }, actor)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    const content = blankSiteReportContent("esq"); content.items.forEach(item => item.status = "NA");
    const { report } = mockDatabase({ report: { ...baseReport, contentJson: JSON.stringify(content) } });
    expect(await finalizeSiteReport({ reportId: 51, expectedRevision: 1 }, actor)).toEqual({ revision: 2 }); expect(report.status).toBe("finalized"); expect(report.finalizedAt).toBeTypeOf("number");
  });
  it("copy cannot cross project, company or report type", async () => {
    for (const change of [{ projectId: 13 }, { companyId: 3 }, { type: "iaq" }]) {
      const { inserts } = mockDatabase({ report: { ...baseReport, ...change } });
      await expect(createSiteReport({ projectId: 12, companyId: 2, type: "esq", cadence: "monthly", periodStart: start, periodEnd: end, copyFromId: 51 }, actor)).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(inserts).toEqual([]);
    }
  });
});

describe("site report router and upload security", () => {
  const access = () => ({ assertProjectAccess: vi.fn().mockResolvedValue({ id: 12, code: "SIN02", name: "Project", active: 1, enabledModules: '["ficha"]' }), assertProjectModuleAccess: vi.fn().mockResolvedValue({}) });
  const caller = (role: string, deps = access(), companyId = 2) => createLeedSiteReportsRouter(deps).createCaller({ user: { ...actor, role, companyId }, req: { headers: {} }, res: {} } as TrpcContext);
  it("rejects EEP and unrelated roles before reading report data", async () => {
    const { queries } = mockDatabase();
    for (const role of ["ee_partner", "rap", "observador", "user"]) await expect(caller(role).list({ projectId: 12 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(queries).toEqual([]);
  });
  it("RAA, PM and DO cannot author reports even if project access is granted", async () => {
    for (const role of ["raa", "pm", "dono_obra"]) await expect(caller(role).create({ projectId: 12, companyId: 2, type: "esq", cadence: "monthly", periodStart: start, periodEnd: end })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("EE cannot target another company through list or get", async () => {
    mockDatabase(); await expect(caller("ee").list({ projectId: 12, companyId: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller("ee", access(), 3).get({ reportId: 51 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("manual schedule saves monthly/fortnightly preferences and exact due date with a transaction audit", async () => {
    const { inserts } = mockDatabase();
    vi.mocked(getUserById).mockResolvedValue({ ...actor, accountStatus: "active" } as User);
    const deps = access();
    await expect(caller("ee", deps).configureSchedule({ projectId: 12, type: "iaq", cadence: "fortnightly", nextDueAt: start, responsibleId: 9 })).resolves.toEqual({ success: true });
    expect(inserts.find(row => row.table === "leed_site_report_settings")?.values).toMatchObject({ projectId: 12, companyId: 2, type: "iaq", cadence: "fortnightly", dueAt: start, responsibleId: 9 });
    expect(inserts.find(row => row.table === "audit_log")?.values.action).toBe("leed_site_report_settings");
    await expect(caller("ee").configureSchedule({ projectId: 12, type: "iaq", cadence: "monthly", nextDueAt: null, responsibleId: null })).resolves.toEqual({ success: true });
  });
  it("schedule rejects other-company, EEP, inactive or unauthorized responsible users", async () => {
    for (const responsible of [{ ...actor, companyId: 3 }, { ...actor, role: "ee_partner" }, { ...actor, accountStatus: "disabled" }, { ...actor, role: "raa" }]) {
      const { inserts } = mockDatabase();
      vi.mocked(getUserById).mockResolvedValue({ accountStatus: "active", ...responsible } as User);
      await expect(caller("ee").configureSchedule({ projectId: 12, type: "iaq", cadence: "monthly", nextDueAt: null, responsibleId: 9 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(inserts).toEqual([]);
    }
  });
  it("reports require ficha module, reject SIN01, and honor dependency project rejection", async () => {
    mockDatabase(); const deps = access(); await caller("raa", deps).get({ reportId: 51 });
    expect(deps.assertProjectModuleAccess).toHaveBeenCalledWith(expect.objectContaining({ role: "raa" }), 12, "ficha");
    deps.assertProjectAccess.mockResolvedValue({ id: 12, code: "SIN01", enabledModules: '["ficha"]' });
    await expect(caller("raa", deps).get({ reportId: 51 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    deps.assertProjectAccess.mockRejectedValue(new Error("blocked")); await expect(caller("raa", deps).get({ reportId: 51 })).rejects.toThrow("blocked");
  });
  it("sanitizes filenames and rejects malformed base64, non-images and MIME spoofing", async () => {
    expect(siteReportSafeFilename("../../evil<script>.jpg", "image/png")).toBe("evil_script_.png");
    await expect(prepareSiteReportUpload("broken!", "image/png")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(prepareSiteReportUpload(Buffer.from("<script>alert(1)</script>").toString("base64"), "image/png")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const png = await sharp({ create: { width: 5, height: 5, channels: 3, background: "white" } }).png().toBuffer();
    await expect(prepareSiteReportUpload(png.toString("base64"), "image/jpeg")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const safe = await prepareSiteReportUpload(png.toString("base64"), "image/png"); expect((await sharp(safe).metadata()).format).toBe("png");
  });
});
