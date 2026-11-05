// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { Phases } from "../client/src/components/dashboard/IntelligencePhases";
import type {
  DashboardIntelligenceWorkspace,
  DashboardProjectSnapshot,
  DashboardSourceState,
} from "../shared/dashboard-intelligence";

const locale = vi.hoisted(() => ({ language: "pt" }));
vi.mock("../client/src/contexts/LanguageContext", () => ({
  useLanguage: () => ({ t: (key: string) => key, language: locale.language }),
}));
vi.mock("recharts", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) =>
      createElement("div", null, children),
  };
});

function project(id = 2): DashboardProjectSnapshot {
  const none = { state: "disabled" as const, data: null };
  return {
    id,
    code: `SIN0${id}`,
    name: `Projeto ${id}`,
    enabledModules: "[]",
    pmAccessModules: null,
    phases: {
      state: "ready",
      data: {
        current: "construction",
        next: "operation",
        rows: [
          {
            key: "design",
            name: "Projeto",
            nameEn: "Design",
            total: 4,
            completed: 4,
            pending: 0,
          },
          {
            key: "construction",
            name: "Construção",
            nameEn: "Construction",
            total: 10,
            completed: 3,
            pending: 7,
          },
          {
            key: "operation",
            name: "Exploração",
            nameEn: "Operation",
            total: 0,
            completed: 0,
            pending: 0,
          },
        ],
        pending: [
          {
            id: 7,
            number: "M07",
            label: "Avaliação completa",
            status: "em_validacao",
            owner: "Responsável A",
            update: "Atualização longa preservada na fonte",
            updatedAt: null,
          },
        ],
      },
    },
    leed: {
      state: "ready",
      data: {
        certificationId: id,
        version: "LEED v4.1",
        targetLevel: "Gold",
        plannedPoints: 50,
        confirmedPoints: 20,
        maxPoints: 110,
        areas: [
          { key: "water", name: "Água", planned: 8, confirmed: 3, max: 12 },
        ],
      },
    },
    weekly: none,
    monthly: none,
    kpi: none,
    waste: none,
    siteReports: none,
    operation: none,
    reporting: none,
    calendar: none,
  };
}
function workspace(
  projects = [project()],
  scope: "project" | "portfolio" = "project"
): DashboardIntelligenceWorkspace {
  return {
    scope,
    projects,
    year: 2026,
    month: 11,
    asOf: Date.UTC(2026, 10, 5),
    nextProjectCursor: null,
    totalAccessibleProjects: projects.length,
    corporate: {
      state: "ready",
      data: {
        iso: [
          {
            code: "ISO 14001",
            title: "Ambiente",
            assessed: 8,
            verified: 3,
            pending: 5,
          },
        ],
        calendar: { events: [] },
      },
    },
  };
}
const open = vi.fn();
const show = (data = workspace()) =>
  render(
    createElement(Phases, { workspace: data, projects: data.projects, open })
  );

beforeEach(() => {
  vi.stubGlobal("React", React);
  locale.language = "pt";
  open.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("compact phases and certification view", () => {
  it("renders the current phase and numeric cards without an introductory text wall", () => {
    show();
    expect(screen.getByText("Fase atual", { exact: false })).toBeTruthy();
    const cards = screen.getByLabelText("Progresso por fase");
    expect(within(cards).getByText("30%")).toBeTruthy();
    expect(within(cards).getByText("100%")).toBeTruthy();
    expect(within(cards).getByText("3/10 concluídas")).toBeTruthy();
    expect(within(cards).getByText("Em curso")).toBeTruthy();
    expect(within(cards).getByText("Concluído")).toBeTruthy();
    expect(
      screen
        .getByRole("progressbar", { name: "Construção · medidas concluídas" })
        .getAttribute("aria-valuenow")
    ).toBe("30");
    expect(screen.queryByText("Evidências antes de conclusões")).toBeNull();
    expect(screen.getByText("Progresso não é aprovação.")).toBeTruthy();
  });

  it("does not turn a phase with no measures into 0% complete", () => {
    show();
    const card = screen
      .getByRole("heading", { name: "Exploração" })
      .closest("article")!;
    expect(within(card).getByText("—")).toBeTruthy();
    expect(within(card).getByText("Sem registos")).toBeTruthy();
    expect(within(card).queryByRole("progressbar")).toBeNull();
    expect(within(card).queryByText("0%")).toBeNull();
    expect(within(card).queryByText("Concluído")).toBeNull();
  });

  it("keeps all details closed initially and preserves updates, owners, dates and denominators", async () => {
    const user = userEvent.setup();
    const { container } = show();
    expect(container.querySelectorAll("details").length).toBeGreaterThan(2);
    for (const details of container.querySelectorAll("details"))
      expect(details.open).toBe(false);
    const updates = screen
      .getByText(/Medidas pendentes e responsáveis/)
      .closest("details")!;
    expect(updates.textContent).toContain(
      "Atualização longa preservada na fonte"
    );
    expect(updates.textContent).toContain("Responsável A");
    expect(updates.textContent).toContain("Em validação");
    expect(updates.textContent).toContain("Sem data");
    expect(updates.textContent).not.toContain("1970");
    await user.click(updates.querySelector("summary")!);
    expect(updates.open).toBe(true);
    expect(
      screen
        .getByText("Denominadores por fase", { selector: "caption" })
        .closest("details")!.open
    ).toBe(false);
    const table = screen
      .getByText("Denominadores por fase", { selector: "caption" })
      .closest("table")!;
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(4);
  });

  it.each([
    ["restricted", "Acesso restrito"],
    ["disabled", "Não aplicável"],
    ["empty", "Sem registos"],
    ["unavailable", "Fonte indisponível"],
  ] as [DashboardSourceState, string][])(
    "shows %s sources and never their unreadable payloads",
    (state, label) => {
      const p = project();
      p.phases = {
        state,
        data: {
          ...p.phases.data!,
          current: "SECRET",
          rows: [{ ...p.phases.data!.rows[0], name: "PRIVATE PHASE" }],
          pending: [{ ...p.phases.data!.pending[0], update: "PRIVATE UPDATE" }],
        },
      };
      p.leed = { state, data: { ...p.leed.data!, version: "PRIVATE LEED" } };
      const { container } = show(workspace([p]));
      expect(screen.getAllByText(label).length).toBeGreaterThan(1);
      expect(container.textContent).not.toMatch(/PRIVATE|SECRET/);
      expect(screen.queryByRole("progressbar")).toBeNull();
      expect(screen.queryByText("0%")).toBeNull();
    }
  );

  it("shows limited scope alongside readable phase and LEED values", () => {
    const p = project();
    p.phases.state = "limited";
    p.leed.state = "limited";
    show(workspace([p]));
    expect(
      screen.getAllByText("Âmbito limitado").length
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("30%")).toBeTruthy();
    expect(
      within(screen.getByLabelText("Pontos LEED")).getByText("50")
    ).toBeTruthy();
  });

  it("treats ready/null and ready/empty phase rows as missing, not complete", () => {
    const p = project();
    p.phases = { state: "ready", data: null };
    p.leed = { state: "ready", data: null };
    const view = show(workspace([p]));
    expect(
      screen.getAllByText("Sem dados disponíveis").length
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("progressbar")).toBeNull();
    p.phases = {
      state: "ready",
      data: { current: null, next: null, rows: [], pending: [] },
    };
    view.rerender(
      createElement(Phases, { workspace: workspace([p]), projects: [p], open })
    );
    expect(screen.getAllByText("Sem registos").length).toBeGreaterThan(0);
    expect(screen.queryByText("0%")).toBeNull();
  });

  it("renders three LEED point cards, version/target and the area chart with a visible legend", () => {
    show();
    const cards = screen.getByLabelText("Pontos LEED");
    expect(cards.querySelectorAll("article")).toHaveLength(3);
    expect(within(cards).getByText("50")).toBeTruthy();
    expect(within(cards).getByText("20")).toBeTruthy();
    expect(within(cards).getByText("30")).toBeTruthy();
    expect(screen.getAllByText("LEED v4.1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Gold").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("img", {
        name: /Pontos LEED por área: Água: Confirmados 3, Planeados por confirmar 5 \/ 12/,
      })
    ).toBeTruthy();
    expect(
      screen.getByText("Planeados por confirmar", {
        selector: ".di-pv-legend span",
      })
    ).toBeTruthy();
    expect(
      screen.getByText("Planeado não é confirmado.", { exact: false })
    ).toBeTruthy();
  });

  it("uses one selected project in portfolio instead of many empty cards and preserves all scorecard rows", async () => {
    const user = userEvent.setup();
    const projects = Array.from({ length: 11 }, (_, i) => project(i + 1));
    for (const p of projects.slice(1)) p.leed = { state: "empty", data: null };
    projects[1].phases = { state: "restricted", data: null };
    projects[1].leed = { state: "disabled", data: null };
    show(workspace(projects, "portfolio"));
    expect(screen.getAllByLabelText("Pontos LEED")).toHaveLength(1);
    const table = screen
      .getByText("Comparação dos scorecards LEED", { selector: "caption" })
      .closest("table")!;
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(
      12
    );
    expect(table.closest("details")!.open).toBe(false);
    await user.selectOptions(screen.getByLabelText("Projeto em análise"), "2");
    expect(screen.queryByLabelText("Pontos LEED")).toBeNull();
    expect(screen.getAllByText("Acesso restrito").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Não aplicável").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("progressbar", {
        name: "Construção · medidas concluídas",
      })
    ).toBeNull();
  });

  it("falls back to an available selection after pagination and empty filters", async () => {
    const user = userEvent.setup();
    const data = workspace([project(2), project(3)], "portfolio");
    const view = show(data);
    await user.selectOptions(screen.getByLabelText("Projeto em análise"), "3");
    const next = workspace([project(4), project(5)], "portfolio");
    view.rerender(
      createElement(Phases, { workspace: next, projects: next.projects, open })
    );
    expect(
      (screen.getByLabelText("Projeto em análise") as HTMLSelectElement).value
    ).toBe("4");
    const empty = workspace([], "project");
    view.rerender(
      createElement(Phases, { workspace: empty, projects: [], open })
    );
    expect(screen.getAllByText("Sem dados disponíveis")).toHaveLength(2);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("renders ISO only once in portfolio, using verified/assessed rather than assessed+pending", () => {
    const data = workspace([project(2), project(3)], "portfolio");
    const view = show(data);
    expect(screen.getAllByText("ISO 14001")).toHaveLength(1);
    const progress = screen.getByRole("progressbar", {
      name: "ISO 14001 · Verificados / avaliados",
    });
    expect(progress.getAttribute("aria-valuenow")).toBe("37.5");
    expect(screen.getByText("5 Pendentes")).toBeTruthy();
    expect(screen.getByText("Verificação não é certificação.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Abrir ISO ↗" }).getAttribute("href")
    ).toBe("/standards");
    const detail = screen
      .getByText("Detalhes da avaliação")
      .closest("details")!;
    expect(detail.open).toBe(false);
    expect(detail.textContent).toContain("Ambiente");
    const next = workspace();
    view.rerender(
      createElement(Phases, { workspace: next, projects: next.projects, open })
    );
    expect(screen.queryByText("ISO 14001")).toBeNull();
    expect(screen.queryByRole("link", { name: /Abrir ISO/ })).toBeNull();
  });

  it("never shows an ISO progress percentage without assessments or leaks a restricted corporate payload", () => {
    const data = workspace([project()], "portfolio");
    data.corporate.data!.iso[0] = {
      code: "ISO 14001",
      title: "Ambiente",
      assessed: 0,
      verified: 0,
      pending: 5,
    };
    const view = show(data);
    expect(screen.getByText("Sem avaliações")).toBeTruthy();
    expect(screen.queryByRole("progressbar", { name: /ISO/ })).toBeNull();
    data.corporate = {
      state: "restricted",
      data: {
        iso: [
          {
            code: "PRIVATE ISO",
            title: "PRIVATE TITLE",
            assessed: 5,
            verified: 5,
            pending: 0,
          },
        ],
        calendar: { events: [] },
      },
    };
    view.rerender(
      createElement(Phases, { workspace: data, projects: data.projects, open })
    );
    expect(screen.getByText("Acesso restrito")).toBeTruthy();
    expect(screen.queryByText(/PRIVATE/)).toBeNull();
    expect(screen.queryByRole("progressbar", { name: /ISO/ })).toBeNull();
  });

  it.each([
    [1, "/fases"],
    [2, "/timeline"],
  ])(
    "opens phase sources for SIN0%s and LEED without weekly/monthly links",
    async (id, path) => {
      const user = userEvent.setup();
      const data = workspace([project(Number(id))]);
      const { container } = show(data);
      await user.click(screen.getByRole("button", { name: "Abrir fases ↗" }));
      expect(open).toHaveBeenLastCalledWith(id, path);
      await user.click(screen.getByRole("button", { name: "Abrir LEED ↗" }));
      expect(open).toHaveBeenLastCalledWith(id, "/leed");
      const rowLink = screen.getByRole("button", {
        name: `SIN0${id} · Construção`,
        hidden: true,
      });
      await user.click(rowLink);
      expect(open).toHaveBeenLastCalledWith(id, path);
      expect(container.textContent).not.toMatch(
        /Ficha Semanal|Relatório Mensal|weekly|mensal/i
      );
    }
  );

  it("uses source-provided English phase names and keeps styles scoped", () => {
    locale.language = "en";
    show();
    expect(screen.getByRole("heading", { name: "Construction" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Construção" })).toBeNull();
    const css = readFileSync(
      "client/src/components/dashboard/dashboard-phases-visual.css",
      "utf8"
    );
    expect(css).toContain(".di-phases-visual .di-pv-cards");
    expect(css).toContain("@media (max-width: 600px)");
    expect(css).not.toMatch(/(^|\n)\.di-panel\s*\{/);
  });
});
