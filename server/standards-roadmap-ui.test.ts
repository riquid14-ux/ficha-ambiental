// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  StandardPlan,
  StandardWorkspace,
} from "../shared/standards-types";
const ui = vi.hoisted(() => ({
  language: "pt",
  save: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      savePlan: {
        useMutation: () => {
          ui.mutation();
          return { mutateAsync: ui.save, isPending: false };
        },
      },
    },
  },
}));
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { StandardsRoadmap } from "../client/src/components/standards/StandardsRoadmap";
import { StandardsPlan } from "../client/src/components/standards/StandardsPlan";
const standard = {
  ...STANDARD_CATALOG[0],
  requirements: STANDARD_CATALOG[0].requirements.slice(0, 2),
};
function plan(overrides: Partial<StandardPlan> = {}): StandardPlan {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: standard.id,
    mode: "year",
    targetYear: 2034,
    targetAt: null,
    selected: true,
    mandatory: true,
    plannedStartAt: Date.UTC(2024, 0, 1),
    responsible: "QA",
    notes: "Internal programme",
    startedAt: null,
    updatedAt: new Date("2026-11-04T00:00:00Z"),
    updatedBy: 1,
    ...overrides,
  };
}
function workspace(
  overrides: Partial<StandardWorkspace> = {}
): StandardWorkspace {
  return {
    catalog: [standard],
    projects: [],
    evidence: [],
    assessments: [],
    plans: [plan()],
    canPlan: true,
    canWrite: true,
    canRead: true,
    ...overrides,
  };
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.save.mockResolvedValue({ success: true });
});
afterEach(cleanup);

describe("corporate ISO roadmap UI", () => {
  it("keeps all 15 objectives available, browsing does not write and chosen count is explicit", async () => {
    const onSelect = vi.fn();
    render(
      createElement(StandardsRoadmap, {
        workspace: workspace({ catalog: STANDARD_CATALOG, plans: [] }),
        onOpen: vi.fn(),
        onSelect,
      })
    );
    expect(screen.getByText("0 de 15 objetivos escolhidos")).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: /^Escolher \/ editar objetivo:/ })
    ).toHaveLength(15);
    await userEvent.click(
      screen.getByRole("button", {
        name: `Escolher / editar objetivo: ${standard.code}`,
      })
    );
    expect(onSelect).toHaveBeenCalledWith(STANDARD_CATALOG[0]);
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.mutation).not.toHaveBeenCalled();
  });
  it("shows only selected objectives on timeline, with no fictitious dates for the undated queue", async () => {
    render(
      createElement(StandardsRoadmap, {
        workspace: workspace(),
        onOpen: vi.fn(),
        onSelect: vi.fn(),
      })
    );
    expect(screen.getByText("1 de 1 objetivos escolhidos")).toBeTruthy();
    expect(screen.getByText("1 obrigatórios internamente")).toBeTruthy();
    expect(screen.getByText("2034 — ano apenas, sem dia marcado")).toBeTruthy();
    expect(screen.getByText("2 pendências sem prazo")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(
      screen.getByText(
        /Mesmo 100% de preparação interna não equivale a certificação externa/
      )
    ).toBeTruthy();
    const closure = screen.getByText(
      "Último prazo de fecho registado"
    ).parentElement!;
    expect(closure.textContent).toContain("Sem data definida");
    await userEvent.click(screen.getByText("Fila sem data"));
    expect(
      screen.getAllByRole("button", { name: /^Abrir requisito:/ })
    ).toHaveLength(2);
    expect(screen.getAllByText(/Sem responsável registado/)).toHaveLength(2);
  });
  it("opens an actual pending requirement from its deadline marker and queue", async () => {
    const onOpen = vi.fn();
    const requirement = standard.requirements[0];
    const data = workspace({
      assessments: [
        {
          projectId: null,
          scopeKey: "corporate",
          standardId: standard.id,
          requirementId: requirement.id,
          status: "in_progress",
          checkedEvidenceJson: "[]",
          evidenceIdsJson: "[]",
          notes: null,
          gap: "Missing approval",
          responsible: "Ana",
          dueAt: Date.UTC(2025, 0, 1),
          justification: null,
          reviewedAt: null,
          reviewedBy: null,
        },
      ],
    });
    render(
      createElement(StandardsRoadmap, {
        workspace: data,
        onOpen,
        onSelect: vi.fn(),
      })
    );
    expect(screen.getByText("1 prazos ultrapassados")).toBeTruthy();
    expect(screen.getByText("Missing approval")).toBeTruthy();
    const marker = screen.getByRole("button", {
      name: new RegExp(
        `^Abrir requisito: ${requirement.title.pt} · Prazo de fecho:`
      ),
    });
    await userEvent.click(marker);
    expect(onOpen).toHaveBeenCalledWith(standard, requirement);
    await userEvent.click(
      screen.getByRole("button", {
        name: `Abrir requisito: ${requirement.title.pt}`,
      })
    );
    expect(onOpen).toHaveBeenCalledTimes(2);
  });
  it("uses kind-specific English labels and never presents guidance as certifiable", () => {
    ui.language = "en";
    const guidance = { ...standard, kind: "guidance" as const };
    render(
      createElement(StandardsRoadmap, {
        workspace: workspace({ catalog: [guidance] }),
        onOpen: vi.fn(),
        onSelect: vi.fn(),
      })
    );
    expect(screen.getByText("1 of 1 objectives chosen")).toBeTruthy();
    expect(screen.getByText("Guidance implementation goal")).toBeTruthy();
    expect(screen.getByText("Guidance · not certifiable")).toBeTruthy();
    expect(
      screen.queryByText("Audit / certification preparation goal")
    ).toBeNull();
    expect(
      screen.getByText(
        /Even 100% internal readiness does not equal external certification/
      )
    ).toBeTruthy();
  });
  it("filters timeline to standardId while preserving programme count and full catalogue", () => {
    const other = { ...standard, id: "other", code: "ISO Other" };
    const data = workspace({
      catalog: [standard, other],
      plans: [plan(), plan({ id: 2, standardId: "other" })],
    });
    render(
      createElement(StandardsRoadmap, {
        workspace: data,
        standardId: "other",
        onOpen: vi.fn(),
        onSelect: vi.fn(),
      })
    );
    expect(screen.getByText("2 de 2 objetivos escolhidos")).toBeTruthy();
    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText(/^ISO Other/)).toBeTruthy();
    expect(
      screen.getAllByRole("button", {
        name: /^Escolher \/ editar objetivo:/,
        hidden: true,
      })
    ).toHaveLength(2);
  });
  it("hides confidential data and catalogue callbacks when workspace denies reading", () => {
    render(
      createElement(StandardsRoadmap, {
        workspace: workspace({ canRead: false }),
        onOpen: vi.fn(),
        onSelect: vi.fn(),
      })
    );
    expect(screen.getByText(/requer permissão de leitura/)).toBeTruthy();
    expect(screen.queryByText("Internal programme")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("explicit corporate programme editor", () => {
  async function editor(
    existing?: StandardPlan,
    onSaved = vi.fn().mockResolvedValue({})
  ) {
    const user = userEvent.setup();
    render(
      createElement(StandardsPlan, {
        standardId: standard.id,
        plan: existing,
        canPlan: true,
        onSaved,
      })
    );
    await user.click(
      screen.getByRole("button", {
        name: existing ? "Editar meta" : "Definir meta",
      })
    );
    return { user, onSaved };
  }
  it("saves explicit selection, internal obligation and historical UTC start", async () => {
    const { user, onSaved } = await editor();
    await user.click(screen.getByLabelText("Incluir nos objetivos a iniciar"));
    await user.click(
      screen.getByLabelText("Marcar como obrigatória internamente")
    );
    fireEvent.change(
      screen.getByLabelText("Data de início planeada / registada"),
      { target: { value: "2024-02-29" } }
    );
    await user.click(screen.getByRole("radio", { name: /Ano/ }));
    fireEvent.change(screen.getByLabelText("Ano da meta"), {
      target: { value: "2034" },
    });
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith({
        projectId: null,
        standardId: standard.id,
        mode: "year",
        targetYear: 2034,
        targetAt: null,
        selected: true,
        mandatory: true,
        plannedStartAt: Date.UTC(2024, 1, 29),
        responsible: null,
        notes: null,
      })
    );
    expect(onSaved).toHaveBeenCalledOnce();
  });
  it("deselecting automatically clears internal mandatory flag and persists explicit false", async () => {
    const { user } = await editor(plan());
    await user.click(screen.getByLabelText("Incluir nos objetivos a iniciar"));
    const mandatory = screen.getByLabelText(
      "Marcar como obrigatória internamente"
    ) as HTMLInputElement;
    expect(mandatory.disabled).toBe(true);
    expect(mandatory.checked).toBe(false);
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({
          selected: false,
          mandatory: false,
          plannedStartAt: Date.UTC(2024, 0, 1),
        })
      )
    );
  });
  it("validates an editable start against the target without writing or marking readiness", async () => {
    const { user } = await editor(plan());
    fireEvent.change(
      screen.getByLabelText("Data de início planeada / registada"),
      { target: { value: "2035-01-01" } }
    );
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "O início não pode ser posterior"
    );
    expect(ui.save).not.toHaveBeenCalled();
  });
  it("clears editable start with explicit null without sending server-owned startedAt", async () => {
    const original = plan({
      mode: "now",
      targetYear: null,
      startedAt: Date.UTC(2025, 0, 1, 14),
    });
    const { user } = await editor(original);
    expect(screen.getAllByText(/Início efetivo registado/)).toHaveLength(1);
    fireEvent.change(
      screen.getByLabelText("Data de início planeada / registada"),
      { target: { value: "" } }
    );
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({ plannedStartAt: null, mode: "now" })
      )
    );
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("startedAt");
  });
  it("does not mount mutation hooks for non-admin read-only plan views", () => {
    render(
      createElement(StandardsPlan, {
        standardId: standard.id,
        plan: plan(),
        canPlan: false,
        onSaved: vi.fn(),
      })
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(ui.mutation).not.toHaveBeenCalled();
    expect(screen.getByText(/Compromisso interno da organização/)).toBeTruthy();
  });
  it("provides bilingual English selection and legal boundary controls", async () => {
    ui.language = "en";
    const user = userEvent.setup();
    render(
      createElement(StandardsPlan, {
        standardId: standard.id,
        canPlan: true,
        onSaved: vi.fn(),
      })
    );
    await user.click(screen.getByRole("button", { name: "Set goal" }));
    expect(
      screen.getByLabelText("Include in objectives to start")
    ).toBeTruthy();
    expect(screen.getByLabelText("Mark as internally mandatory")).toBeTruthy();
    expect(screen.getByLabelText("Planned / recorded start date")).toBeTruthy();
    expect(
      screen.getAllByText(
        /does not make a voluntary ISO standard a legal obligation/
      )
    ).toHaveLength(2);
  });
});
