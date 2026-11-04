import { describe, expect, it } from "vitest";
import { standardPlanSummary } from "../shared/standards-plan-view";
import { standardsSnapshotCsv } from "../client/src/components/standards/StandardsSnapshot";
import type {
  StandardPlan,
  StandardWorkspace,
} from "../shared/standards-types";
import { STANDARD_CATALOG } from "../shared/standards-catalog";

const plan: StandardPlan = {
  id: 1,
  scopeKey: "corporate",
  standardId: "iso-9001",
  mode: "year",
  targetYear: 2027,
  targetAt: null,
  responsible: "Responsável de qualidade",
  notes: "Preparar revisão interna",
  startedAt: null,
  updatedBy: 1,
  updatedAt: new Date("2026-11-03T00:00:00Z"),
};
const workspace: StandardWorkspace = {
  catalog: [STANDARD_CATALOG.find(item => item.id === "iso-9001")!],
  projects: [],
  assessments: [],
  evidence: [],
  plans: [plan],
  canRead: true,
  canWrite: true,
  canPlan: true,
  scope: "corporate",
};
describe("ISO preparation goals in corporate reports", () => {
  it("labels year, current preparation, exact UTC date and no goal in both languages", () => {
    expect(standardPlanSummary(plan, "pt")).toBe("Ano 2027");
    expect(standardPlanSummary(plan, "en")).toBe("Year 2027");
    expect(
      standardPlanSummary({ ...plan, mode: "now", targetYear: null }, "pt")
    ).toBe("Preparar agora");
    expect(
      standardPlanSummary(
        {
          ...plan,
          mode: "date",
          targetYear: null,
          targetAt: Date.UTC(2028, 1, 15),
        },
        "en"
      )
    ).toBe("Target date: 15/02/2028");
    expect(standardPlanSummary(undefined, "en")).toBe("No goal set");
    expect(
      standardPlanSummary(
        { ...plan, mode: "unscheduled", targetYear: null },
        "pt"
      )
    ).toBe("Sem meta definida");
  });
  it("retains one corporate row per checkpoint and includes goal separately from readiness", () => {
    const csv = standardsSnapshotCsv(
      workspace,
      null,
      "pt",
      Date.UTC(2026, 10, 3)
    );
    expect(csv).toContain("Meta de preparação");
    expect(csv).toContain("Ano 2027");
    expect(csv).toContain("Responsável de qualidade");
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(workspace.catalog[0].requirements.length + 1);
    expect(lines.slice(1).every(line => line.includes('"Não"'))).toBe(true);
  });
  it("exports selection and editable start without awarding verified readiness", () => {
    const data = {
      ...workspace,
      plans: [
        {
          ...plan,
          selected: true,
          mandatory: true,
          plannedStartAt: Date.UTC(2026, 10, 15),
        },
      ],
    };
    const csv = standardsSnapshotCsv(data, null, "pt", Date.UTC(2026, 10, 4));
    expect(csv).toContain("Selecionada para o programa");
    expect(csv).toContain("Obrigatória internamente");
    expect(csv).toContain("2026-11-15T00:00:00.000Z");
    expect(
      csv
        .trim()
        .split("\r\n")
        .slice(1)
        .every(row => row.endsWith('"Sim","Sim","2026-11-15T00:00:00.000Z"'))
    ).toBe(true);
  });
  it("cannot leak goals into project or denied-role snapshots", () => {
    for (const [data, project] of [
      [workspace, 2],
      [{ ...workspace, canRead: false }, null],
    ] as const) {
      const csv = standardsSnapshotCsv(data, project, "en");
      expect(csv).not.toContain("Year 2027");
      expect(csv).not.toContain("Responsável de qualidade");
    }
  });
  it("ignores noncorporate metadata even when a future caller provides it", () => {
    expect(
      standardPlanSummary(
        { ...plan, scopeKey: "project-2" } as unknown as StandardPlan,
        "en"
      )
    ).toBe("No goal set");
  });
});
