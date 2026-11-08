// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  emptyMatrixCell,
  type MatrixWorkspace,
} from "../shared/project-standards-matrix";
import type { MatrixNumericRequirement } from "../shared/project-standards-constraints";
import { compileMatrixRowNeeds } from "../shared/project-standards-summary";
import { elementNextAction } from "../client/src/components/standards/standards-element-workspace-summary";

const mocks = vi.hoisted(() => ({
  workspace: null as unknown,
  language: "pt",
  save: vi.fn(),
  configure: vi.fn(),
  refetch: vi.fn(),
  docs: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    projectStandards: {
      workspace: {
        useQuery: () => ({
          data: mocks.workspace,
          isLoading: false,
          error: null,
          refetch: mocks.refetch,
        }),
      },
      saveCell: {
        useMutation: () => ({ mutateAsync: mocks.save, isPending: false }),
      },
      configure: {
        useMutation: () => ({ mutateAsync: mocks.configure, isPending: false }),
      },
      saveReference: {
        useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
      },
      elementDocuments: {
        useQuery: (input: unknown) => {
          mocks.docs(input);
          return {
            isLoading: false,
            error: null,
            data: {
              canReadDocuments: true,
              materials: [
                {
                  id: 1,
                  elementName: "LED fornecido",
                  recordStatus: "proposed",
                },
              ],
              documents: [
                {
                  id: 1,
                  materialId: 1,
                  filename: "ensaio.pdf",
                  url: "/api/storage/object/leed/ensaio.pdf",
                },
              ],
              credits: [],
            },
          };
        },
      },
    },
    standardsRegister: {
      workspace: { useQuery: () => ({ data: { records: [] } }) },
    },
  },
}));
import ProjectStandardsMatrix from "../client/src/components/standards/ProjectStandardsMatrix";

const limit = (
  value: number,
  overrides: Partial<MatrixNumericRequirement> = {}
): MatrixNumericRequirement => ({
  id: `limit-${value}`,
  metric: "test-efficacy",
  label: "Eficácia registada",
  operator: "min",
  value,
  unit: "lm/W",
  scope: "Luminária completa",
  basis: "Ensaio com driver",
  reference: `Caderno R2 §${value}`,
  sourceUrl: "https://example.org/caderno-r2",
  confirmed: true,
  ...overrides,
});
const workspace = (): MatrixWorkspace => ({
  config: {
    rows: [
      { id: "test-led", label: "LED", area: "eletrico" },
      { id: "test-concrete", label: "Betão", area: "estrutura" },
      { id: "test-bms", label: "BMS", area: "eletrico" },
    ],
    columns: [{ id: "test-source", label: "Caderno R2", kind: "standard" }],
    includeLeed: false,
    referenceDefinitions: {
      "test-led:test-source": {
        pt: {
          scope: "Luminárias deste projeto",
          reference: "Caderno R2",
          checks: [
            {
              id: "test-power",
              title: "Verificar potência do sistema",
              detail:
                "Usar potência total do driver e luminária; preservar esta ressalva.",
              reference: "Caderno R2 §7",
              documents: ["Relatório de ensaio"],
            },
          ],
          documents: ["Ficha técnica da luminária"],
          sources: [
            {
              title: "Fonte de projeto R2",
              url: "https://example.org/caderno-r2",
            },
          ],
        },
      },
    },
  },
  cells: {
    "test-led:test-source": {
      ...emptyMatrixCell(),
      numericRequirements: [limit(90), limit(100)],
      requirement: "Potência do sistema completo ≤ 42 W, incluindo driver.",
      reference: "Caderno R2 §7",
      sourceUrl: "https://example.org/caderno-r2",
    },
    "test-concrete:test-source": {
      ...emptyMatrixCell(),
      numericRequirements: [
        limit(0, {
          operator: "max",
          label: "Limite de ensaio",
          metric: "test-zero",
          unit: "kg",
          scope: "Formulação de ensaio",
          basis: "Massa seca",
        }),
      ],
    },
  },
  revision: 4,
  canWrite: true,
  canConfigure: true,
  isoOptions: [],
  leed: null,
  updatedAt: null,
});
const show = () =>
  render(
    React.createElement(ProjectStandardsMatrix, {
      projectId: 31,
      projectCode: "SIN02",
      context: "SIN02 · Projeto de ensaio",
    })
  );
const selected = () =>
  screen.getByRole("region", { name: "Elemento selecionado" });
beforeEach(() => {
  mocks.workspace = workspace();
  mocks.language = "pt";
  mocks.refetch.mockResolvedValue({ data: mocks.workspace });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("November 8 element-first requirements", () => {
  it("defaults to one actionable element without dialogs or private-document queries and retains the collapsed legacy matrix", () => {
    const { container } = show();
    expect(
      screen
        .getByRole("button", { name: "Por elemento" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      container
        .querySelector(".nov8-element-matrix-panel")
        ?.hasAttribute("open")
    ).toBe(false);
    expect(container.querySelector(".psm-table tbody")).toBeTruthy();
    expect(
      within(selected()).getByRole("heading", { name: "LED" })
    ).toBeTruthy();
    for (const name of [
      "O que cumprir",
      "O que entregar",
      "O que falta",
      "Próxima ação",
    ])
      expect(within(selected()).getByRole("heading", { name })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.docs).not.toHaveBeenCalled();
    expect(container.querySelectorAll("details[open]")).toHaveLength(0);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("shows the governing numeric limit, exact saved string, measurement basis, source and preparatory documents", () => {
    show();
    const panel = selected();
    expect(panel.querySelector(".psm-final-number")?.textContent).toContain(
      "Mínimo 100 lm/W"
    );
    expect(panel.querySelector(".psm-final-number")?.textContent).not.toContain(
      "90"
    );
    expect(
      within(panel).getByText(
        "Potência do sistema completo ≤ 42 W, incluindo driver."
      )
    ).toBeTruthy();
    expect(panel.querySelector(".psm-final-scope")?.textContent).toBe(
      "Luminária completa · Ensaio com driver"
    );
    expect(
      within(panel)
        .getByRole("link", { name: "Caderno R2 §100" })
        .getAttribute("href")
    ).toBe("https://example.org/caderno-r2");
    expect(within(panel).getByText("Ficha técnica da luminária")).toBeTruthy();
    expect(
      within(panel).getByText(/Não significa que foram entregues/)
    ).toBeTruthy();
  });
  it("selects the correct row and distinguishes actual zero from an unknown limit", () => {
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Selecionar elemento · Betão" })
    );
    expect(selected().querySelector(".psm-final-number")?.textContent).toBe(
      "Máximo 0 kg"
    );
    expect(within(selected()).queryByText(/42 W/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Selecionar elemento · BMS" })
    );
    expect(selected().querySelector(".psm-final-number")).toBeNull();
    expect(
      within(selected()).getByText(/Não significa limite zero/)
    ).toBeTruthy();
  });
  it("filters selectable rows by area and search and never leaves a hidden row selected", () => {
    show();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Área / elemento" }),
      { target: { value: "estrutura" } }
    );
    expect(
      screen.queryByRole("button", { name: "Selecionar elemento · LED" })
    ).toBeNull();
    expect(
      within(selected()).getByRole("heading", { name: "Betão" })
    ).toBeTruthy();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Área / elemento" }),
      { target: { value: "all" } }
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Procurar LED, BMS, betão…" }),
      { target: { value: "BMS" } }
    );
    expect(
      within(selected()).getByRole("heading", { name: "BMS" })
    ).toBeTruthy();
  });
  it("toggles matrix intersections on and returns to the default element workspace", () => {
    const { container } = show();
    fireEvent.click(
      screen.getByRole("button", { name: "Matriz", exact: true })
    );
    expect(
      container
        .querySelector(".nov8-element-matrix-panel")
        ?.hasAttribute("open")
    ).toBe(true);
    expect(screen.queryByTestId("element-workspace")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(container.querySelector(".psm-cell-indicator")).toBeTruthy();
    expect(screen.getByText("Verificações inventariadas")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Por elemento" }));
    expect(screen.getByTestId("element-workspace")).toBeTruthy();
  });
  it("opens the clicked criterion in a single correct cell with real source and private-document links", () => {
    show();
    fireEvent.click(
      within(selected()).getByRole("button", {
        name: /LED · Abrir referencial · Caderno R2 · Verificar potência do sistema/,
      })
    );
    const dialog = screen.getByRole("dialog");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(
      within(dialog).getByRole("heading", { name: "LED · Caderno R2" })
    ).toBeTruthy();
    expect(
      dialog
        .querySelector('[data-requirement-id="test-power"]')
        ?.getAttribute("data-focused")
    ).toBe("true");
    expect(mocks.docs).toHaveBeenCalledWith({
      projectId: 31,
      rowId: "test-led",
    });
    expect(
      within(dialog)
        .getByRole("link", { name: /ensaio.pdf/ })
        .getAttribute("href")
    ).toBe("/api/storage/object/leed/ensaio.pdf");
    expect(dialog.querySelectorAll("details[open]")).toHaveLength(0);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("keeps Admin settings at the title and enforces canConfigure and read-only behavior", () => {
    const view = show();
    const settings = screen.getByRole("button", {
      name: "Definições da matriz",
    });
    expect(
      settings.closest(".psm-title-row")?.querySelector("h1")
    ).toBeTruthy();
    fireEvent.click(settings);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(mocks.configure).not.toHaveBeenCalled();
    view.unmount();
    mocks.workspace = { ...workspace(), canConfigure: false, canWrite: false };
    show();
    expect(
      screen.queryByRole("button", { name: "Definições da matriz" })
    ).toBeNull();
    expect(
      within(selected()).getByRole("heading", { name: "O que cumprir" })
    ).toBeTruthy();
    expect(screen.queryByLabelText("Valor")).toBeNull();
  });
  it("provides English controls without treating unconfirmed limits as final", () => {
    const ws = workspace();
    ws.cells["test-led:test-source"].numericRequirements = [
      limit(100, { confirmed: false }),
    ];
    mocks.workspace = ws;
    mocks.language = "en";
    show();
    expect(screen.getByRole("button", { name: "By element" })).toBeTruthy();
    const panel = screen.getByRole("region", { name: "Selected element" });
    expect(panel.querySelector(".psm-final-number")).toBeNull();
    expect(
      within(panel).getByRole("heading", { name: "What to meet" })
    ).toBeTruthy();
    expect(
      within(panel).getByRole("heading", { name: "Next action" })
    ).toBeTruthy();
  });
  it("routes conflict resolution to the actual source intersection rather than the first column", () => {
    const ws = workspace();
    const column = {
      id: "other",
      label: "Fonte conflitante",
      kind: "standard" as const,
    };
    ws.config.columns.unshift(column);
    ws.cells["test-led:test-source"].numericRequirements = [
      limit(100),
      limit(80, { id: "max-80", operator: "max" }),
    ];
    const summary = compileMatrixRowNeeds({
      row: ws.config.rows[0],
      columns: ws.config.columns,
      cells: ws.cells,
      projectCode: "SIN02",
      leed: null,
      language: "pt",
    });
    expect(elementNextAction(summary)?.reference.column.id).toBe("test-source");
    expect(elementNextAction(summary)?.reason).toBe("reviewConflict");
  });
});
