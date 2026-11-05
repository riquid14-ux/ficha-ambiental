import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName, sql } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { User } from "../drizzle/schema";
vi.mock("./db", () => ({ getDb: vi.fn(), getUserById: vi.fn() }));
import { getDb } from "./db";
import { createLeedSiteReportsRouter } from "./leed-site-reports-router";
import {
  enrichSiteReportList,
  getSiteReportPhotoSummaries,
  listSiteReports,
} from "./leed-site-reports-data";
import { blankSiteReportContent } from "../shared/leed-site-reports-templates";
import type { TrpcContext } from "./_core/context";

const dialect = new MySqlDialect();
const start = Date.UTC(2026, 10, 1);
const baseReport = {
  id: 51,
  projectId: 12,
  companyId: 2,
  type: "esq",
  cadence: "monthly",
  periodStart: start,
  periodEnd: Date.UTC(2026, 11, 1) - 1,
  reportNumber: 1,
  status: "draft",
  revision: 1,
  contentJson: JSON.stringify(blankSiteReportContent("esq")),
  copiedFromId: null,
  createdBy: 9,
  updatedBy: 9,
  createdAt: start,
  updatedAt: start,
  finalizedAt: null,
};
const actor = {
  id: 9,
  role: "ee",
  companyId: 2,
  name: "EE",
  fullName: null,
} as User;
function deps() {
  return {
    assertProjectAccess: vi
      .fn()
      .mockResolvedValue({
        id: 12,
        code: "SIN02",
        active: 1,
        enabledModules: '["ficha"]',
      }),
    assertProjectModuleAccess: vi.fn().mockResolvedValue({}),
  };
}
function caller(role = "ee", access = deps(), companyId: number | null = 2) {
  return createLeedSiteReportsRouter(access).createCaller({
    user: { ...actor, role, companyId },
    req: { headers: {} },
    res: {},
  } as TrpcContext);
}
function mockDb(
  options: {
    reports?: any[];
    companies?: any[];
    settings?: any[];
    photoSummaries?: any[];
  } = {}
) {
  const queries: {
    table: string;
    sql: string;
    params: unknown[];
    fields: any;
    group: any;
    limit: number | null;
    selection: string;
  }[] = [];
  const db: any = {
    select(fields?: any) {
      let table = "",
        predicate: any,
        group: any,
        limit: number | null = null;
      const query: any = {
        from(value: any) {
          table = getTableName(value);
          return query;
        },
        innerJoin() {
          return query;
        },
        where(value: any) {
          predicate = value;
          return query;
        },
        orderBy() {
          return query;
        },
        groupBy(value: any) {
          group = value;
          return query;
        },
        limit(value: number) {
          limit = value;
          return query;
        },
        then(resolve: any, reject: any) {
          const selection = fields
            ? Object.values(fields)
                .map((field: any) => dialect.sqlToQuery(sql`${field}`).sql)
                .join(", ")
            : "*";
          queries.push({
            table,
            ...(predicate
              ? dialect.sqlToQuery(predicate)
              : { sql: "", params: [] }),
            fields,
            group,
            limit,
            selection,
          });
          const rows =
            table === "companies"
              ? (options.companies ?? [
                  {
                    company: {
                      id: 2,
                      name: "EE",
                      companyType: "ee",
                      active: 1,
                    },
                  },
                ])
              : table === "leed_site_reports"
                ? (options.reports ?? [baseReport])
                : table === "leed_site_report_settings"
                  ? (options.settings ?? [])
                  : table === "leed_site_report_photos"
                    ? (options.photoSummaries ?? [])
                    : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return query;
    },
  };
  vi.mocked(getDb).mockResolvedValue(db);
  return queries;
}
beforeEach(() => vi.clearAllMocks());

describe("authorized dashboard enrichment and efficient list payload", () => {
  it("EE scope and active company predicates remain in place before content/photo enrichment", async () => {
    const queries = mockDb({
      reports: [
        baseReport,
        { ...baseReport, id: 52, companyId: 3, contentJson: "not valid" },
      ],
      settings: [
        { companyId: 2, dueAt: start },
        { companyId: 3, dueAt: start },
      ],
    });
    const result = await caller().list({ projectId: 12 });
    expect(result.reports.map(row => row.id)).toEqual([51]);
    expect(result.settings).toHaveLength(1);
    const companies = queries.find(row => row.table === "companies")!;
    expect(companies.sql).toContain("`companies`.`active` = ?");
    expect(companies.sql).toContain("`companies`.`companyType` = ?");
    expect(companies.params).toEqual(expect.arrayContaining([12, 1, "ee", 2]));
    for (const table of ["leed_site_reports", "leed_site_report_settings"]) {
      const query = queries.find(row => row.table === table)!;
      expect(query.sql).toContain("`projectId` = ?");
      expect(query.sql).toContain("`companyId` = ?");
      expect(query.sql).toContain("`companyId` in (?)");
      expect(query.params).toEqual([12, 2, 2]);
    }
    const photos = queries.filter(
      row => row.table === "leed_site_report_photos"
    );
    expect(photos).toHaveLength(1);
    expect(photos[0].params).toEqual([51]);
    expect(photos[0].params).not.toContain(52);
    expect(result.reports[0]).not.toHaveProperty("contentJson");
    expect(result.reports[0]).toMatchObject({
      revision: 1,
      createdBy: 9,
      updatedBy: 9,
      createdAt: start,
      updatedAt: start,
      finalizedAt: null,
    });
  });
  it("readers see only active authorized company rows and do not acquire new responsible PII", async () => {
    for (const role of ["raa", "pm", "dono_obra"]) {
      const queries = mockDb({
        reports: [baseReport, { ...baseReport, id: 66, companyId: 4 }],
      });
      const result = await caller(role).list({ projectId: 12 });
      expect(result.reports).toHaveLength(1);
      expect(result.responsibles).toEqual([]);
      expect(result.canCreate).toBe(false);
      expect(queries.some(row => row.table === "users")).toBe(false);
    }
  });
  it("one grouped query handles several reports and returns only counts, never URLs/keys/captions/bytes", async () => {
    const queries = mockDb({
      photoSummaries: [
        {
          reportId: 51,
          photos: "4",
          uniquePhotos: "2",
          completePhotos: "1",
          invalidForFinalizePhotos: "2",
        },
      ],
    });
    const result = await enrichSiteReportList([
      baseReport,
      { ...baseReport, id: 52 },
    ] as any);
    const query = queries.find(row => row.table === "leed_site_report_photos")!;
    expect(queries).toHaveLength(1);
    expect(query.params).toEqual([51, 52]);
    expect(query.limit).toBe(2);
    expect(query.group).toBeDefined();
    expect(Object.keys(query.fields)).toEqual([
      "reportId",
      "photos",
      "uniquePhotos",
      "completePhotos",
      "invalidForFinalizePhotos",
    ]);
    expect(query.selection).toContain(
      "count(distinct `leed_site_report_photos`.`fileKey`)"
    );
    expect(query.selection).toContain("`caption`");
    expect(query.selection).toContain("`takenAt`");
    expect(query.selection).toContain("`location`");
    expect(query.selection).not.toContain("`url`");
    expect(query.selection).not.toContain("`filename`");
    expect(result[0].insight).toMatchObject({
      photos: 4,
      uniquePhotos: 2,
      completePhotos: 1,
      missingPhotoMetadata: 3,
      readyToFinalize: false,
    });
    const payload = JSON.stringify(result);
    for (const prohibited of [
      "contentJson",
      "fileKey",
      "filename",
      "mimeType",
      '"url"',
      "invalidForFinalizePhotos",
    ])
      expect(payload).not.toContain(prohibited);
    expect(result[1].insight.photos).toBe(0);
  });
  it("does not query photos/reports/settings for empty allowed scope and deduplicates IDs", async () => {
    const queries = mockDb({ companies: [] });
    expect(await listSiteReports(12, undefined, [])).toEqual({
      reports: [],
      settings: [],
    });
    expect(queries).toEqual([]);
    expect(await getSiteReportPhotoSummaries([])).toEqual([]);
    expect(queries).toEqual([]);
    expect((await caller("raa").list({ projectId: 12 })).reports).toEqual([]);
    expect(queries.map(row => row.table)).toEqual(["companies"]);
    await getSiteReportPhotoSummaries([51, 51, 52]);
    expect(queries.at(-1)).toMatchObject({ params: [51, 52], limit: 2 });
  });
  it("rejects unauthorized company, missing EE company and project/module access before any aggregate query", async () => {
    for (const [role, companyId, input] of [
      ["ee", 2, { projectId: 12, companyId: 3 }],
      ["ee", null, { projectId: 12 }],
    ] as const) {
      const queries = mockDb();
      await expect(
        caller(role, deps(), companyId).list(input)
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(queries).toEqual([]);
    }
    const queries = mockDb({ companies: [] });
    await expect(
      caller("admin").list({ projectId: 12, companyId: 3 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(queries.some(row => row.table === "leed_site_report_photos")).toBe(
      false
    );
    const access = deps();
    access.assertProjectModuleAccess.mockRejectedValue(new Error("no module"));
    const other = mockDb();
    await expect(caller("raa", access).list({ projectId: 12 })).rejects.toThrow(
      "no module"
    );
    expect(other).toEqual([]);
  });
  it("get still retains full persisted report content and metadata", async () => {
    mockDb();
    const result = await caller("raa").get({ reportId: 51 });
    expect(result.report.contentJson).toBe(baseReport.contentJson);
    expect(result.content.items).toHaveLength(56);
  });
});
