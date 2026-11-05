import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import yauzl from "yauzl";
import { XMLParser } from "fast-xml-parser";
import {
  blankSiteReportContent,
  getSiteReportTemplate,
  SITE_REPORT_MODEL_FIELDS,
  siteReportSignoffKey,
} from "../shared/leed-site-reports-templates";
import {
  isoWeekMonday,
  normalizeFcNumber,
  siteReportContentSchema,
  sourceWeekOverlapsPeriod,
} from "../shared/leed-site-reports";

function zipEntry(buffer: Buffer, filename: string): Promise<string> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return reject(error);
      zip.on("error", reject);
      zip.on("end", () => reject(new Error(`Missing ${filename}`)));
      zip.on("entry", entry => {
        if (entry.fileName !== filename) return zip.readEntry();
        zip.openReadStream(entry, (error, stream) => {
          if (error || !stream) return reject(error);
          const chunks: Buffer[] = [];
          stream.on("data", chunk => chunks.push(Buffer.from(chunk)));
          stream.on("error", reject);
          stream.on("end", () => {
            resolve(Buffer.concat(chunks).toString());
            zip.close();
          });
        });
      });
      zip.readEntry();
    });
  });
}
const parser = new XMLParser({ trimValues: false, parseTagValue: false });
function text(xml: string) {
  return Array.from(
    xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g),
    match => parser.parse(`<v>${match[1]}</v>`).v
  ).join("");
}
function tables(xml: string): string[][][] {
  return Array.from(
    xml.matchAll(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g),
    table =>
      Array.from(
        table[0].matchAll(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g),
        row =>
          Array.from(
            row[0].matchAll(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g),
            cell =>
              Array.from(
                cell[0].matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g),
                p => text(p[0])
              ).join("\n")
          )
      )
  );
}

describe("source-faithful LEED site report templates", () => {
  it.each(["esq", "iaq"] as const)(
    "preserves every %s source item, number and exact decimal reference",
    async type => {
      const filename =
        type === "esq" ? "ESQPLANSIN02.docx" : "IAQPLANSIN02.docx";
      const xml = await zipEntry(
        readFileSync(
          new URL(
            `../docs/templates/leed-site-reports/${filename}`,
            import.meta.url
          )
        ),
        "word/document.xml"
      );
      const source = tables(xml);
      const sourceChecklist = source.filter(table => table[0][0] === "#");
      const template = getSiteReportTemplate(type);
      expect(template.groups).toHaveLength(7);
      for (const [index, table] of sourceChecklist.entries()) {
        expect(template.groups[index].items).toEqual(
          table.slice(1).map(row => ({
            number: Number(row[0].replace(/\s/g, "")),
            text: row[1].trim(),
            fcRefs:
              row[2].trim() === "—"
                ? []
                : row[2]
                    .replace(/^FC\s*/, "")
                    .split(",")
                    .map(ref => ref.trim()),
          }))
        );
        expect(text(xml)).toContain(template.groups[index].titleEn);
      }
      const items = template.groups.flatMap(group => group.items);
      expect(items.map(item => item.number)).toEqual(
        Array.from({ length: type === "esq" ? 56 : 38 }, (_, i) => i + 1)
      );
      expect(template.indicatorLabels).toEqual(
        source
          .find(table => table[0][0].startsWith("Indicator"))!
          .slice(1)
          .map(row => row[0])
      );
      expect(template.logColumns).toEqual(
        source.find(table =>
          ["LER code", "AHU / unit ref."].includes(table[0][0])
        )![0]
      );
      expect(template.attachmentLabels).toEqual(
        source
          .find(table => table[0][1] === "Attachment")!
          .slice(1)
          .map(row => row[1])
      );
      const fields = SITE_REPORT_MODEL_FIELDS[type];
      expect(fields.nonConformityColumns).toEqual(
        source.find(table => table[0][1] === "Date identified")![0]
      );
      expect(fields.closedActionColumns).toEqual(
        source.find(table => table[0][1] === "Month raised")![0]
      );
      expect(fields.photoColumns).toEqual(
        source.find(table => table[0][0] === "Photo ref.")![0]
      );
      expect(fields.signoffColumns).toEqual(
        source.find(table => table[0][0] === "Role")![0]
      );
      expect(fields.sections).toHaveLength(9);
      for (const section of fields.sections)
        expect(text(xml)).toContain(section);
      for (const note of [
        ...fields.scopeNotes,
        fields.logNote,
        fields.certification,
        fields.photoNote,
      ])
        expect(text(xml)).toContain(note);
      expect(fields.coverFields).toEqual(
        source
          .find(table => table[0].length === 2 && table[0][0] === "Field")!
          .slice(1)
          .map(row => row[0])
      );
    }
  );

  it.each(["esq", "iaq"] as const)(
    "builds a truly blank %s report with all fields, pending decisions and no example project data",
    type => {
      const blank = blankSiteReportContent(type);
      const fields = SITE_REPORT_MODEL_FIELDS[type];
      expect(siteReportContentSchema.safeParse(blank).success).toBe(true);
      expect(
        blank.items.every(
          item => item.status === "pending" && item.comment === ""
        )
      ).toBe(true);
      expect(
        Object.values(blank.identification).every(value => value === "")
      ).toBe(true);
      expect(Object.values(blank.signoff).every(value => value === "")).toBe(
        true
      );
      expect(blank.attachments.every(row => row.checked === false)).toBe(true);
      expect(
        blank.indicators.every(row =>
          [row.start, row.added, row.end, row.notes].every(
            value => value === ""
          )
        )
      ).toBe(true);
      expect(
        blank.logs
          .slice(-2)
          .map(row => row[getSiteReportTemplate(type).logColumns[0]])
      ).toEqual(fields.logSummaryLabels);
      for (const role of fields.signoffRoles)
        for (const field of fields.signoffColumns.slice(1)) {
          expect(blank.signoff).toHaveProperty(
            siteReportSignoffKey(role, field),
            ""
          );
        }
      expect(JSON.stringify(blank)).not.toContain("SINES");
      expect(JSON.stringify(blank)).not.toContain("ZILS");
    }
  );

  it("returns independent template and content copies", () => {
    const first = getSiteReportTemplate("esq");
    first.groups[0].items[0].fcRefs.push("999");
    first.groups[0].items[0].text = "mutated";
    first.attachmentLabels.length = 0;
    expect(getSiteReportTemplate("esq").groups[0].items[0].fcRefs).toEqual([
      "23",
      "30",
    ]);
    expect(getSiteReportTemplate("esq").attachmentLabels).toHaveLength(10);
    const blank = blankSiteReportContent("iaq");
    blank.items[0].status = "C";
    expect(blankSiteReportContent("iaq").items[0].status).toBe("pending");
  });

  it("keeps critical supplied values and decimal references without converting to integers", () => {
    const esq = getSiteReportTemplate("esq").groups.flatMap(
      group => group.items
    );
    const iaq = getSiteReportTemplate("iaq").groups.flatMap(
      group => group.items
    );
    expect(esq[0].text).toContain("14 calendar days");
    expect(esq[17].fcRefs).toEqual(["64.1", "64.2"]);
    expect(esq[20].fcRefs).toEqual(["64.3", "64.4"]);
    expect(iaq[1].fcRefs).toEqual(["24.4", "62"]);
    expect(iaq[3].text).toContain("MERV 8 filtration (ASHRAE 52.2)");
    expect(iaq[34].text).toContain("within 7.5 m");
  });
});

describe("exact FC normalization and actual UTC source-week overlap", () => {
  it.each([
    [" FC 64,1 ", "64.1"],
    ["fc 24.4", "24.4"],
    ["64 . 2", "64.2"],
    [64.1, "64.1"],
    ["11.5", "11.5"],
    ["64", "64"],
  ])("normalizes %s exactly to %s", (value, expected) => {
    expect(normalizeFcNumber(value)).toBe(expected);
  });
  it.each([
    "Measure 64.1",
    "64.1 notes",
    "64.1.2",
    "1e2",
    "-64",
    "FC",
    "",
    null,
    Infinity,
  ])("does not broadly match numbers inside %s", value => {
    expect(normalizeFcNumber(value)).toBe("");
  });
  it("never collapses decimal references to their parent integer", () => {
    expect(normalizeFcNumber("FC 64.1")).not.toBe(normalizeFcNumber("64"));
    expect(normalizeFcNumber("FC 64, 65")).not.toBe("64");
    expect(normalizeFcNumber("FC 64, 65")).not.toBe("65");
    expect(normalizeFcNumber("24.4")).not.toBe(normalizeFcNumber("24.1"));
  });
  it("handles valid week 53, year crossings, Monday and Sunday inclusive boundaries", () => {
    expect(isoWeekMonday(2020, 53).toISOString()).toBe(
      "2020-12-28T00:00:00.000Z"
    );
    expect(isoWeekMonday(2026, 45).toISOString()).toBe(
      "2026-11-02T00:00:00.000Z"
    );
    expect(sourceWeekOverlapsPeriod(2020, 53, "2021-01-01", "2021-01-03")).toBe(
      true
    );
    expect(sourceWeekOverlapsPeriod(2026, 44, "2026-11-01", "2026-11-15")).toBe(
      true
    );
    expect(sourceWeekOverlapsPeriod(2026, 44, "2026-11-02", "2026-11-15")).toBe(
      false
    );
    expect(
      sourceWeekOverlapsPeriod(
        2026,
        45,
        Date.UTC(2026, 10, 8, 23),
        Date.UTC(2026, 10, 8, 23)
      )
    ).toBe(true);
    expect(
      sourceWeekOverlapsPeriod(
        2026,
        45,
        new Date("2026-11-09"),
        new Date("2026-11-15")
      )
    ).toBe(false);
  });
  it("rejects nonexistent ISO week 53 and invalid/non-UTC periods", () => {
    expect(() => isoWeekMonday(2021, 53)).toThrow(RangeError);
    for (const week of [0, 54, 1.5, NaN])
      expect(
        sourceWeekOverlapsPeriod(2026, week, "2026-11-01", "2026-11-30")
      ).toBe(false);
    expect(sourceWeekOverlapsPeriod(2021, 53, "2022-01-01", "2022-01-03")).toBe(
      false
    );
    expect(sourceWeekOverlapsPeriod(2026, 45, "2026-11-08", "2026-11-02")).toBe(
      false
    );
    expect(sourceWeekOverlapsPeriod(2026, 45, "08/11/2026", "09/11/2026")).toBe(
      false
    );
    expect(sourceWeekOverlapsPeriod(2026, 45, "2026-02-30", "2026-11-30")).toBe(
      false
    );
  });
});

describe("bounded report-content schema", () => {
  it("rejects duplicate item numbers, automated/unsupported statuses, oversized strings and unbounded arrays", () => {
    const blank = blankSiteReportContent("iaq");
    expect(
      siteReportContentSchema.safeParse({
        ...blank,
        items: [blank.items[0], blank.items[0]],
      }).success
    ).toBe(false);
    expect(
      siteReportContentSchema.safeParse({
        ...blank,
        items: [{ ...blank.items[0], status: "approved" }],
      }).success
    ).toBe(false);
    expect(
      siteReportContentSchema.safeParse({
        ...blank,
        items: [{ ...blank.items[0], comment: "x".repeat(10001) }],
      }).success
    ).toBe(false);
    expect(
      siteReportContentSchema.safeParse({
        ...blank,
        logs: Array.from({ length: 501 }, () => ({})),
      }).success
    ).toBe(false);
    expect(
      siteReportContentSchema.safeParse({
        ...blank,
        identification: Object.fromEntries(
          Array.from({ length: 61 }, (_, i) => [`field${i}`, ""])
        ),
      }).success
    ).toBe(false);
    expect(
      siteReportContentSchema.safeParse({ ...blank, foreign: true }).success
    ).toBe(false);
  });
});
