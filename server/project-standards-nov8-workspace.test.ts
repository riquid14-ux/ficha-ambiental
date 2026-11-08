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
  matrixLeedColumnKey,
  type MatrixWorkspace,
} from "../shared/project-standards-matrix";
import type { MatrixNumericRequirement } from "../shared/project-standards-constraints";
import { compileMatrixRowNeeds } from "../shared/project-standards-summary";
import { matrixGuidanceDraft } from "../shared/project-standards-guidance";
import { elementRequirementSheet } from "../shared/project-standards-sheet";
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
const choose = (id: string) => {
  if (!screen.queryByRole("region", { name: "Elemento selecionado" })) {
    fireEvent.click(screen.getByRole("button", { name: "Por elemento" }));
  }
  fireEvent.change(
    screen.getByRole("combobox", { name: "Selecionar elemento" }),
    { target: { value: id } }
  );
};
const sheet = () => within(selected()).getByRole("table");
beforeEach(() => {
  mocks.workspace = workspace();
  mocks.language = "pt";
  mocks.refetch.mockResolvedValue({ data: mocks.workspace });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("November 8 matrix-first with secondary element requirements", () => {
  it("starts with the real matrix, no workshop, dialogs or private-document queries; element selection remains secondary", () => {
    const { container } = show();
    expect(
      screen
        .getByRole("button", { name: "Matriz", exact: true })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      container
        .querySelector(".nov8-element-matrix-panel")
        ?.hasAttribute("open")
    ).toBe(true);
    expect(container.querySelector(".psm-table tbody")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.queryByTestId("element-workspace")).toBeNull();
    expect(container.querySelector(".workshop-switch")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Por elemento" }));
    expect(
      within(selected()).getByRole("heading", {
        name: "Escolha um material ou elemento",
      })
    ).toBeTruthy();
    expect(
      screen
        .getByRole("combobox", { name: "Selecionar elemento" })
        .getAttribute("value") ||
        (
          screen.getByRole("combobox", {
            name: "Selecionar elemento",
          }) as HTMLSelectElement
        ).value
    ).toBe("");
    expect(container.querySelectorAll(".nov8-element-choice")).toHaveLength(0);
    expect(within(selected()).queryByRole("table")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.docs).not.toHaveBeenCalled();
    expect(container.querySelectorAll("details[open]")).toHaveLength(0);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("shows the governing numeric limit, exact saved string, measurement basis, source and preparatory documents", () => {
    show();
    choose("test-led");
    const panel = sheet();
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
    expect(
      within(panel).getAllByText("Ficha técnica da luminária").length
    ).toBeGreaterThan(0);
    expect(
      within(selected()).getByText(/Não significa que foram entregues/)
    ).toBeTruthy();
    for (const name of [
      "Parâmetro",
      "Limite / requisito final",
      "Documento a entregar",
      "Origem / status",
    ])
      expect(within(panel).getByRole("columnheader", { name })).toBeTruthy();
    expect(panel.textContent).not.toMatch(/Conforme|Aprovado|Verified|Passed/);
  });
  it("selects the correct row and distinguishes actual zero from an unknown limit", () => {
    show();
    choose("test-concrete");
    expect(sheet().querySelector(".psm-final-number")?.textContent).toBe(
      "Máximo 0 kg"
    );
    expect(within(selected()).queryByText(/42 W/)).toBeNull();
    choose("test-bms");
    expect(sheet().querySelector(".psm-final-number")).toBeNull();
    expect(
      within(selected()).getByText(/Não significa limite zero/)
    ).toBeTruthy();
  });
  it("filters selectable rows by area and search and never leaves a hidden row selected", () => {
    show();
    choose("test-led");
    fireEvent.change(
      screen.getByRole("combobox", { name: "Área / elemento" }),
      { target: { value: "estrutura" } }
    );
    expect(
      screen.queryByRole("option", { name: "LED", exact: true })
    ).toBeNull();
    expect(
      within(selected()).getByRole("heading", {
        name: "Escolha um material ou elemento",
      })
    ).toBeTruthy();
    choose("test-concrete");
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
      within(selected()).getByRole("heading", {
        name: "Escolha um material ou elemento",
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("option", { name: "BMS", exact: true })
    ).toBeTruthy();
    choose("test-bms");
    expect(
      within(selected()).getByRole("heading", { name: "BMS" })
    ).toBeTruthy();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Procurar LED, BMS, betão…" }),
      { target: { value: "nothing-found" } }
    );
    expect(
      (
        screen.getByRole("combobox", {
          name: "Selecionar elemento",
        }) as HTMLSelectElement
      ).disabled
    ).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("keeps matrix intersections primary and exposes the element workspace only by request", () => {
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
    choose("test-led");
    const process = within(selected()).getByTestId("process-guidance");
    fireEvent.click(
      within(process).getByText("Orientações/documentação de processo")
    );
    fireEvent.click(within(process).getByText("Verificar potência do sistema"));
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
    choose("test-led");
    expect(
      within(selected()).getByRole("heading", { name: "Folha de requisitos" })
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
    expect(
      screen
        .getByRole("button", { name: "Matrix", exact: true })
        .getAttribute("aria-pressed")
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "By element" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Select element" }), {
      target: { value: "test-led" },
    });
    const panel = screen.getByRole("region", { name: "Selected element" });
    expect(panel.querySelector(".psm-final-number")).toBeNull();
    expect(
      within(panel).getByRole("heading", { name: "Requirements sheet" })
    ).toBeTruthy();
    expect(
      within(panel).getByText("No confirmed final numeric limit")
    ).toBeTruthy();
    expect(within(panel).getByRole("table").textContent).toContain(
      "Does not contribute to the final limit"
    );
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
  it("keeps exact long qualitative saved requirements visible and all generated check text behind closed process guidance", () => {
    const ws = workspace();
    const exact =
      "Entregar declaração do fabricante para o sistema completo, com rastreabilidade do modelo. " +
      "Preservar todas as opções e ressalvas do projeto; não substituir por um limite genérico. ".repeat(
        5
      );
    ws.cells["test-led:test-source"] = {
      ...emptyMatrixCell(),
      requirement: exact,
    };
    mocks.workspace = ws;
    show();
    choose("test-led");
    expect(
      sheet().querySelector(
        '[data-requirement-kind="recorded"] .nov8-element-preserve'
      )?.textContent
    ).toBe(exact);
    expect(sheet().textContent).not.toContain("Usar potência total do driver");
    expect(sheet().textContent).not.toContain("Verificar potência do sistema");
    expect(sheet().textContent).toContain(
      "Texto registado · não validado aqui"
    );
    expect(
      within(selected()).getByText("Sem limite numérico final confirmado")
    ).toBeTruthy();
    const process = within(selected()).getByTestId("process-guidance");
    expect(process.hasAttribute("open")).toBe(false);
    fireEvent.click(
      within(process).getByText("Orientações/documentação de processo")
    );
    expect(process.hasAttribute("open")).toBe(true);
    fireEvent.click(within(process).getByText("Verificar potência do sistema"));
    expect(
      within(process).getByText(
        "Usar potência total do driver e luminária; preservar esta ressalva."
      )
    ).toBeTruthy();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("does not promote a saved generated checklist to a qualitative final requirement", () => {
    const ws = workspace();
    const compiled = compileMatrixRowNeeds({
      row: ws.config.rows[0],
      columns: ws.config.columns,
      cells: {},
      projectCode: "SIN02",
      leed: null,
      language: "pt",
      referenceDefinitions: ws.config.referenceDefinitions,
    });
    ws.cells["test-led:test-source"] = {
      ...emptyMatrixCell(),
      ...matrixGuidanceDraft(compiled.references[0].guidance),
    };
    mocks.workspace = ws;
    show();
    choose("test-led");
    expect(
      sheet().querySelector('[data-requirement-kind="recorded"]')
    ).toBeNull();
    expect(sheet().textContent).toContain("Limite por definir");
    expect(
      within(sheet()).getByRole("button", {
        name: /Verificar potência do sistema/,
      })
    ).toBeTruthy();
    expect(sheet().textContent).toContain(
      "Orientação de preparação — confirmar aplicação ao projeto"
    );
    expect(
      within(selected()).getByTestId("process-guidance").hasAttribute("open")
    ).toBe(false);
    expect(mocks.docs).not.toHaveBeenCalled();
  });
  it("identifies ISO as closed process guidance without inventing a product threshold and identifies customer text separately", () => {
    const ws = workspace();
    ws.config.rows[0].templateId = "interior-lighting";
    ws.config.columns.push(
      {
        id: "iso-50001",
        kind: "iso",
        label: "ISO 50001",
        standardId: "iso-50001",
      },
      { id: "nscale", kind: "client", label: "NSCALE" }
    );
    ws.cells["test-led:nscale"] = {
      ...emptyMatrixCell(),
      requirement:
        "Identificar o modelo entregue e anexar a aprovação do cliente.",
    };
    mocks.workspace = ws;
    show();
    choose("test-led");
    expect(
      sheet().querySelectorAll('[data-requirement-kind="numeric"]')
    ).toHaveLength(1);
    expect(sheet().textContent).toContain("Cliente · especificação do projeto");
    expect(sheet().textContent).not.toContain("ISO 50001");
    const process = within(selected()).getByTestId("process-guidance");
    expect(process.hasAttribute("open")).toBe(false);
    fireEvent.click(
      within(process).getByText("Orientações/documentação de processo")
    );
    expect(process.textContent).toContain("ISO · processo / sistema de gestão");
    expect(process.textContent).toContain("não um limiar universal");
    const checks = within(process).getAllByText("ISO 50001", { exact: false });
    expect(checks.length).toBeGreaterThan(0);
    expect(sheet().querySelector(".psm-final-number")?.textContent).toBe(
      "Mínimo 100 lm/W"
    );
  });
  it("does not consolidate another customer or an archived LEED system into the selected material", () => {
    const ws = workspace();
    ws.config.includeLeed = true;
    ws.config.columns.push(
      { id: "orange", kind: "client", label: "Orange" },
      { id: "nscale", kind: "client", label: "NSCALE" }
    );
    ws.leed = {
      id: 17,
      name: "Certificação ativa",
      leedSystem: "LEED BD+C v4.1",
      status: "in_progress",
    };
    ws.cells["test-led:orange"] = {
      ...emptyMatrixCell(),
      numericRequirements: [limit(900)],
    };
    ws.cells[`test-led:${matrixLeedColumnKey(17, "LEED BD+C v4.1")}`] = {
      ...emptyMatrixCell(),
      numericRequirements: [limit(120)],
    };
    ws.cells[`test-led:${matrixLeedColumnKey(99, "LEED BD+C v4")}`] = {
      ...emptyMatrixCell(),
      numericRequirements: [limit(999)],
    };
    mocks.workspace = ws;
    const view = show();
    choose("test-led");
    expect(sheet().querySelector(".psm-final-number")?.textContent).toBe(
      "Mínimo 120 lm/W"
    );
    expect(sheet().textContent).toContain("LEED · certificação do projeto");
    expect(sheet().textContent).not.toContain("Orange");
    expect(sheet().textContent).not.toContain("999");
    view.unmount();
    ws.leed = { ...ws.leed, leedSystem: "LEED BD+C v5" };
    mocks.workspace = ws;
    show();
    choose("test-led");
    expect(sheet().querySelector(".psm-final-number")?.textContent).toBe(
      "Mínimo 100 lm/W"
    );
    expect(sheet().textContent).not.toContain("120");
    expect(sheet().textContent).toContain("Limite por definir");
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("preserves separate measurement scopes and blocking conflicts rather than announcing a final pass", () => {
    const ws = workspace();
    ws.cells["test-led:test-source"].numericRequirements = [
      limit(100),
      limit(80, { id: "max-80", operator: "max" }),
      limit(70, { id: "different-scope", scope: "Módulo LED sem driver" }),
    ];
    mocks.workspace = ws;
    show();
    choose("test-led");
    const panel = sheet();
    expect(
      panel.querySelectorAll('[data-requirement-kind="numeric"]')
    ).toHaveLength(2);
    expect(panel.querySelectorAll(".psm-final-number")).toHaveLength(1);
    expect(panel.querySelector(".psm-final-number")?.textContent).toBe(
      "Mínimo 70 lm/W"
    );
    expect(panel.textContent).toContain("Conflito");
    expect(panel.textContent).toContain("Âmbitos / bases distintos");
    expect(panel.textContent).not.toMatch(/Conforme|Aprovado|Passed/);
    const summary = compileMatrixRowNeeds({
      row: ws.config.rows[0],
      columns: ws.config.columns,
      cells: ws.cells,
      projectCode: "SIN02",
      leed: null,
      language: "pt",
    });
    const compiledRows = elementRequirementSheet(summary);
    expect(
      compiledRows
        .filter(row => row.kind === "numeric")
        .map(row => row.requirement)
    ).toEqual(summary.numericConstraints.requirements);
  });
});
