// @vitest-environment jsdom
import React, { createElement } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { LeedDecisionCreditRow, LeedDecisionCreditReview, LeedDecisionScorecard, LeedStrategyPanel } from "../client/src/components/leed/LeedStrategyPanel";
import { buildLeedStrategySummary } from "../shared/leed-strategy";
const mocks = vi.hoisted(() => ({ language: "pt" as "pt" | "en", review: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: mocks.language }) }));
vi.mock("@/lib/trpc", () => ({ trpc: { useUtils: () => ({ leed: { workspace: { invalidate: mocks.invalidate } } }), leed: { updateCredit: { useMutation: () => ({ mutate: mocks.review, isPending: false }) } } } }));
const credit = (patch: Record<string, unknown> = {}) => ({ id: 1, sourceRow: 10, category: "Energy and Atmosphere", creditType: "credit", title: "Optimize Energy Performance", availablePoints: 18, availablePointsLabel: "18 points", baseScenarioPoints: "0", goldScenarioPoints: "4", platinumScenarioPoints: "8", selectedForTarget: true, technicalStatus: "not_assessed", ...patch });
const certification = { targetLevel: "gold", leedSystem: "LEED v4 BD+C: Data Centers", sourceFilename: "source.csv" };
beforeEach(() => { mocks.language = "pt"; vi.clearAllMocks(); vi.stubGlobal("React", React); });
afterEach(cleanup);

describe("scorecard decision surface", () => {
  it("shows maximum, chosen-level strategy, documentary validation and theoretical extras separately", () => {
    const rows = [credit(), credit({ id: 2, title: "Independent extra", availablePointsLabel: "2 points", selectedForTarget: false })];
    const summary = buildLeedStrategySummary(certification, rows);
    render(createElement(LeedDecisionScorecard, { certification, credits: rows, summary }));
    const table = within(screen.getByRole("table"));
    for (const name of ["Máximo", "Estratégia", "Validado", "Por explorar"]) expect(table.getByRole("columnheader", { name })).toBeTruthy();
    expect(table.getByText("33")).toBeTruthy();
    expect(table.getByText("4")).toBeTruthy();
    expect(table.getByText("0")).toBeTruthy();
    expect(table.getByText("16")).toBeTruthy(); // 14 inside + 2 outside
    expect(screen.getAllByText(/Extras fora do cenário/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Origem · texto original/).length).toBeGreaterThan(0);
    expect(screen.getByRole("combobox", { name: "Categoria" })).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
  it("includes only a selection mutation; explicit 0 stays 0 and never inherits the maximum", () => {
    const mutate = vi.fn(); const onOpenDetail = vi.fn();
    const row = credit({ selectedForTarget: false, goldScenarioPoints: "0" });
    const before = JSON.stringify(row);
    const view = render(createElement(LeedDecisionCreditRow, { credit: row, targetLevel: "gold", updateCredit: { mutate, isPending: false }, onOpenDetail }));
    fireEvent.click(screen.getByRole("button", { name: "Incluir na estratégia" }));
    expect(mutate).toHaveBeenCalledWith({ creditId: 1, selectedForTarget: true });
    expect(Object.keys(mutate.mock.calls[0][0]).sort()).toEqual(["creditId", "selectedForTarget"]);
    expect(JSON.stringify(row)).toBe(before);
    view.rerender(createElement(LeedDecisionCreditRow, { credit: { ...row, selectedForTarget: true }, targetLevel: "gold", updateCredit: { mutate, isPending: false }, onOpenDetail }));
    const strategy = screen.getByText("Estratégia").parentElement!;
    expect(within(strategy).getByText("0")).toBeTruthy();
    expect(screen.getByText(/A origem define zero/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retirar da estratégia" }));
    expect(mutate).toHaveBeenLastCalledWith({ creditId: 1, selectedForTarget: false });
  });
  it("keeps prerequisite mandatory and project information accessible without include controls", () => {
    const mutate = vi.fn(); const onOpenDetail = vi.fn();
    for (const creditType of ["prerequisite", "project_information"]) {
      const view = render(createElement(LeedDecisionCreditRow, { credit: credit({ creditType }), targetLevel: "gold", updateCredit: { mutate, isPending: false }, onOpenDetail }));
      expect(screen.queryByRole("button", { name: /Incluir|Retirar/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Rever requisito" }));
      expect(onOpenDetail).toHaveBeenCalled();
      view.unmount();
    }
    expect(mutate).not.toHaveBeenCalled();
    const rows = [credit(), credit({ id: 2, category: "Project Information", creditType: "project_information", title: "Project Boundary" })];
    render(createElement(LeedDecisionScorecard, { certification, credits: rows }));
    expect(within(screen.getByRole("table")).queryByText("Project Information")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Categoria" }), { target: { value: "project_information" } });
    expect(screen.getByRole("button", { name: "Limite do projeto" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Otimização do desempenho energético" })).toBeNull();
  });
  it("labels unknown selected/scenario/max values and does not render placeholder evidence as a link", () => {
    render(createElement(LeedDecisionCreditRow, { credit: credit({ availablePointsLabel: "TBC", goldScenarioPoints: "PENDING", technicalStatus: "conform", sourceEvidenceUrl: "_" }), targetLevel: "gold", onOpenDetail: vi.fn() }));
    expect(screen.getAllByText("Desconhecido")).toHaveLength(3);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Sem ligação válida")).toBeTruthy();
    expect(screen.getByText("Sem verificação documental humana")).toBeTruthy();
    expect(screen.getByText(/Sem valor numérico/)).toBeTruthy();
  });
  it("opens credit review directly and retains that credit after workspace refresh", () => {
    const rows = [credit()];
    const review = (row: any, close: () => void) => row ? createElement("div", { role: "dialog" }, createElement("textarea", { "aria-label": "Human note", defaultValue: row.projectComments || "" }), createElement("p", null, row.title), createElement("button", { onClick: close }, "Close review")) : null;
    const props = { certification, credits: rows, renderReview: review };
    const view = render(createElement(LeedDecisionScorecard, props));
    fireEvent.click(screen.getByRole("button", { name: "Rever crédito e evidência" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText("Human note")).toBeTruthy();
    view.rerender(createElement(LeedDecisionScorecard, { ...props, credits: [credit({ projectComments: "Reviewed source", technicalStatus: "conform", sourceEvidenceUrl: "https://example.org/evidence" })] }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getAllByText("Verificação documental humana").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Close review" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("renders English UI with source titles preserved and text no smaller than 13px", () => {
    mocks.language = "en";
    const { container } = render(createElement(LeedStrategyPanel, { view: "scorecard", certification, credits: [credit()], materials: [], onOpenScorecard: vi.fn(), onOpenMaterials: vi.fn() }));
    expect(within(screen.getByRole("table")).getByRole("columnheader", { name: "Maximum" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Review credit and evidence" })).toBeTruthy();
    expect(screen.getAllByText(/Source · original text/).length).toBeGreaterThan(0);
    expect(container.innerHTML).not.toMatch(/text-xs|text-\[(?:10|11|12)px\]/);
    expect(screen.queryByText("Por explorar")).toBeNull();
  });
  it("retains the actual human review note and evidence action without changing points", () => {
    const row = credit({ technicalStatus: "conform", projectComments: "Validated by reviewer against document page 4.", sourceEvidenceUrl: "https://example.org/evidence", goldScenarioPoints: "PENDING" });
    render(createElement(LeedDecisionCreditReview, { credit: row, targetLevel: "gold", onClose: vi.fn() }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText("Conclusão e referências")).toHaveProperty("value", row.projectComments);
    expect(screen.getByRole("link", { name: "Abrir evidência de origem" })).toHaveProperty("href", row.sourceEvidenceUrl);
    expect(screen.getAllByText("Desconhecido").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Guardar revisão" }));
    expect(mocks.review).toHaveBeenCalledWith({ creditId: 1, technicalStatus: "conform", projectComments: row.projectComments });
    expect(mocks.review.mock.calls[0][0]).not.toHaveProperty("selectedForTarget");
    expect(mocks.review.mock.calls[0][0]).not.toHaveProperty("goldScenarioPoints");
  });
  it("keeps the page change scoped and delegates to the existing human note/evidence review", () => {
    const page = readFileSync("client/src/pages/Leed.tsx", "utf8");
    const scorecard = page.slice(page.indexOf("function ScorecardPanel("), page.indexOf("function CreditDetailDialog("));
    expect(scorecard).toContain('view="scorecard"');
    expect(scorecard).toContain("renderReview");
    expect(scorecard).toContain('view="credit-review"');
    const panel = readFileSync("client/src/components/leed/LeedStrategyPanel.tsx", "utf8");
    expect(panel).toContain("<LeedCreditReview credit={credit} />");
    expect(page).toContain("<LeedCreditReview credit={credit} />");
    expect(scorecard).not.toContain("categoryScorecardSummary");
    expect(scorecard).not.toContain("CreditAreaMap");
  });
});
