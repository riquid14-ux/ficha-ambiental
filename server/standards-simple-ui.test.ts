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
  language: "pt",
  role: "admin",
  isAllProjects: true,
  data: undefined as StandardWorkspace | undefined,
  queryError: undefined as { message: string } | undefined,
  loading: false,
  workspaceQuery: vi.fn(),
  registerQuery: vi.fn(),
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
  StandPageHeader: ({ title }: any) =>
    createElement("header", { "data-testid": "project-header" }, title),
}));
vi.mock("@/components/standards/StandardsTraining", () => ({
  StandardsTraining: () => createElement("div", null, "Cursos ISO"),
}));
vi.mock("@/components/standards/StandardsDocumentReview", () => ({
  StandardsDocumentReview: () =>
    createElement("div", { "data-testid": "iso-ai-review" }, "Análise IA"),
}));
vi.mock("@/components/standards/ProjectStandardsMatrix", () => ({
  default: ({ projectId }: any) =>
    createElement(
      "div",
      { "data-testid": "project-matrix", "data-project-id": projectId },
      "Matriz de projeto"
    ),
}));
vi.mock("@/components/standards/StandardsDocuments", () => ({
  StandardsDocuments: ({ canWrite }: any) =>
    createElement(
      "div",
      { "data-testid": "documents", "data-can-write": String(canWrite) },
      "Documentos"
    ),
}));
vi.mock("@/components/standards/StandardsRoadmap", () => ({
  StandardsRoadmap: ({ workspace, onOpen, onSelect }: any) =>
    createElement(
      "div",
      { "data-testid": "roadmap" },
      createElement(
        "button",
        { onClick: () => onSelect(workspace.catalog[0]) },
        "Abrir norma"
      ),
      createElement(
        "button",
        {
          onClick: () =>
            onOpen(
              workspace.catalog[0],
              workspace.catalog[0].requirements[0],
              "connections"
            ),
        },
        "Abrir requisito conectado"
      )
    ),
}));
vi.mock("@/components/standards/StandardsReview", () => ({
  StandardsReview: ({ initialTab, canWrite, projectId, onClose }: any) =>
    createElement(
      "div",
      {
        role: "dialog",
        "data-initial-tab": initialTab || "review",
        "data-can-write": String(canWrite),
        "data-project-id": String(projectId),
      },
      createElement("button", { onClick: onClose }, "Fechar requisito")
    ),
}));
vi.mock("@/components/standards/StandardsSnapshot", () => ({
  standardsSnapshotCsv: vi.fn(() => "csv"),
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
            isLoading: ui.loading,
            error: ui.queryError,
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
        useQuery: (...args: unknown[]) => {
          ui.registerQuery(...args);
          return {
            data: { records: [], dossiers: [], canWrite: true },
            isLoading: false,
            refetch: vi.fn(),
          };
        },
      },
      save: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
    },
  },
}));

import Standards from "../client/src/pages/Standards";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
const selected = {
  ...STANDARD_CATALOG[0],
  requirements: STANDARD_CATALOG[0].requirements.slice(0, 2),
};
const other = {
  ...STANDARD_CATALOG[1],
  requirements: STANDARD_CATALOG[1].requirements.slice(0, 1),
};
const plan: StandardPlan = {
  id: 1,
  scopeKey: "corporate",
  standardId: selected.id,
  mode: "year",
  targetYear: 2030,
  targetAt: null,
  selected: true,
  plannedStartAt: Date.UTC(2024, 0, 1),
  mandatory: false,
  responsible: "QA",
  notes: null,
  startedAt: null,
  updatedBy: 1,
  updatedAt: new Date(),
};
const workspace: StandardWorkspace = {
  catalog: [selected, other],
  projects: [],
  assessments: [],
  evidence: [],
  plans: [plan],
  canRead: true,
  canWrite: true,
  canPlan: true,
};
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.role = "admin";
  ui.isAllProjects = true;
  ui.data = workspace;
  ui.queryError = undefined;
  ui.loading = false;
  ui.refetch.mockResolvedValue({ data: workspace });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount() {
  return render(createElement(Standards));
}
async function openSelected() {
  await userEvent.click(
    screen.getByRole("button", { name: `Continuar: ${selected.code}` })
  );
}
async function openDisclosure(name: string) {
  fireEvent.click(screen.getByText(name, { selector: "summary" }));
  // jsdom does not consistently dispatch native details toggles.
  const details = screen.getByText(name, { selector: "summary" })
    .parentElement! as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
}

describe("entrada corporativa ISO simplificada", () => {
  it("apresenta quatro ações, catálogo por defeito e nenhum hero, contador global ou sidebar", () => {
    const { container } = mount();
    expect(
      screen.getByRole("heading", { level: 1, name: "Normas ISO" })
    ).toBeTruthy();
    expect(screen.getByText("Start Campus · Corporativo")).toBeTruthy();
    expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual([
      "Normas",
      "Documentos comuns",
      "Preparação de auditoria",
      "Formação",
      "Análise IA · 0–20",
    ]);
    expect(
      screen.getByRole("button", { name: `Continuar: ${selected.code}` })
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: `Continuar: ${other.code}` })
    ).toBeTruthy();
    expect(
      screen.getByRole("navigation", {
        name: "Organização dos standards corporativos",
      })
    ).toBeTruthy();
    expect(
      container.querySelector(
        "img, .standards-stat-grid, .register-section-nav"
      )
    ).toBeNull();
    expect(screen.queryByTestId("project-header")).toBeNull();
    expect(
      within(
        screen.getByRole("region", { name: "Standards em preparação" })
      ).getByRole("heading", { name: selected.code })
    ).toBeTruthy();
    expect(
      container.querySelector(".std-preparation-readiness")?.textContent
    ).not.toContain("checkpoint");
    expect(container.querySelector(".std-simple-catalog-grid")).toBeNull();
    expect(
      within(
        screen.getByRole("region", { name: "Standards possíveis" })
      ).getByRole("button", { name: `Preparar: ${other.code}` })
    ).toBeTruthy();
    expect(ui.registerQuery).not.toHaveBeenCalled();
    expect(
      container.querySelector(".std-simple-export")?.hasAttribute("open")
    ).toBe(false);
    expect(screen.queryByRole("tab", { name: /Conexões ISO/ })).toBeNull();
  });
  it("permite pesquisar em todas as três divisórias sem criar seleção", async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getAllByRole("button", { name: /^Continuar:/ })).toHaveLength(
      2
    );
    await user.type(screen.getByRole("textbox"), other.code);
    expect(
      screen.queryByRole("button", { name: `Continuar: ${selected.code}` })
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: `Continuar: ${other.code}` })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Standards em preparação" })
    ).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Standards recomendados" })
    ).toBeTruthy();
    expect(ui.savePlan).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getAllByRole("button", { name: /^Continuar:/ })).toHaveLength(
      2
    );
    cleanup();
    ui.data = { ...workspace, plans: [] };
    mount();
    expect(screen.getAllByRole("button", { name: /^Continuar:/ })).toHaveLength(
      2
    );
  });
  it("mostra passos imediatamente após o cabeçalho e recolhe metas e fontes sem roadmap duplicado", async () => {
    const { container } = mount();
    await openSelected();
    const header = container.querySelector(".std-simple-detail-header")!;
    expect(
      header.nextElementSibling?.classList.contains("std-steps-workspace")
    ).toBe(true);
    expect(
      screen.getByRole("button", {
        name: `Abrir requisito: ${selected.requirements[0].title.pt}`,
      })
    ).toBeTruthy();
    for (const name of ["Meta e datas", "Sobre a norma e fontes"]) {
      expect(
        screen
          .getByText(name, { selector: "summary" })
          .parentElement?.hasAttribute("open")
      ).toBe(false);
    }
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(screen.queryByTestId("roadmap")).toBeNull();
    expect(
      container.querySelector(".std-workflow-counters, .std-workflow-review")
    ).toBeNull();
    await userEvent.click(
      screen.getByRole("button", {
        name: `Abrir requisito: ${selected.requirements[0].title.pt}`,
      })
    );
    expect(screen.getByRole("dialog").getAttribute("data-project-id")).toBe(
      "null"
    );
    expect(screen.getByRole("dialog").getAttribute("data-can-write")).toBe(
      "true"
    );
  });
  it.each(["admin", "dono_obra"])(
    "conserva avaliação para %s e restringe metas a admin",
    async role => {
      ui.role = role;
      mount();
      await openSelected();
      await openDisclosure("Meta e datas");
      const details = screen.getByText("Meta e datas", {
        selector: "summary",
      }).parentElement!;
      const editButtons = within(details).queryAllByRole("button");
      expect(editButtons.length > 0).toBe(role === "admin");
      expect(ui.savePlan).not.toHaveBeenCalled();
    }
  );
  it("preserva leitura sem escrita nas referências e no diálogo", async () => {
    ui.data = { ...workspace, canWrite: false };
    mount();
    await userEvent.click(
      screen.getByRole("tab", { name: "Documentos comuns" })
    );
    expect(screen.getByTestId("documents").getAttribute("data-can-write")).toBe(
      "false"
    );
    await userEvent.click(
      screen.getByRole("tab", { name: "Normas", exact: true })
    );
    await openSelected();
    await userEvent.click(
      screen.getByRole("button", {
        name: `Abrir requisito: ${selected.requirements[0].title.pt}`,
      })
    );
    expect(screen.getByRole("dialog").getAttribute("data-can-write")).toBe(
      "false"
    );
  });
  it.each(["pm", "raa"])(
    "não divulga catálogo nem exportações corporativas a %s",
    role => {
      ui.role = role;
      mount();
      expect(ui.workspaceQuery).toHaveBeenCalledWith(
        {},
        expect.objectContaining({ enabled: false })
      );
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByText(selected.code)).toBeNull();
      expect(screen.queryByText("Opções")).toBeNull();
      expect(
        screen.getByText("Outros referenciais e registos", {
          selector: "summary",
        })
      ).toBeTruthy();
    }
  );
  it("mantém os registos periféricos disponíveis numa secção secundária recolhida", async () => {
    mount();
    await openDisclosure("Outros referenciais e registos");
    for (const label of [
      "Planeamento",
      "Licenças",
      "Rede elétrica",
      "Radar regulatório",
      "Referenciais de materiais",
    ]) {
      expect(
        screen.getByRole("button", { name: new RegExp(label) })
      ).toBeTruthy();
    }
    expect(
      screen.queryByRole("button", { name: "Normas ISO corporativas" })
    ).toBeNull();
    expect(ui.registerQuery).toHaveBeenCalledWith({}, expect.any(Object));
  });
  it("preserva initialTab connections quando um callback abre o requisito", async () => {
    mount();
    await userEvent.click(
      screen.getByRole("tab", { name: "Preparação de auditoria" })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Abrir requisito conectado" })
    );
    expect(screen.getByRole("dialog").getAttribute("data-initial-tab")).toBe(
      "connections"
    );
  });
  it("não altera o espaço individual nem solicita o workspace ISO", () => {
    ui.isAllProjects = false;
    mount();
    expect(screen.queryByRole("heading", { name: "Normas ISO" })).toBeNull();
    expect(ui.workspaceQuery).not.toHaveBeenCalled();
    expect(ui.registerQuery).not.toHaveBeenCalled();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(
      screen.getByTestId("project-matrix").getAttribute("data-project-id")
    ).toBe("2");
    expect(screen.queryByTestId("iso-ai-review")).toBeNull();
  });
  it("preserva loading e erro sem apresentar dados desatualizados", () => {
    ui.loading = true;
    mount();
    expect(screen.getByRole("status")).toBeTruthy();
    cleanup();
    ui.loading = false;
    ui.queryError = { message: "Falha de ligação" };
    mount();
    expect(screen.getByRole("alert").textContent).toContain("Falha de ligação");
    expect(screen.queryByRole("tab")).toBeNull();
  });
});
