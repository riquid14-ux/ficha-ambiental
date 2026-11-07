// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  StandardPlan,
  StandardWorkspace,
} from "../shared/standards-types";

const ui = vi.hoisted(() => ({
  language: "pt" as "pt" | "en",
  role: "admin",
  isAllProjects: true,
  data: undefined as StandardWorkspace | undefined,
  workspaceQuery: vi.fn(),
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
    isAllProjects: ui.isAllProjects,
    activeProject: ui.isAllProjects
      ? null
      : {
          id: 2,
          code: "SIN02",
          name: "Projeto 2",
          active: 1,
          enabledModules: null,
        },
    projects: [],
  }),
}));
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: any) => children,
}));
vi.mock("@/hooks/useBrandImage", () => ({ useBrandImage: () => ({}) }));
vi.mock("@/components/stand/StandPageHeader", () => ({
  StandPageHeader: ({ title }: any) => createElement("header", null, title),
}));
vi.mock("@/components/standards/StandardsMatrixEntry", () => ({
  default: () =>
    createElement("div", { "data-testid": "standards-matrix-entry" }),
}));
vi.mock("@/components/standards/ProjectStandardsMatrix", () => ({
  default: ({ projectId, projectCode, context }: any) =>
    createElement("div", {
      "data-testid": "project-standards-matrix",
      "data-project-id": String(projectId),
      "data-project-code": projectCode,
      "data-context": context,
    }),
}));
vi.mock("@/components/standards/StandardsDocumentReview", () => ({
  StandardsDocumentReview: ({ canWrite }: any) =>
    createElement(
      "div",
      {
        "data-testid": "standards-document-review",
        "data-can-write": String(canWrite),
      },
      "AI review workspace"
    ),
}));
vi.mock("@/components/standards/StandardsPlan", () => ({
  StandardsPlan: ({ initialEdit, canPlan }: any) =>
    createElement(
      "div",
      {
        "data-testid": "standards-plan",
        "data-initial-edit": String(initialEdit),
        "data-can-plan": String(canPlan),
      },
      initialEdit ? "Plan editor" : "Plan summary"
    ),
}));
vi.mock("@/components/standards/StandardsSteps", () => ({
  StandardsSteps: () => null,
}));
vi.mock("@/components/standards/StandardsDocuments", () => ({
  StandardsDocuments: ({ canWrite }: any) =>
    createElement("div", {
      "data-testid": "documents",
      "data-can-write": String(canWrite),
    }),
}));
vi.mock("@/components/standards/StandardsTraining", () => ({
  StandardsTraining: () => null,
}));
vi.mock("@/components/standards/StandardsRoadmap", () => ({
  StandardsRoadmap: () => null,
}));
vi.mock("@/components/standards/StandardsReview", () => ({
  StandardsReview: () => null,
}));
vi.mock("@/components/standards/StandardsRegister", () => ({
  StandardsRegister: () => null,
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
          ui.workspaceQuery(...args);
          return {
            data: ui.data,
            isLoading: false,
            error: undefined,
            refetch: ui.refetch,
          };
        },
      },
      saveRecommendation: {
        useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
      },
      savePlan: {
        useMutation: () => ({ mutateAsync: ui.savePlan, isPending: false }),
      },
    },
    standardsRegister: {
      workspace: {
        useQuery: () => ({
          data: { records: [], dossiers: [], canWrite: true },
          isLoading: false,
        }),
      },
      save: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
    },
  },
}));

import Standards from "../client/src/pages/Standards";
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
const plan = (
  standardId: string,
  overrides: Partial<StandardPlan> = {}
): StandardPlan => ({
  id: standardId === first.id ? 1 : standardId === second.id ? 2 : 3,
  scopeKey: "corporate",
  standardId,
  mode: "date",
  targetYear: null,
  targetAt: Date.UTC(2027, 0, standardId === first.id ? 10 : 20),
  selected: true,
  plannedStartAt: Date.UTC(2024, 0, 1),
  mandatory: false,
  responsible: null,
  notes: null,
  startedAt: null,
  updatedBy: 1,
  updatedAt: new Date("2026-11-06T00:00:00Z"),
  ...overrides,
});
const workspace = (
  overrides: Partial<StandardWorkspace> = {}
): StandardWorkspace => ({
  scope: "corporate",
  catalog: [first, second, third],
  projects: [],
  assessments: [],
  evidence: [],
  plans: [],
  canRead: true,
  canWrite: true,
  canPlan: true,
  ...overrides,
});

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.role = "admin";
  ui.isAllProjects = true;
  ui.data = workspace();
  ui.refetch.mockResolvedValue({ data: ui.data });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function mount() {
  return render(createElement(Standards));
}

describe("entrada corporativa de Standards · regressão nov6", () => {
  it("separa preparação das opções e ordena normas com início pelo próximo marco", () => {
    ui.data = workspace({ plans: [plan(second.id), plan(first.id)] });
    mount();
    const chosen = screen.getByRole("region", {
      name: /Standards em preparação/,
    });
    const options = screen.getByRole("region", { name: /Standards possíveis/ });
    expect(
      within(chosen)
        .getAllByRole("heading", { level: 3 })
        .map(node => node.textContent)
    ).toEqual([first.code, second.code]);
    expect(
      within(options).getByRole("heading", { name: third.code })
    ).toBeTruthy();
    expect(screen.getAllByRole("region").indexOf(chosen)).toBeGreaterThan(
      screen.getAllByRole("region").indexOf(options)
    );
  });

  it("mantém a seleção vazia com CTA e não grava metas automaticamente", async () => {
    const user = userEvent.setup();
    mount();
    const chosen = screen.getByRole("region", {
      name: /Standards em preparação/,
    });
    expect(
      within(chosen).getByText(
        "Ainda não há standards com plano e início definidos."
      )
    ).toBeTruthy();
    expect(within(chosen).queryAllByRole("listitem")).toHaveLength(0);
    await user.selectOptions(
      screen.getByLabelText("Escolher ISO a preparar"),
      first.id
    );
    await user.click(
      screen.getByRole("button", { name: "Preparar", exact: true })
    );
    expect(
      screen.getByTestId("standards-plan").getAttribute("data-initial-edit")
    ).toBe("true");
    expect(ui.savePlan).not.toHaveBeenCalled();
  });

  it("abre o editor de plano a partir do catálogo sem mutar durante a abertura", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(
      screen.getByRole("button", { name: `Preparar: ${second.code}` })
    );
    expect(
      screen.getByTestId("standards-plan").getAttribute("data-initial-edit")
    ).toBe("true");
    expect(
      screen.getByTestId("standards-plan").getAttribute("data-can-plan")
    ).toBe("true");
    expect(ui.savePlan).not.toHaveBeenCalled();
  });

  it("monta a revisão IA apenas no quinto tab e desmonta ao trocar de tab", async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual([
      "Normas",
      "Documentos comuns",
      "Preparação de auditoria",
      "Formação",
      "Análise IA · 0–20",
    ]);
    expect(screen.queryByTestId("standards-document-review")).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Análise IA · 0–20" }));
    expect(screen.getByTestId("standards-document-review")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Normas", exact: true }));
    expect(screen.queryByTestId("standards-document-review")).toBeNull();
  });

  it("permite ao dono de obra analisar, mas não configurar planos", async () => {
    const user = userEvent.setup();
    ui.role = "dono_obra";
    mount();
    expect(screen.queryByLabelText("Escolher ISO a preparar")).toBeNull();
    expect(
      screen.queryByRole("button", { name: `Preparar: ${second.code}` })
    ).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Análise IA · 0–20" }));
    expect(
      screen
        .getByTestId("standards-document-review")
        .getAttribute("data-can-write")
    ).toBe("true");
  });

  it.each(["pm", "raa"])("não expõe metadados corporativos a %s", role => {
    ui.role = role;
    mount();
    expect(ui.workspaceQuery).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ enabled: false })
    );
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText("Escolher ISO a preparar")).toBeNull();
    expect(screen.queryByText("Opções")).toBeNull();
  });

  it("mantém projetos individuais na matriz e sem revisão IA corporativa", () => {
    ui.isAllProjects = false;
    mount();
    const matrix = screen.getByTestId("project-standards-matrix");
    expect(matrix.getAttribute("data-project-id")).toBe("2");
    expect(matrix.getAttribute("data-project-code")).toBe("SIN02");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByTestId("standards-document-review")).toBeNull();
    expect(ui.workspaceQuery).not.toHaveBeenCalled();
  });

  it("apresenta os rótulos ingleses, incluindo o quinto tab e a CTA de preparação", () => {
    ui.language = "en";
    mount();
    expect(
      screen.getByRole("heading", { level: 1, name: "ISO standards" })
    ).toBeTruthy();
    expect(screen.getByText("Start Campus · Corporate")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "AI review · 0–20" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Prepare", exact: true })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Standards in preparation" })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Possible standards" })
    ).toBeTruthy();
  });
});
