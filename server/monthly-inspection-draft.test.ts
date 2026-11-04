import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { readFileSync } from "node:fs";
import { monthlyText } from "../client/src/lib/monthly-inspection-text";

vi.mock("./db", () => ({ getDb: vi.fn() }));
import { getDb } from "./db";
import { saveMonthlyReport } from "./monthly-inspection-data";

function setup() {
  const report = { id: 51, projectId: 12, status: "draft", revision: 1, conclusion: "", updatedAt: 1 };
  const items = [91, 92].map(id => ({ id, reportId: 51, status: "pendente", comment: "" }));
  const dialect = new MySqlDialect();
  const writes: string[] = [];
  const db: any = {
    transaction: (callback: any) => callback(db),
    select: () => {
      let table = ""; let predicate: any;
      const query: any = {
        from: (value: any) => { table = getTableName(value); return query; },
        where: (value: any) => { predicate = value; return query; },
        orderBy: () => query,
        for: () => query,
        then: (resolve: any, reject: any) => {
          const params = predicate ? dialect.sqlToQuery(predicate).params : [];
          const rows = table === "monthly_inspection_reports" && params[0] === report.id ? [report]
            : table === "monthly_inspection_items" && params[0] === report.id ? items : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return query;
    },
    update: (value: any) => ({ set: (values: any) => ({ where: async (predicate: any) => {
      const table = getTableName(value);
      const params = dialect.sqlToQuery(predicate).params;
      writes.push(table);
      if (table === "monthly_inspection_reports" && params[0] === report.id) Object.assign(report, values);
      if (table === "monthly_inspection_items") {
        const item = items.find(row => row.id === params[0] && row.reportId === params[1]);
        if (item) Object.assign(item, values);
      }
    } }) }),
    insert: () => { throw new Error("Saving a draft must not insert a final revision"); },
    delete: () => { throw new Error("Saving a draft must not delete photos or items"); },
  };
  vi.mocked(getDb).mockResolvedValue(db);
  return { report, items, writes };
}

beforeEach(() => vi.clearAllMocks());
describe("explicit monthly draft saving", () => {
  it("saves an unfinished measure with an empty comment, without finalizing or modifying evidence", async () => {
    const { report, items, writes } = setup();
    const result = await saveMonthlyReport({ reportId: 51, expectedRevision: 1, items: [{ itemId: 91, status: "pendente", comment: "" }], conclusion: "" }, 8);
    expect(result).toEqual({ success: true, revision: 1 });
    expect(report.status).toBe("draft");
    expect(report.updatedAt).toBeGreaterThan(1);
    expect(items).toEqual(expect.arrayContaining([expect.objectContaining({ id: 92, status: "pendente", comment: "" })]));
    expect(writes).toEqual(["monthly_inspection_items", "monthly_inspection_reports"]);
  });
  it("can save with no completed items and resume editing the same draft later", async () => {
    const { report, items } = setup();
    await saveMonthlyReport({ reportId: 51, expectedRevision: 1, items: [], conclusion: "Work in progress" }, 8);
    await saveMonthlyReport({ reportId: 51, expectedRevision: 1, items: [{ itemId: 91, status: "C", comment: "Reviewed on site" }] }, 8);
    expect(report).toMatchObject({ id: 51, status: "draft", revision: 1, conclusion: "Work in progress" });
    expect(items[0]).toMatchObject({ status: "C", comment: "Reviewed on site" });
    expect(items[1].status).toBe("pendente");
  });
  it("rejects a stale revision before overwriting a draft", async () => {
    const { writes } = setup();
    await expect(saveMonthlyReport({ reportId: 51, expectedRevision: 2, items: [] }, 8)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(writes).toEqual([]);
  });
  it("rejects a foreign item before changing any draft content", async () => {
    const { writes } = setup();
    await expect(saveMonthlyReport({ reportId: 51, expectedRevision: 1, items: [{ itemId: 999, status: "pendente", comment: "" }] }, 8)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(writes).toEqual([]);
  });
  it("exposes the explicit draft action at the top and bottom, with distinct saving and confirmation messages", () => {
    const page = readFileSync(new URL("../client/src/pages/MonthlyInspection.tsx", import.meta.url), "utf8");
    expect(page.match(/onClick={saveDraftNow}/g)).toHaveLength(2);
    expect(page).toContain('tx("draftHelp")');
    expect(monthlyText("pt", "save")).toBe("Guardar rascunho");
    expect(monthlyText("en", "save")).toBe("Save draft");
    expect(monthlyText("pt", "saved")).toContain("continuar mais tarde");
    expect(monthlyText("en", "savingDraft")).toBe("Saving draft…");
  });
});
