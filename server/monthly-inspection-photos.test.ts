import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { candidateSourceKey, isCandidateSelected, monthlyPhotoMime, type MonthlyCandidate } from "../shared/monthly-inspection";

vi.mock("./db", () => ({ getDb: vi.fn() }));
import { getDb } from "./db";
import { getMonthlyCandidates, insertMonthlyEvidence } from "./monthly-inspection-data";
import { prepareMonthlyPhoto, exportMonthlyCompilation } from "./monthly-inspection-export";
import { compileMonthlySnapshots } from "../shared/monthly-inspection";

const report = { id: 51, projectId: 12, year: 2026, month: 11, status: "draft", revision: 1 };
const measure = { id: 201, projectId: 12, catalogueScope: "weekly", sectionId: 20, number: "1", orderIndex: 0 };
const section = { id: 20, projectId: 12, catalogueScope: "weekly", orderIndex: 0 };
function photo(change: Partial<MonthlyCandidate> = {}): MonthlyCandidate {
  return { id: 7, sourceKind: "file", responseId: 90, measureId: 201, submissionId: 10, fileKey: "files/10/photo.jpg", url: "/api/storage/object/files/10/photo.jpg", filename: "photo.jpg", mimeType: "image/jpeg", weekYear: 2026, weekNumber: 45, sourceStatus: "approved", measureNumber: "1", companyName: "GC1", ...change };
}
function mockDatabase(images: MonthlyCandidate[] = [], files: MonthlyCandidate[] = [], selected: any[] = []) {
  const queries: { table: string; sql: string; params: unknown[] }[] = [];
  const inserted: any[] = [];
  const dialect = new MySqlDialect();
  const db: any = {
    select: (fields?: any) => {
      let table = ""; let predicate: any;
      const query: any = {
        from: (value: any) => { table = getTableName(value); return query; },
        innerJoin: () => query,
        orderBy: () => query,
        for: () => query,
        where: (value: any) => { predicate = value; return query; },
        then: (resolve: any, reject: any) => {
          const rendered = predicate ? dialect.sqlToQuery(predicate) : { sql: "", params: [] };
          queries.push({ table, ...rendered });
          const rows = table === "measures" ? [measure]
            : table === "sections" ? [section]
            : table === "monthly_inspection_reports" ? [report]
            : table === "monthly_inspection_items" ? [{ id: 91, reportId: 51 }]
            : table === "monthly_inspection_evidence" ? selected.map(evidence => fields?.evidence ? { evidence } : evidence)
            : table === "evidence_images" ? images
            : table === "evidence_files" ? files : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return query;
    },
    transaction: (callback: any) => callback(db),
    insert: () => ({ values: async (values: any) => { inserted.push(values); return [{ insertId: 100 }]; } }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
  vi.mocked(getDb).mockResolvedValue(db);
  return { db, queries, inserted };
}

beforeEach(() => vi.clearAllMocks());
describe("monthly GC photo sources", () => {
  it("lists current evidence_files uploads alongside legacy image imports, without colliding IDs", async () => {
    const { queries } = mockDatabase([photo({ sourceKind: "image", fileKey: "evidence/10/old.png", mimeType: "image/png" })], [photo()]);
    const candidates = await getMonthlyCandidates(report);
    expect(candidates.map(candidateSourceKey)).toEqual(["image:7", "file:7"]);
    expect(queries.some(q => q.table === "evidence_files")).toBe(true);
    expect(queries.some(q => q.table === "evidence_images")).toBe(true);
  });
  it("both tables use the same explicit project, weekly scope, permitted IDs, statuses and deletion guards", async () => {
    const { queries } = mockDatabase([], [photo()]);
    await getMonthlyCandidates(report);
    for (const table of ["evidence_files", "evidence_images"]) {
      const query = queries.find(q => q.table === table)!;
      expect(query.sql).toContain("`weekly_submissions`.`projectId` = ?");
      expect(query.sql).toContain("`measures`.`id` in");
      expect(query.sql).toContain("`measures`.`catalogueScope` = ?");
      expect(query.sql).toContain("`sections`.`catalogueScope` = ?");
      expect(query.sql).toContain("`weekly_submissions`.`deletedAt` is null");
      expect(query.params).toContain(12);
      expect(query.params).toContain(201);
      expect(query.params.filter(p => p === "weekly")).toHaveLength(2);
      expect(query.params).toEqual(expect.arrayContaining(["submitted", "under_review", "approved"]));
      expect(query.params).not.toContain("draft");
      expect(query.params).not.toContain("dcape");
    }
  });
  it("keeps only raster photos in the selected month and safe storage references", async () => {
    mockDatabase([], [photo(), photo({ id: 8, mimeType: "application/pdf", filename: "report.pdf" }), photo({ id: 9, weekNumber: 40 }), photo({ id: 10, fileKey: "files/../foreign.jpg" })]);
    expect((await getMonthlyCandidates(report)).map(p => p.id)).toEqual([7]);
  });
  it("recovers missing legacy image MIME and deduplicates the same original recorded in both tables", async () => {
    mockDatabase([photo({ sourceKind: "image", mimeType: null })], [photo({ mimeType: "image/jpg" })]);
    const candidates = await getMonthlyCandidates(report);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ sourceKind: "file", mimeType: "image/jpeg" });
  });
  it("resolves an explicitly selected file only in evidence_files and preserves its source provenance", async () => {
    const { queries, inserted } = mockDatabase([], [photo()], [{ itemId: 91, fileKey: "monthly-inspection/12/51/own.png", sourceEvidenceId: null, sourceFileId: null }]);
    await insertMonthlyEvidence(51, 1, 91, 8, undefined, 7, "Real GC caption", "file");
    expect(queries.filter(q => q.table === "evidence_images")).toHaveLength(0);
    expect(inserted[0]).toMatchObject({ sourceEvidenceId: null, sourceFileId: 7, sourceSubmissionId: 10, sourceResponseId: 90, sourceMeasureId: 201, sourceStatus: "approved", fileKey: "files/10/photo.jpg" });
  });
  it("rejects a duplicate GC original even when it is selected through the other source table", async () => {
    const { inserted } = mockDatabase([], [photo()], [{ itemId: 91, fileKey: "files/10/photo.jpg", sourceEvidenceId: 3, sourceFileId: null }]);
    await expect(insertMonthlyEvidence(51, 1, 91, 8, undefined, 7, "", "file")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(inserted).toEqual([]);
  });
  it("does not mistake a legacy image ID for the same numeric file ID", () => {
    const selected = [{ sourceEvidenceId: 7, sourceFileId: null, fileKey: "evidence/old.jpg" }] as any;
    expect(isCandidateSelected(photo(), selected)).toBe(false);
    expect(isCandidateSelected(photo({ sourceKind: "image" }), selected)).toBe(true);
    expect(isCandidateSelected(photo(), [{ sourceFileId: 7 }] as any)).toBe(true);
  });
  it("never treats SVG, PDF or HTML as photos based on an image-like filename", () => {
    for (const mime of ["image/svg+xml", "application/pdf", "text/html"]) expect(monthlyPhotoMime(mime, "test.jpg", "files/test.jpg")).toBeNull();
    expect(monthlyPhotoMime(null, "test.jpeg", "files/test.jpeg")).toBe("image/jpeg");
    expect(monthlyPhotoMime("image/webp", "test.webp", "files/test.webp")).toBe("image/webp");
  });
});

describe("bounded monthly raster export and visible GC controls", () => {
  it.each(["webp", "gif"] as const)("converts %s only in memory for the Word while preserving the original input", async format => {
    const original = await sharp({ create: { width: 4, height: 2, channels: 3, background: "#126647" } })[format]().toBuffer();
    const before = Buffer.from(original);
    const output = await prepareMonthlyPhoto(original, `image/${format}`);
    expect(output.mimeType).toBe("image/png");
    expect(output.dimension).toEqual({ width: 4, height: 2 });
    expect(original.equals(before)).toBe(true);
    await expect(prepareMonthlyPhoto(original, format === "gif" ? "image/webp" : "image/gif")).rejects.toThrow("MIME mismatch");
  });
  it("exports GC files and own inspection photos together without overwriting either origin", async () => {
    const png = await sharp({ create: { width: 4, height: 2, channels: 3, background: "#126647" } }).png().toBuffer();
    const photos = [
      { id: 1, itemId: 91, fileKey: "files/10/photo.png", filename: "GC.png", mimeType: "image/png", sourceFileId: 7, sourceStatus: "approved", caption: "GC photo" },
      { id: 2, itemId: 91, fileKey: "monthly-inspection/12/51/own.png", filename: "RAA.png", mimeType: "image/png", sourceFileId: null, sourceStatus: null, caption: "Inspection photo" },
    ];
    const compiled = compileMonthlySnapshots({ id: 12, code: "SIN02", name: "SIN02" }, { startMonth: "2026-11", endMonth: "2026-11" }, [{ formatVersion: 1, report: { ...report, status: "finalized" }, items: [{ id: 91, catalogId: 20, numberSnapshot: "1", descriptionSnapshot: "Weekly measure", sectionNameSnapshot: "Construction", status: "C", comment: "Observed" }], evidence: photos }] as any);
    expect(compiled.measures[0].evidence.map(p => p.fileKey)).toEqual(photos.map(p => p.fileKey));
    const result = await exportMonthlyCompilation(compiled, "pt", async () => png);
    expect(result.warnings).toEqual([]);
    expect(Buffer.from(result.base64, "base64").subarray(0, 2).toString()).toBe("PK");
  });
  it("shows GC gallery before selected and own photos, with company/week filters and distinct source IDs", () => {
    const page = readFileSync(new URL("../client/src/pages/MonthlyInspection.tsx", import.meta.url), "utf8");
    const gallery = readFileSync(new URL("../client/src/components/MonthlyPhotoSources.tsx", import.meta.url), "utf8");
    expect(page.indexOf("<MonthlyPhotoSources")).toBeLessThan(page.indexOf('tx(canEdit ? "selectedPhotos"'));
    expect(page).toContain('sourceKind: photo.sourceKind ?? "image"');
    expect(page).toContain("photo.sourceEvidenceId || photo.sourceFileId");
    expect(gallery).toContain("photo.measureId === mappedMeasureId");
    expect(gallery).toContain('tx("gcCompany")');
    expect(gallery).toContain('tx("gcWeek")');
    expect(gallery).toContain("isCandidateSelected(photo, selected)");
    expect(gallery).toContain('"noGcMonthPhotos"');
  });
});
