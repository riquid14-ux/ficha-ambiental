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
  role: "admin",
  data: undefined as StandardWorkspace | undefined,
  save: vi.fn(),
  refetch: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: ui.role } }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    loading: false,
    isAllProjects: true,
    activeProject: null,
    projects: [],
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => children,
}));
vi.mock("@/components/standards/StandardsMatrixEntry", () => ({
  default: () => null,
}));
vi.mock("@/components/standards/StandardsRegister", () => ({
  StandardsRegister: () => null,
}));
vi.mock("@/components/standards/StandardsSnapshot", () => ({
  StandardsPrintReport: () => null,
  standardsSnapshotCsv: () => "",
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      workspace: {
        useQuery: () => ({
          data: ui.data,
          isLoading: false,
          refetch: ui.refetch,
        }),
      },
      saveRecommendation: {
        useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
      },
      savePlan: {
        useMutation: () => {
          ui.mutation();
          return { isPending: false, mutateAsync: ui.save };
        },
      },
    },
  },
}));
import Standards from "../client/src/pages/Standards";
import { StandardsPlan } from "../client/src/components/standards/StandardsPlan";
import {
  StandardsPreparationTimeline,
  nextPreparationMilestone,
  orderPreparationStandards,
  preparationTimelineText,
} from "../client/src/components/standards/StandardsPreparationTimeline";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
const standard = {
  ...STANDARD_CATALOG[0],
  requirements: STANDARD_CATALOG[0].requirements.slice(0, 2),
};
const other = {
  ...STANDARD_CATALOG[1],
  requirements: STANDARD_CATALOG[1].requirements.slice(0, 1),
};
const third = {
  ...STANDARD_CATALOG[2],
  requirements: STANDARD_CATALOG[2].requirements.slice(0, 1),
};
const NOW = Date.UTC(2026, 10, 6, 10);
function plan(overrides: Partial<StandardPlan> = {}): StandardPlan {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: standard.id,
    mode: "unscheduled",
    targetYear: null,
    targetAt: null,
    selected: true,
    mandatory: false,
    plannedStartAt: null,
    preparationAt: null,
    internalAuditAt: null,
    externalAuditAt: null,
    responsible: null,
    notes: null,
    startedAt: null,
    updatedBy: 1,
    updatedAt: new Date(NOW),
    ...overrides,
  };
}
function workspace(
  overrides: Partial<StandardWorkspace> = {}
): StandardWorkspace {
  return {
    catalog: [standard, other, third],
    projects: [],
    assessments: [],
    evidence: [],
    plans: [],
    canRead: true,
    canWrite: true,
    canPlan: true,
    ...overrides,
  };
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.role = "admin";
  ui.data = workspace();
  ui.save.mockResolvedValue({});
  ui.refetch.mockResolvedValue({ data: ui.data });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("preparation hierarchy and honest timeline", () => {
  it("keeps all three groups visible with explicit empty preparation and available options", async () => {
    const user = userEvent.setup();
    const { container } = render(createElement(Standards));
    const chosen = screen.getByRole("region", {
      name: "Standards em preparação",
    });
    expect(
      within(chosen).getByText(
        "Ainda não há standards com plano e início definidos."
      )
    ).toBeTruthy();
    expect(within(chosen).queryAllByRole("listitem")).toHaveLength(0);
    expect(chosen.textContent).not.toMatch(/202[0-9]/);
    expect(container.querySelector(".std-simple-catalog-grid")).toBeNull();
    expect(
      within(
        screen.getByRole("region", { name: "Standards possíveis" })
      ).getAllByRole("article")
    ).toHaveLength(3);
    await user.selectOptions(
      screen.getByLabelText("Escolher ISO a preparar"),
      standard.id
    );
    expect(
      screen.getByRole("button", { name: "Preparar", exact: true })
    ).toBeTruthy();
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.mutation).not.toHaveBeenCalled();
  });
  it("opens Prepare directly in the plan editor, with no selected checkbox, date or year invented, and cancellation writes nothing", async () => {
    const user = userEvent.setup();
    render(createElement(Standards));
    await user.click(
      screen.getByRole("button", { name: `Preparar: ${other.code}` })
    );
    const details = screen.getByText("Meta e datas", {
      selector: "summary",
    }).parentElement!;
    expect(details.hasAttribute("open")).toBe(true);
    expect(
      (
        screen.getByLabelText(
          "Incluir nos objetivos a iniciar"
        ) as HTMLInputElement
      ).checked
    ).toBe(false);
    expect(
      screen
        .getAllByRole("radio")
        .every(radio => !(radio as HTMLInputElement).checked)
    ).toBe(true);
    for (const label of [
      "Preparação / documentação",
      "Auditoria interna",
      "Auditoria externa / meta",
    ])
      expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe("");
    await user.click(screen.getByRole("radio", { name: /Ano/ }));
    expect(
      (screen.getByLabelText("Ano da meta") as HTMLInputElement).value
    ).toBe("");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(ui.save).not.toHaveBeenCalled();
  });
  it("lets Admin pick any norm from the top selector without saving merely by opening", async () => {
    const user = userEvent.setup();
    render(createElement(Standards));
    const prepare = screen.getByRole("button", {
      name: "Preparar",
      exact: true,
    }) as HTMLButtonElement;
    expect(prepare.disabled).toBe(true);
    await user.selectOptions(
      screen.getByLabelText("Escolher ISO a preparar"),
      standard.id
    );
    expect(ui.save).not.toHaveBeenCalled();
    await user.click(prepare);
    expect(screen.getByRole("button", { name: "Guardar meta" })).toBeTruthy();
    expect(ui.save).not.toHaveBeenCalled();
  });
  it("orders chosen standards by upcoming real milestones, annual-only and undated last; options remain separate", () => {
    ui.data = workspace({
      plans: [
        plan({
          mode: "year",
          targetYear: 2100,
          plannedStartAt: Date.UTC(2024, 0, 1),
          preparationAt: Date.UTC(2099, 0, 1),
        }),
        plan({
          id: 2,
          standardId: other.id,
          plannedStartAt: Date.UTC(2024, 0, 1),
          preparationAt: Date.UTC(2098, 0, 1),
        }),
      ],
    });
    render(createElement(Standards));
    const chosen = screen.getByRole("region", {
      name: "Standards em preparação",
    });
    expect(
      within(chosen)
        .getAllByRole("article")
        .map(card => within(card).getByRole("heading").textContent)
    ).toEqual([other.code, standard.code]);
    expect(
      within(
        screen.getByRole("region", { name: "Standards possíveis" })
      ).getAllByRole("article")
    ).toHaveLength(1);
    expect(
      nextPreparationMilestone(plan({ mode: "year", targetYear: 2030 }), NOW)
    ).toBeNull();
    expect(
      orderPreparationStandards(
        [standard, other, third],
        [
          plan({ preparationAt: Date.UTC(2027, 0, 3) }),
          plan({ standardId: other.id, internalAuditAt: Date.UTC(2027, 0, 1) }),
        ],
        NOW
      ).map(row => row.id)
    ).toEqual([other.id, standard.id, third.id]);
  });
  it("ignores elapsed start when real future milestones remain and preserves null-last without mutating catalogue", () => {
    const original = [standard, other];
    const start = Date.UTC(2024, 0, 1);
    const future = Date.UTC(2027, 0, 1);
    const value = plan({ plannedStartAt: start, preparationAt: future });
    expect(nextPreparationMilestone(value, NOW)).toBe(future);
    expect(nextPreparationMilestone(plan({ plannedStartAt: start }), NOW)).toBe(
      start
    );
    orderPreparationStandards(original, [value], NOW);
    expect(original).toEqual([standard, other]);
  });
  it("renders past audit dates as needing confirmation, never as complete or certified", () => {
    render(
      createElement(StandardsPreparationTimeline, {
        standard,
        workspace: workspace({
          plans: [
            plan({
              plannedStartAt: Date.UTC(2024, 0, 1),
              preparationAt: Date.UTC(2024, 2, 1),
              internalAuditAt: Date.UTC(2024, 3, 1),
              externalAuditAt: Date.UTC(2024, 4, 1),
              mode: "date",
              targetAt: Date.UTC(2024, 5, 1),
            }),
          ],
        }),
        canPlan: true,
        onRequirements: vi.fn(),
        onConfigure: vi.fn(),
      })
    );
    expect(screen.getAllByText("Data passada · confirmar")).toHaveLength(4);
    expect(screen.getByText("Por iniciar")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByText("Meta interna: 01/06/2024")).toBeTruthy();
    expect(
      screen.queryByText(/concluíd|certificad|completed|certified/i)
    ).toBeNull();
  });
  it("labels a target as an internal goal, not a booked external audit", () => {
    render(
      createElement(StandardsPreparationTimeline, {
        standard,
        workspace: workspace({
          plans: [plan({ mode: "date", targetAt: Date.UTC(2099, 0, 1) })],
        }),
        canPlan: true,
        onRequirements: vi.fn(),
        onConfigure: vi.fn(),
      })
    );
    expect(screen.getByText("Meta interna", { exact: true })).toBeTruthy();
    expect(screen.queryByText("Planeado", { exact: true })).toBeNull();
  });
  it("uses only a recorded actual start to mark preparation as begun without granting readiness", () => {
    render(
      createElement(StandardsPreparationTimeline, {
        standard,
        workspace: workspace({
          plans: [plan({ mode: "now", startedAt: Date.UTC(2024, 0, 1, 10) })],
        }),
        canPlan: true,
        onRequirements: vi.fn(),
        onConfigure: vi.fn(),
      })
    );
    expect(screen.getByText("Início registado")).toBeTruthy();
    expect(screen.getByText("Em preparação")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
  });
  it.each(["guidance", "verification", "technical"] as const)(
    "uses non-certification review labels for %s in EN",
    kind => {
      ui.language = "en";
      const item = { ...standard, kind };
      render(
        createElement(StandardsPreparationTimeline, {
          standard: item,
          workspace: workspace({
            catalog: [item],
            plans: [plan({ mode: "year", targetYear: 2030 })],
          }),
          canPlan: false,
          onRequirements: vi.fn(),
          onConfigure: vi.fn(),
        })
      );
      expect(screen.getByText("Internal review")).toBeTruthy();
      expect(screen.queryByText("External audit / goal")).toBeNull();
      expect(screen.getByText("Year only")).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: /Configure plan/ })
      ).toBeNull();
    }
  );
  it("does not offer programme selection to owners", () => {
    ui.role = "dono_obra";
    ui.data = workspace({ canPlan: false, plans: [plan()] });
    render(createElement(Standards));
    expect(screen.queryByLabelText("Escolher ISO a preparar")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Preparar:/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^Configurar plano:/ })
    ).toBeNull();
    expect(ui.mutation).not.toHaveBeenCalled();
  });
  it("opens timeline configuration and requirements through distinct actions", async () => {
    const configure = vi.fn(),
      requirements = vi.fn();
    const user = userEvent.setup();
    render(
      createElement(StandardsPreparationTimeline, {
        standard,
        workspace: workspace({ plans: [plan()] }),
        canPlan: true,
        onRequirements: requirements,
        onConfigure: configure,
      })
    );
    await user.click(
      screen.getByRole("button", { name: `Configurar plano: ${standard.code}` })
    );
    await user.click(
      screen.getByRole("button", { name: `Continuar: ${standard.code}` })
    );
    await user.click(screen.getByRole("button", { name: /^Início:/ }));
    expect(configure).toHaveBeenCalledTimes(2);
    expect(requirements).toHaveBeenCalledOnce();
  });
  it("supplies explicit PT and EN for every local timeline string", () => {
    for (const pair of Object.values(preparationTimelineText)) {
      expect(pair.pt.trim()).not.toBe("");
      expect(pair.en.trim()).not.toBe("");
    }
  });
});

describe("milestone editing", () => {
  it("saves only intentionally edited nullable dates, preserving omission for the others", async () => {
    const user = userEvent.setup();
    render(
      createElement(StandardsPlan, {
        standardId: standard.id,
        plan: plan({
          preparationAt: Date.UTC(2025, 0, 1),
          externalAuditAt: Date.UTC(2030, 0, 1),
        }),
        initialEdit: true,
        canPlan: true,
        onSaved: ui.refetch,
      })
    );
    fireEvent.change(screen.getByLabelText("Preparação / documentação"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Auditoria interna"), {
      target: { value: "2028-02-29" },
    });
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() => expect(ui.save).toHaveBeenCalledOnce());
    expect(ui.save.mock.calls[0][0]).toMatchObject({
      projectId: null,
      selected: true,
      preparationAt: null,
      internalAuditAt: Date.UTC(2028, 1, 29),
    });
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("externalAuditAt");
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("startedAt");
  });
  it("rejects a milestone earlier than the preceding stage without writing", async () => {
    const user = userEvent.setup();
    render(
      createElement(StandardsPlan, {
        standardId: standard.id,
        plan: plan(),
        initialEdit: true,
        canPlan: true,
        onSaved: ui.refetch,
      })
    );
    fireEvent.change(screen.getByLabelText("Preparação / documentação"), {
      target: { value: "2028-02-29" },
    });
    fireEvent.change(screen.getByLabelText("Auditoria interna"), {
      target: { value: "2027-01-01" },
    });
    await user.click(screen.getByRole("button", { name: "Guardar meta" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "Os marcos com data devem seguir a ordem"
    );
    expect(ui.save).not.toHaveBeenCalled();
  });
});
