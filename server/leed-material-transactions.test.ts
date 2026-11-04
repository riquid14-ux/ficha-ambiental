import { beforeEach, describe, expect, it, vi } from "vitest";
const setup = vi.hoisted(() => ({ database: null as any }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: () => setup.database }));
vi.mock("drizzle-orm", async importOriginal => ({ ...await importOriginal<typeof import("drizzle-orm")>(), eq: (column: any, value: any) => ({ column, value }), and: (...conditions: any[]) => ({ conditions }) }));
import * as db from "./db";
import { leedMaterials, leedMaterialDocuments, leedMaterialEvents, leedCertifications, leedTasks } from "../drizzle/schema";
let rows: Map<any, any[]>; let failEvent = false; let nextId = 100;
const actor = { id: 7, name: "Human assessor" };
function matches(row: any, filter: any): boolean { return filter?.conditions ? filter.conditions.every((item: any) => matches(row, item)) : !filter || row[filter.column.name] === filter.value; }
function fakeDatabase() {
  const database: any = {
    select: () => ({ from: (table: any) => {
      let filter: any; let limit = Infinity;
      const query: any = { where: (value: any) => { filter = value; return query; }, limit: (value: number) => { limit = value; return query; }, for: () => query, orderBy: () => query, then: (resolve: any, reject: any) => Promise.resolve((rows.get(table) || []).filter(row => matches(row, filter)).slice(0, limit).map(row => ({ ...row }))).then(resolve, reject) };
      return query;
    } }),
    insert: (table: any) => ({ values: async (value: any) => {
      if (failEvent && table === leedMaterialEvents) throw new Error("Event insert failure");
      const id = nextId++; const list = rows.get(table) || []; list.push({ id, ...value }); rows.set(table, list); return [{ insertId: id }];
    } }),
    update: (table: any) => ({ set: (patch: any) => ({ where: async (filter: any) => {
      rows.set(table, (rows.get(table) || []).map(row => matches(row, filter) ? { ...row, ...patch } : row));
    } }) }),
    transaction: async (fn: any) => {
      const before = new Map(Array.from(rows.entries()).map(([table, list]) => [table, list.map(row => ({ ...row }))]));
      try { return await fn(database); } catch (error) { rows = before; throw error; }
    },
  };
  return database;
}
beforeEach(() => {
  process.env.DATABASE_URL = "mysql://mock-only/not-a-real-database";
  rows = new Map(); failEvent = false;
  rows.set(leedMaterials, [{ id: 11, certificationId: 21, productName: "Old product", technicalStatus: "conform", assessorConclusion: "Human original conclusion", assessorConfidence: null }]);
  rows.set(leedMaterialDocuments, [{ id: 41, materialId: 11, fileKey: "old.pdf", analysisStatus: "completed", analysisJson: '{"summary":"Previous result"}', analysedAt: new Date("2026-01-01") }]);
  rows.set(leedCertifications, [{ id: 21 }]);
  if (!setup.database) setup.database = fakeDatabase();
});
describe("LEED append-only material history transactions", () => {
  it("records the complete prior human conclusion when identity is updated", async () => {
    await db.updateLeedMaterial(11, { productName: "New product", technicalStatus: "evidence_pending", assessorConclusion: null }, actor);
    const event = rows.get(leedMaterialEvents)![0]; const snapshot = JSON.parse(event.snapshotJson);
    expect(event).toMatchObject({ materialId: 11, certificationId: 21, actorId: 7, eventType: "updated" });
    expect(snapshot.before.assessorConclusion).toBe("Human original conclusion"); expect(snapshot.after.assessorConclusion).toBeNull();
    expect(rows.get(leedMaterialDocuments)).toHaveLength(1);
  });
  it("keeps every uploaded document and prior conclusion, plus upload snapshots", async () => {
    await db.createLeedMaterialDocument({ materialId: 11, documentType: "epd", fileKey: "new.pdf", filename: "new.pdf", fileSize: 100, mimeType: "application/pdf", uploadedBy: 7 }, actor);
    expect(rows.get(leedMaterialDocuments)).toHaveLength(2); expect(rows.get(leedMaterialDocuments)![0].fileKey).toBe("old.pdf");
    expect(rows.get(leedMaterials)![0]).toMatchObject({ technicalStatus: "under_review", assessorConclusion: "Human original conclusion" });
    const snapshot = JSON.parse(rows.get(leedMaterialEvents)![0].snapshotJson);
    expect(snapshot.before.technicalStatus).toBe("conform"); expect(snapshot.document.fileKey).toBe("new.pdf");
  });
  it("preserves completed analysis when queued or failed and records each reanalysis", async () => {
    await db.recordLeedMaterialDocumentAnalysis(41, { analysisStatus: "queued", analysisJson: null, analysedAt: null }, actor, "analysis_started");
    await db.recordLeedMaterialDocumentAnalysis(41, { analysisStatus: "failed", analysisJson: "failure" }, actor, "analysis_failed");
    expect(rows.get(leedMaterialDocuments)![0].analysisJson).toBe('{"summary":"Previous result"}');
    await db.recordLeedMaterialDocumentAnalysis(41, { analysisStatus: "completed", analysisJson: '{"summary":"New result"}' }, actor, "analysis_completed");
    const events = rows.get(leedMaterialEvents)!;
    expect(events.map(row => row.eventType)).toEqual(["analysis_started", "analysis_failed", "analysis_completed"]);
    expect(JSON.parse(events[2].snapshotJson).beforeDocument.analysisJson).toBe('{"summary":"Previous result"}');
    expect(rows.get(leedMaterials)![0].assessorConclusion).toBe("Human original conclusion");
    expect(rows.get(leedMaterials)![0].technicalStatus).toBe("conform");
  });
  it("rolls back material writes if history insertion fails", async () => {
    failEvent = true;
    await expect(db.updateLeedMaterial(11, { productName: "New product" }, actor)).rejects.toThrow("Event insert failure");
    expect(rows.get(leedMaterials)![0].productName).toBe("Old product");
  });
  it("creates a material and event atomically", async () => {
    const id = await db.createLeedMaterial({ certificationId: 21, buildingArea: "estrutura", elementName: "Actual supplied item", creditIdsJson: "[]", createdBy: 7 }, actor);
    expect(rows.get(leedMaterials)!.find(row => row.id === id)).toBeDefined();
    expect(rows.get(leedMaterialEvents)![0]).toMatchObject({ materialId: id, eventType: "created" });
  });
  it("deduplicates checklist identifiers even after the display title changes", async () => {
    rows.set(leedTasks, [{ id: 51, certificationId: 21, title: "[LEED-CHECK:design-test] Human renamed title" }]);
    const templates = [{ id: "design-test", stage: "design" as const, title: { pt: "Original title", en: "Title" }, evidence: { pt: "Evidence", en: "Evidence" }, responsible: { pt: "PM", en: "PM" } }];
    await expect(db.seedLeedDeliveryChecklist(21, templates, actor)).resolves.toMatchObject({ created: 0 });
    expect(rows.get(leedTasks)).toHaveLength(1);
  });
});
