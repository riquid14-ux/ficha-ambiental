import { describe, expect, it } from "vitest";
import {
  buildMonthlyRdcdDocument,
  defaultMonthlyRdcdPeriod,
  finalizedReportsInPeriod,
  LEGACY_RDCD_BANNER,
  monthRange,
  monthlyLegacyPeriodFields,
  monthlyPeriodBounds,
  monthlyRdcdEmissionBlockers,
  monthlyRdcdMeasureRows,
  monthlyRdcdSummary,
  restoreMonthlyRdcdSource,
  type MonthlyInspectionCompilation,
  type MonthlyInspectionReport,
} from "../client/src/lib/monthly-rdcd";

const keys = ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03"];
const reports: MonthlyInspectionReport[] = keys.map((key, i) => ({
  id: i + 1,
  projectId: 2,
  year: Number(key.slice(0, 4)),
  month: Number(key.slice(5)),
  status: "finalized",
  revision: 3,
  finalizedAt: 1,
}));
const compilation: MonthlyInspectionCompilation = {
  project: { id: 2 },
  period: { startMonth: keys[0], endMonth: keys[5] },
  months: reports.map(report => ({
    ...report,
    finalizedAt: 1,
    conclusion: "Conclusão RAA",
  })),
  missingMonths: [],
  measures: [
    {
      id: 101,
      number: "A.2",
      description: "Medida mensal importada do catálogo",
      sectionName: "Água",
      monthly: reports.map(report => ({
        reportId: report.id,
        year: report.year,
        month: report.month,
        status: report.id === 3 ? "NC" : "C",
        comment: `Comentário RAA ${report.id}`,
      })),
      evidence: [],
    },
  ],
};
const build = (
  source = compilation,
  list = reports,
  ids = reports.map(report => report.id),
  selections = {}
) =>
  buildMonthlyRdcdDocument(source, list, 2, keys[0], keys[5], ids, selections);

describe("RDCD — contrato mensal e ficha semestral", () => {
  it("compõe seis meses consecutivos através de dois anos e os limites e-GAR reais", () => {
    expect(monthRange(keys[0], keys[5])).toEqual(keys);
    expect(monthlyPeriodBounds(keys[0], keys[5])).toEqual({
      startAt: Date.UTC(2025, 9, 1),
      endAt: Date.UTC(2026, 3, 1) - 1,
    });
    expect(defaultMonthlyRdcdPeriod(new Date(2026, 3, 12))).toEqual({
      startMonth: keys[0],
      endMonth: keys[5],
    });
    expect(monthlyLegacyPeriodFields(keys[0], keys[5])).toEqual({
      reportYear: 2025,
      startWeek: 1,
      endWeek: 53,
    });
    expect(
      monthlyRdcdEmissionBlockers(
        "monthly_inspection",
        build(),
        [1, 2, 3, 4, 5, 6],
        false
      )
    ).toEqual([]);
  });
  it("permite preparar 1–6 meses mas nunca emitir um semestre incompleto", () => {
    expect(monthRange("2026-03", "2026-03")).toEqual(["2026-03"]);
    for (const pair of [
      ["2026-05", "2026-03"],
      ["2026-00", "2026-03"],
      ["2025-09", "2026-03"],
    ])
      expect(monthRange(pair[0], pair[1])).toEqual([]);
    const doc = build(compilation, reports, [1, 2, 3, 4, 5]);
    expect(doc.missingMonths).toEqual(["2026-03"]);
    expect(
      monthlyRdcdEmissionBlockers(
        "monthly_inspection",
        doc,
        [1, 2, 3, 4, 5],
        false
      ).join(" ")
    ).toContain("2026-03");
    const short = buildMonthlyRdcdDocument(
      undefined,
      reports,
      2,
      "2026-03",
      "2026-03",
      [],
      {}
    );
    expect(
      monthlyRdcdEmissionBlockers("monthly_inspection", short, [], false).join(
        " "
      )
    ).toContain("exatamente 6 meses");
  });
  it("exclui rascunhos, outro projeto, mês externo e fonte não selecionada mesmo se compile os devolver", () => {
    const list = reports.map(report =>
      report.id === 2
        ? { ...report, status: "draft" as const }
        : report.id === 3
          ? { ...report, projectId: 99 }
          : report
    );
    expect(
      finalizedReportsInPeriod(list, 2, keys[0], keys[5]).map(
        report => report.id
      )
    ).toEqual([1, 4, 5, 6]);
    const doc = build(compilation, list, [1, 2, 3, 4, 5]);
    expect(doc.months.map(month => month.id)).toEqual([1, 4, 5]);
    expect(doc.measures[0].monthly.map(item => item.reportId)).toEqual([
      1, 4, 5,
    ]);
    expect(doc.missingMonths).toEqual(["2025-11", "2025-12", "2026-03"]);
    const invalid = { ...compilation, project: { id: 99 } };
    expect(build(invalid).measures).toEqual([]);
  });
  it("bloqueia uma compilação com revisão desatualizada", () => {
    const stale = {
      ...compilation,
      months: compilation.months.map(month =>
        month.id === 1 ? { ...month, revision: 2 } : month
      ),
    };
    const doc = build(stale);
    expect(doc.missingMonths).toContain("2025-10");
    expect(
      monthlyRdcdEmissionBlockers(
        "monthly_inspection",
        doc,
        [1, 2, 3, 4, 5, 6],
        false
      ).length
    ).toBeGreaterThan(0);
  });
  it("restaura exatamente a seleção mensal, sem converter semanas antigas em meses", () => {
    expect(
      restoreMonthlyRdcdSource({
        sourceType: "monthly_inspection",
        startMonth: keys[0],
        endMonth: keys[5],
        monthlyReportIds: [2, 4, 4, -1, "6"],
      })
    ).toEqual({
      sourceType: "monthly_inspection",
      startMonth: keys[0],
      endMonth: keys[5],
      monthlyReportIds: [2, 4],
    });
    expect(
      restoreMonthlyRdcdSource({
        startMonth: keys[0],
        endMonth: keys[5],
        monthlyReportIds: [1],
      })
    ).toEqual({
      sourceType: "legacy_weekly",
      startMonth: "",
      endMonth: "",
      monthlyReportIds: [],
    });
    expect(
      monthlyRdcdEmissionBlockers(
        "legacy_weekly",
        build(),
        [1, 2, 3, 4, 5, 6],
        false
      )
    ).toContain(LEGACY_RDCD_BANNER);
  });
  it("usa IDs/snapshots mensais, mantém NC e comentários independentemente de notas editoriais", () => {
    const doc = build(compilation, reports, [1, 2, 3, 4, 5, 6], {
      101: {
        selectedWeeks: ["2026-W01"],
        selectedImageUrls: [],
        notes: "Nota independente",
      },
    });
    expect(doc.measures[0].id).toBe(101);
    expect(doc.measures[0].autoStatus).toBe("nc");
    const row = monthlyRdcdMeasureRows(doc)[0];
    expect(row[3]).toContain("2025-12 · #3: Não Conforme — Comentário RAA 3");
    expect(row[4]).toBe("Nota independente");
    expect(monthlyRdcdSummary(doc)).toContain(
      "1 registo(s) de não conformidade"
    );
    expect(monthlyRdcdSummary(doc)).toContain(
      "não constitui decisão de conformidade"
    );
  });
  it("filtra as fotos selecionadas pelo relatório, deduplica e impõe limite global de 120 sem permitir omissões silenciosas", () => {
    const photos = Array.from({ length: 125 }, (_, i) => ({
      fileKey: `photo-${i}`,
      url: `/photo-${i}.jpg`,
      caption: `Foto ${i}`,
      sourceReportId: 1,
      year: 2025,
      month: 10,
    }));
    const source = {
      ...compilation,
      measures: [
        {
          ...compilation.measures[0],
          evidence: [...photos, { ...photos[0], sourceReportId: 999 }],
        },
      ],
    };
    const doc = build(source, reports, [1, 2, 3, 4, 5, 6], {
      101: {
        selectedWeeks: [],
        selectedImageUrls: photos.map(photo => photo.url),
        notes: "",
      },
    });
    expect(doc.photoCount).toBe(120);
    expect(doc.requestedPhotoCount).toBe(125);
    expect(
      monthlyRdcdEmissionBlockers(
        "monthly_inspection",
        doc,
        [1, 2, 3, 4, 5, 6],
        false
      ).join(" ")
    ).toContain("Reduza a seleção");
    expect(doc.measures[0].images).toHaveLength(120);
    expect(doc.measures[0].images[0].filename).toContain(
      "2025-10 · Relatório #1"
    );
  });
});
