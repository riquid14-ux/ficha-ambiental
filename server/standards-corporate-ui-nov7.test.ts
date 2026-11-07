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
import type { StandardPlan } from "../shared/standards-types";
import type { CorporateStandardsWorkspace } from "./standards-corporate-types";
const ui = vi.hoisted(() => ({
  language: "pt",
  role: "admin",
  isAll: true,
  workspace: undefined as CorporateStandardsWorkspace | undefined,
  query: vi.fn(),
  saveRecommendation: vi.fn(),
  savePlan: vi.fn(),
  refetch: vi.fn(),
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
    isAllProjects: ui.isAll,
    activeProject: ui.isAll
      ? null
      : { id: 2, code: "SIN02", name: "Synthetic" },
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => children,
}));
vi.mock("@/components/standards/StandardsMatrixEntry", () => ({
  default: () => null,
}));
vi.mock("@/components/standards/ProjectStandardsMatrix", () => ({
  default: () => createElement("div", { "data-testid": "project-matrix" }),
}));
vi.mock("@/components/standards/StandardsSteps", () => ({
  StandardsSteps: () => null,
}));
vi.mock("@/components/standards/StandardsDocuments", () => ({
  StandardsDocuments: () => null,
}));
vi.mock("@/components/standards/StandardsTraining", () => ({
  StandardsTraining: () => null,
}));
vi.mock("@/components/standards/StandardsReview", () => ({
  StandardsReview: () => null,
}));
vi.mock("@/components/standards/StandardsRegister", () => ({
  StandardsRegister: () => null,
}));
vi.mock("@/components/standards/StandardsDocumentReview", () => ({
  StandardsDocumentReview: () => null,
}));
vi.mock("@/components/standards/StandardsSnapshot", () => ({
  standardsSnapshotCsv: () => "",
  StandardsPrintReport: () => null,
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      workspace: {
        useQuery: (...args: unknown[]) => {
          ui.query(...args);
          return {
            data: ui.workspace,
            isLoading: false,
            error: undefined,
            refetch: ui.refetch,
          };
        },
      },
      saveRecommendation: {
        useMutation: () => ({
          mutateAsync: ui.saveRecommendation,
          isPending: false,
        }),
      },
      savePlan: {
        useMutation: () => ({ mutateAsync: ui.savePlan, isPending: false }),
      },
    },
  },
}));
import Standards from "../client/src/pages/Standards";
import { CorporateStandardsCatalog } from "../client/src/components/standards/CorporateStandardsCatalog";
import { StandardsRoadmap } from "../client/src/components/standards/StandardsRoadmap";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
const first = {
  ...STANDARD_CATALOG[0],
  requirements: STANDARD_CATALOG[0].requirements.slice(0, 1),
};
const second = {
  ...STANDARD_CATALOG[1],
  requirements: STANDARD_CATALOG[1].requirements.slice(0, 1),
};
const third = {
  ...STANDARD_CATALOG[2],
  requirements: STANDARD_CATALOG[2].requirements.slice(0, 1),
};
function plan(overrides: Partial<StandardPlan> = {}): StandardPlan {
  return {
    id: 1,
    scopeKey: "corporate",
    standardId: first.id,
    mode: "unscheduled",
    targetAt: null,
    targetYear: null,
    responsible: null,
    notes: null,
    startedAt: null,
    selected: false,
    updatedBy: 1,
    updatedAt: new Date(),
    ...overrides,
  };
}
function workspace(
  overrides: Partial<CorporateStandardsWorkspace> = {}
): CorporateStandardsWorkspace {
  return {
    scope: "corporate",
    catalog: [first, second, third],
    assessments: [],
    evidence: [],
    projects: [],
    recommendations: [],
    plans: [],
    canRead: true,
    canWrite: true,
    canPlan: true,
    ...overrides,
  };
}
function mountCatalog(
  props: Partial<React.ComponentProps<typeof CorporateStandardsCatalog>> = {}
) {
  return render(
    createElement(CorporateStandardsCatalog, {
      workspace: ui.workspace!,
      canPlan: true,
      onPrepare: vi.fn(),
      onSelect: vi.fn(),
      onSaved: ui.refetch,
      ...props,
    })
  );
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.role = "admin";
  ui.isAll = true;
  ui.workspace = workspace();
  ui.saveRecommendation.mockResolvedValue({ success: true });
  ui.savePlan.mockResolvedValue({ success: true });
  ui.refetch.mockResolvedValue({ data: ui.workspace });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("corporate entry with three independent groups", () => {
  it("shows three summary cards, distinct regions and explicit empty states without writes", () => {
    render(createElement(Standards));
    const summary = screen.getByRole("navigation", {
      name: "Organização dos standards corporativos",
    });
    expect(within(summary).getAllByRole("link")).toHaveLength(3);
    const possible = screen.getByRole("region", {
      name: "Standards possíveis",
    });
    expect(within(possible).getAllByRole("article")).toHaveLength(3);
    expect(
      screen.getByRole("region", { name: "Standards recomendados" }).textContent
    ).toContain("Ainda não há standards recomendados.");
    expect(
      screen.getByRole("region", { name: "Standards em preparação" })
        .textContent
    ).toContain("Ainda não há standards com plano e início definidos.");
    expect(ui.savePlan).not.toHaveBeenCalled();
    expect(ui.saveRecommendation).not.toHaveBeenCalled();
  });
  it("never shows a recommendation or selected goal-only plan in the preparation timeline", () => {
    ui.workspace = workspace({
      plans: [plan({ selected: true, mode: "year", targetYear: 2030 })],
      recommendations: [{ standardId: first.id, recommended: true }],
    });
    mountCatalog();
    expect(
      within(
        screen.getByRole("region", { name: "Standards recomendados" })
      ).getByRole("heading", { name: first.code })
    ).toBeTruthy();
    expect(
      within(
        screen.getByRole("region", { name: "Standards em preparação" })
      ).queryByRole("article")
    ).toBeNull();
  });
  it("persists recommend, moves the item after refresh and can remove it again", async () => {
    const mounted = mountCatalog();
    await userEvent.click(
      screen.getByRole("button", { name: `Recomendar: ${first.code}` })
    );
    expect(ui.saveRecommendation).toHaveBeenCalledWith({
      standardId: first.id,
      recommended: true,
    });
    expect(ui.refetch).toHaveBeenCalledOnce();
    ui.workspace = workspace({
      recommendations: [{ standardId: first.id, recommended: true }],
    });
    mounted.rerender(
      createElement(CorporateStandardsCatalog, {
        workspace: ui.workspace,
        canPlan: true,
        onPrepare: vi.fn(),
        onSelect: vi.fn(),
        onSaved: ui.refetch,
      })
    );
    const recommended = screen.getByRole("region", {
      name: "Standards recomendados",
    });
    const button = within(recommended).getByRole("button", {
      name: `Retirar recomendação: ${first.code}`,
    });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(button);
    expect(ui.saveRecommendation).toHaveBeenLastCalledWith({
      standardId: first.id,
      recommended: false,
    });
    expect(ui.savePlan).not.toHaveBeenCalled();
  });
  it("retains a retryable error and does not refresh on rejected write", async () => {
    ui.saveRecommendation.mockRejectedValue(
      new Error("Synthetic write rejected")
    );
    mountCatalog();
    await userEvent.click(
      screen.getByRole("button", { name: `Recomendar: ${first.code}` })
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Synthetic write rejected"
    );
    expect(
      (
        screen.getByRole("button", {
          name: `Recomendar: ${first.code}`,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
    expect(ui.refetch).not.toHaveBeenCalled();
  });
  it("does not claim an unsaved change when refresh fails after persistence", async () => {
    ui.refetch.mockRejectedValue(new Error("Synthetic refresh failure"));
    mountCatalog();
    await userEvent.click(
      screen.getByRole("button", { name: `Recomendar: ${first.code}` })
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Recomendação guardada, mas a lista não foi atualizada"
    );
    expect(
      (
        screen.getByRole("button", {
          name: `Recomendar: ${first.code}`,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });
  it("locks repeated clicks during an in-flight write", async () => {
    let resolve!: (value: unknown) => void;
    ui.saveRecommendation.mockImplementation(
      () =>
        new Promise(res => {
          resolve = res;
        })
    );
    mountCatalog();
    const button = screen.getByRole("button", {
      name: `Recomendar: ${first.code}`,
    });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(ui.saveRecommendation).toHaveBeenCalledOnce();
    resolve({ success: true });
    await waitFor(() => expect(ui.refetch).toHaveBeenCalledOnce());
  });
  it("opens the reused plan with no write then saves a start and automatically promotes to both timelines", async () => {
    const mounted = render(createElement(Standards));
    await userEvent.click(
      screen.getByRole("button", { name: `Preparar: ${first.code}` })
    );
    expect(ui.savePlan).not.toHaveBeenCalled();
    fireEvent.change(
      screen.getByLabelText("Data de início planeada / registada"),
      { target: { value: "2027-01-01" } }
    );
    await userEvent.click(screen.getByRole("radio", { name: /Sem meta/ }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar meta" }));
    await waitFor(() => expect(ui.savePlan).toHaveBeenCalledOnce());
    expect(ui.savePlan.mock.calls[0][0]).toMatchObject({
      projectId: null,
      standardId: first.id,
      mode: "unscheduled",
      selected: false,
      plannedStartAt: Date.UTC(2027, 0, 1),
    });
    ui.workspace = workspace({
      plans: [plan({ plannedStartAt: Date.UTC(2027, 0, 1) })],
    });
    mounted.rerender(createElement(Standards));
    await userEvent.click(
      screen.getByRole("button", { name: "Todas as normas" })
    );
    const preparation = screen.getByRole("region", {
      name: "Standards em preparação",
    });
    expect(
      within(preparation).getByRole("heading", { name: first.code })
    ).toBeTruthy();
    expect(within(preparation).getAllByRole("listitem")).toHaveLength(4);
    await userEvent.click(
      screen.getByRole("tab", { name: "Preparação de auditoria" })
    );
    expect(screen.getByText("1 de 3 objetivos escolhidos")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: `${first.code} · ${first.title.pt}` })
    ).toBeTruthy();
  });
  it("removes draft/goal-only selected standards from the existing roadmap while retaining dated plans", () => {
    render(
      createElement(StandardsRoadmap, {
        workspace: workspace({
          plans: [
            plan({ selected: true, mode: "year", targetYear: 2030 }),
            plan({
              id: 2,
              standardId: second.id,
              plannedStartAt: Date.UTC(2027, 0, 1),
            }),
          ],
        }),
        onOpen: vi.fn(),
        onSelect: vi.fn(),
      })
    );
    expect(screen.getByText("1 de 3 objetivos escolhidos")).toBeTruthy();
    expect(
      screen.queryByRole("heading", {
        name: `${first.code} · ${first.title.pt}`,
      })
    ).toBeNull();
    expect(
      screen.getByRole("heading", {
        name: `${second.code} · ${second.title.pt}`,
      })
    ).toBeTruthy();
  });
  it("lets an owner read groups but never renders administrative recommendation buttons", () => {
    ui.role = "dono_obra";
    ui.workspace = workspace({ canPlan: false });
    render(createElement(Standards));
    expect(
      screen.getByRole("region", { name: "Standards recomendados" })
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Recomendar:/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Preparar:/ })).toBeNull();
  });
  it("does not introduce corporate queries or controls into an individual project", () => {
    ui.isAll = false;
    render(createElement(Standards));
    expect(screen.getByTestId("project-matrix")).toBeTruthy();
    expect(ui.query).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("region", { name: "Standards possíveis" })
    ).toBeNull();
  });
  it("renders EN labels, searchable groups and a clear search action", () => {
    ui.language = "en";
    mountCatalog();
    expect(
      screen.getByRole("region", { name: "Possible standards" })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Recommended standards" })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Standards in preparation" })
    ).toBeTruthy();
    fireEvent.change(
      screen.getByPlaceholderText("Search standard or domain…"),
      { target: { value: "unknown standard" } }
    );
    expect(screen.getAllByText("No standards match your search.")).toHaveLength(
      1
    );
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeTruthy();
  });
});
