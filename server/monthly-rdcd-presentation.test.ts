import { describe, expect, it } from "vitest";
import {
  buildMonthlyRdcdDocument,
  finalizedReportsInPeriod,
  monthlyRdcdDefaultReportIds,
  monthlyRdcdEmissionBlockers,
  monthlyRdcdGroups,
  monthlyRdcdGroupMeasureRows,
  monthlyRdcdPhotoSelected,
  restoreMonthlyRdcdPresentation,
  type MonthlyInspectionCompilation,
  type MonthlyInspectionReport,
} from "../client/src/lib/monthly-rdcd";
import { monthlyRdcdTranslator } from "../client/src/lib/monthly-rdcd-text";
import { rdcdMonthlyPresentationInput } from "./rdcd-monthly-source";

const reports: MonthlyInspectionReport[] = [1, 2].map(id => ({
  id,
  projectId: 2,
  year: 2026,
  month: id,
  status: "finalized",
  revision: 3,
  finalizedAt: 1,
}));
const photo = {
  fileKey: "monthly/2/photo.jpg",
  url: "/private?signature=new",
  caption: "Original caption",
  sourceReportId: 2,
  year: 2026,
  month: 2,
};
const compilation: MonthlyInspectionCompilation = {
  project: { id: 2 },
  period: { startMonth: "2026-01", endMonth: "2026-02" },
  months: reports.map(report => ({
    ...report,
    finalizedAt: 1,
    conclusion: `Conclusion ${report.id}`,
  })),
  missingMonths: [],
  measures: [
    {
      id: 8,
      number: "A.1",
      sectionName: "Water",
      description: "January snapshot",
      monthly: reports.map(report => ({
        reportId: report.id,
        year: report.year,
        month: report.month,
        status: report.id === 2 ? "NC" : "C",
        comment: `Decision ${report.id}`,
        number: report.id === 2 ? "A.2" : "A.1",
        sectionName: "Water",
        description: report.id === 2 ? "February snapshot" : "January snapshot",
      })),
      evidence: [photo],
    },
  ],
};
const selections = {
  8: {
    selectedWeeks: [],
    selectedImageUrls: [photo.fileKey],
    notes: "Separate editorial note",
  },
};
const build = (
  presentation: "compiled_by_measure" | "individual_reports",
  source = compilation,
  ids = [1, 2],
  list = reports
) =>
  buildMonthlyRdcdDocument(
    source,
    list,
    2,
    "2026-01",
    "2026-02",
    ids,
    selections,
    presentation
  );

describe("RDCD — escolha explícita de apresentação mensal", () => {
  it("restaura o modo individual e mantém compatibilidade com drafts sem modo", () => {
    expect(
      restoreMonthlyRdcdPresentation({
        content: { monthlyPresentation: "individual_reports" },
      })
    ).toBe("individual_reports");
    for (const content of [
      undefined,
      null,
      {},
      { monthlyPresentation: "unknown" },
    ])
      expect(restoreMonthlyRdcdPresentation({ content })).toBe(
        "compiled_by_measure"
      );
    expect(rdcdMonthlyPresentationInput.parse("individual_reports")).toBe(
      "individual_reports"
    );
    expect(rdcdMonthlyPresentationInput.safeParse("weekly").success).toBe(
      false
    );
  });
  it("compila uma medida sem perder comentários, NC ou alterações textuais mensais", () => {
    const groups = monthlyRdcdGroups(build("compiled_by_measure"));
    expect(groups).toHaveLength(1);
    expect(groups[0].measures).toHaveLength(1);
    expect(groups[0].measures[0].monthly).toHaveLength(2);
    const row = monthlyRdcdGroupMeasureRows(groups[0])[0];
    expect(row[3]).toContain("2026-02 · #2: Não Conforme — Decision 2");
    expect(row[3]).toContain("February snapshot");
    expect(row[4]).toBe("Separate editorial note");
  });
  it("separa os mensais pelos textos snapshot de cada mês, sem duplicar decisões ou fotos", () => {
    const document = build("individual_reports");
    const groups = monthlyRdcdGroups(document);
    expect(groups.map(group => group.report?.id)).toEqual([1, 2]);
    expect(groups.map(group => group.measures[0].description)).toEqual([
      "January snapshot",
      "February snapshot",
    ]);
    expect(groups[1].measures[0].number).toBe("A.2");
    expect(
      groups
        .flatMap(group => group.measures)
        .flatMap(measure => measure.monthly)
    ).toHaveLength(2);
    expect(
      groups.flatMap(group => group.measures).flatMap(measure => measure.images)
    ).toHaveLength(1);
    expect(groups[1].measures[0].images[0].sourceReportId).toBe(2);
  });
  it("deduplica respostas, relatórios e medidas por identidade mesmo em compilação repetida", () => {
    const duplicate = {
      ...compilation,
      months: [...compilation.months, compilation.months[0]],
      measures: [compilation.measures[0], compilation.measures[0]],
    };
    const document = build("compiled_by_measure", duplicate, [1, 1, 2]);
    expect(document.months).toHaveLength(2);
    expect(document.measures).toHaveLength(1);
    expect(document.measures[0].monthly).toHaveLength(2);
    expect(document.measures[0].availableEvidence).toHaveLength(1);
    expect(document.photoCount).toBe(1);
    expect(document.totals).toMatchObject({ c: 1, nc: 1 });
  });
  it("não confunde origem mensal e mês declarado na evidência ou na resposta", () => {
    const malformed = {
      ...compilation,
      measures: [
        {
          ...compilation.measures[0],
          monthly: [
            ...compilation.measures[0].monthly,
            { ...compilation.measures[0].monthly[0], reportId: 77 },
          ],
          evidence: [{ ...photo, month: 1 }],
        },
      ],
    };
    const document = build("individual_reports", malformed);
    expect(document.measures[0].monthly).toHaveLength(2);
    expect(document.photoCount).toBe(0);
    expect(document.measures[0].availableEvidence).toHaveLength(0);
  });
  it("filtra o período/projeto, recusa escolher arbitrariamente dois finalizados no mesmo mês", () => {
    const list = [
      ...reports,
      { ...reports[0], id: 20 },
      { ...reports[0], id: 30, projectId: 99 },
      { ...reports[0], id: 40, status: "draft" as const },
      reports[1],
    ];
    const eligible = finalizedReportsInPeriod(list, 2, "2026-01", "2026-02");
    expect(eligible.map(report => report.id)).toEqual([1, 20, 2]);
    expect(monthlyRdcdDefaultReportIds(eligible)).toEqual([2]);
    const source = {
      ...compilation,
      months: [...compilation.months, { ...compilation.months[0], id: 20 }],
    };
    const document = build("compiled_by_measure", source, [1, 20, 2], list);
    expect(document.months).toHaveLength(2);
    expect(
      monthlyRdcdEmissionBlockers(
        "monthly_inspection",
        document,
        [1, 20, 2],
        false
      ).join(" ")
    ).toContain("Reveja a seleção");
  });
  it("mantém fotos selecionadas por fileKey após renovação do URL, sem criar URL público", () => {
    expect(monthlyRdcdPhotoSelected(selections[8], photo)).toBe(true);
    const oldUrlSelection = {
      ...selections[8],
      selectedImageUrls: [photo.url],
    };
    expect(monthlyRdcdPhotoSelected(oldUrlSelection, photo)).toBe(true);
    const document = build("individual_reports");
    expect(document.measures[0].images[0].url).toBe("/private?signature=new");
    expect(document.measures[0].images[0].filename).toContain(
      "2026-02 · Relatório #2"
    );
  });
  it("traduz organização e estados, sem traduzir texto técnico da fonte", () => {
    const mt = monthlyRdcdTranslator("en");
    const groups = monthlyRdcdGroups(build("individual_reports"));
    expect(mt("Relatórios mensais individuais")).toBe(
      "Individual monthly reports"
    );
    expect(mt("Finalizados elegíveis")).toBe("Eligible finalized reports");
    expect(monthlyRdcdGroupMeasureRows(groups[1], mt)[0][3]).toContain(
      "Non-compliant — Decision 2"
    );
    expect(monthlyRdcdGroupMeasureRows(groups[1], mt)[0][2]).toBe(
      "February snapshot"
    );
  });
});
