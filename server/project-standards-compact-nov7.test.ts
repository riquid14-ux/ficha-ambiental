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
import { readFileSync } from "node:fs";
import {
  consolidateNumericRequirements,
  type MatrixNumericRequirementEntry,
} from "../shared/project-standards-constraints";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  matrixLeedColumnKey,
  scopeMatrixClientConfig,
  type MatrixWorkspace,
} from "../shared/project-standards-matrix";
import {
  compileMatrixRowNeeds,
  type MatrixRowSummary,
} from "../shared/project-standards-summary";
import { compactMatrixGoal } from "../client/src/components/standards/compact-matrix-goal";

const mocks = vi.hoisted(() => ({
  workspace: null as unknown,
  language: "pt",
  refetch: vi.fn(),
  save: vi.fn(),
  configure: vi.fn(),
  docs: vi.fn(),
  saveReference: vi.fn(),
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
      configure: {
        useMutation: () => ({ mutateAsync: mocks.configure, isPending: false }),
      },
      saveCell: {
        useMutation: () => ({ mutateAsync: mocks.save, isPending: false }),
      },
      saveReference: {
        useMutation: () => ({
          mutateAsync: mocks.saveReference,
          isPending: false,
        }),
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
                { id: 1, elementName: "Fixture LED", recordStatus: "proposed" },
              ],
              documents: [
                {
                  id: 1,
                  materialId: 1,
                  filename: "fixture.pdf",
                  url: "/api/storage/object/leed/fixture.pdf",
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
import MatrixRequirementLinks from "../client/src/components/standards/MatrixRequirementLinks";

const numeric = (
  value: number,
  overrides: Partial<MatrixNumericRequirementEntry> = {}
): MatrixNumericRequirementEntry => ({
  id: `fixture-${value}`,
  metric: "fixture-efficacy",
  label: "Indicador de ensaio",
  operator: "min",
  value,
  unit: "lm/W",
  scope: "Equipamento de ensaio",
  basis: "Método documentado",
  reference: `Fixture revision ${value}`,
  sourceUrl: "https://example.org/fixture",
  confirmed: true,
  column: "Fixture source",
  ...overrides,
});
const goalSummary = (
  entries: MatrixNumericRequirementEntry[]
): MatrixRowSummary => ({
  goals: [],
  documents: [],
  gaps: [],
  evidence: [],
  references: [],
  excluded: [],
  unresolved: [],
  reviewPending: 0,
  humanReviewed: 0,
  checkCount: 0,
  numericConstraints: consolidateNumericRequirements(entries),
});
const workspace = (): MatrixWorkspace => ({
  config: {
    rows: [
      { id: "fixture-led", label: "LED", area: "eletrico" },
      { id: "fixture-concrete", label: "Betão", area: "estrutura" },
    ],
    columns: [
      { id: "fixture-source", kind: "standard", label: "Caderno de ensaio R2" },
    ],
    includeLeed: false,
    referenceDefinitions: {
      "fixture-led:fixture-source": {
        pt: {
          scope: "Âmbito de ensaio",
          reference: "Projeto R2",
          checks: [
            {
              id: "fixture-check",
              title: "Potência de ensaio",
              detail: "Requisito concreto integral com ressalvas de ensaio.",
              reference: "Fixture R2 §7",
              documents: ["Relatório de ensaio"],
            },
          ],
          documents: ["Ficha técnica de ensaio"],
          sources: [
            {
              title: "Fonte de ensaio R2",
              url: "https://example.org/fixture-r2",
            },
          ],
        },
      },
    },
  },
  cells: {
    "fixture-led:fixture-source": {
      ...emptyMatrixCell(),
      numericRequirements: [numeric(90), numeric(100)],
    },
  },
  revision: 5,
  canConfigure: true,
  canWrite: true,
  leed: null,
  isoOptions: [],
  updatedAt: null,
});
beforeEach(() => {
  mocks.workspace = workspace();
  mocks.language = "pt";
  mocks.refetch.mockResolvedValue({ data: mocks.workspace });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const show = () =>
  render(
    React.createElement(ProjectStandardsMatrix, {
      projectId: 31,
      projectCode: "SIN02",
      context: "Projeto de ensaio",
    })
  );

describe("November 7 compact standards matrix", () => {
  it("has one compact row per element and an Admin gear alongside the title, with no cell details mounted", () => {
    const { container } = show();
    const settings = screen.getByRole("button", {
      name: "Definições da matriz",
    });
    expect(
      settings.closest(".psm-title-row")?.querySelector("h1")?.textContent
    ).toContain("Matriz");
    expect(settings.querySelector("svg")).toBeTruthy();
    const table = container.querySelector(".psm-table")!;
    expect(table.querySelectorAll("tbody tr:not(.psm-group)")).toHaveLength(2);
    expect(table.querySelectorAll("details")).toHaveLength(0);
    expect(table.textContent).not.toContain("Potência de ensaio");
    expect(table.textContent).not.toContain("Fonte de ensaio R2");
    expect(table.textContent).toContain("≥ 100 lm/W");
    expect(table.textContent).not.toContain("90 lm/W");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.docs).not.toHaveBeenCalled();
    expect(screen.getByRole("table")).toBe(table);
    expect(
      screen
        .getByRole("button", { name: "Matriz", exact: true })
        .getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.queryByTestId("element-workspace")).toBeNull();
    expect(
      container.querySelector(".workshop-root, .workshop-switch")
    ).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.configure).not.toHaveBeenCalled();
  });
  it.each([
    ["SIN02", "NSCALE", "Orange"],
    ["SIN04", "Orange", "NSCALE"],
  ])(
    "renders selected ISO, active LEED and only the %s client with consolidated needs last",
    (projectCode, clientName, otherClient) => {
      const ws = workspace();
      const client = scopeMatrixClientConfig(
        defaultMatrixConfig(),
        projectCode
      ).columns.find(column => column.label === clientName)!;
      ws.config.columns = [
        {
          id: "iso-50001",
          standardId: "iso-50001",
          kind: "iso",
          label: "ISO 50001",
        },
        ...ws.config.columns,
        { id: "directives", kind: "directive", label: "Diretivas" },
      client,
    ];
    ws.isoOptions = [
      { id: "iso-50001", code: "ISO 50001", edition: "2018" },
      { id: "iso-14001", code: "ISO 14001", edition: "2015" },
    ];
    ws.config.includeLeed = true;
    ws.leed = {
        id: 17,
        leedSystem: "LEED BD+C v4.1",
        name: "Ativa",
        status: "in_progress",
      };
      ws.cells[`fixture-led:${matrixLeedColumnKey(17, "LEED BD+C v4.1")}`] = {
        ...emptyMatrixCell(),
        numericRequirements: [numeric(120)],
      };
      ws.cells[`fixture-led:${matrixLeedColumnKey(99, "LEED BD+C v4")}`] = {
        ...emptyMatrixCell(),
        numericRequirements: [numeric(999)],
      };
      ws.cells[`fixture-led:${otherClient.toLowerCase()}`] = {
        ...emptyMatrixCell(),
        numericRequirements: [numeric(900)],
      };
      mocks.workspace = ws;
      const { container } = render(
        React.createElement(ProjectStandardsMatrix, {
          projectId: 31,
          projectCode,
          context: projectCode,
        })
      );
      const table = screen.getByRole("table");
      const headers = Array.from(table.querySelectorAll("thead th"));
      expect(
        headers.map(
          header =>
            header.querySelector("strong")?.textContent || header.textContent
        )
      ).toEqual([
        "Área / elemento",
        "ISO 50001",
        "LEED BD+C v4.1",
        "Caderno de ensaio R2",
        "Diretivas",
        clientName,
        "Objetivo final",
      ]);
      expect(table.textContent).not.toContain("ISO 14001");
      expect(table.textContent).not.toContain(otherClient);
      expect(table.querySelector(".psm-goal-preview")?.textContent).toContain(
        "≥ 120 lm/W"
      );
      expect(table.textContent).not.toContain("999");
      expect(table.textContent).not.toContain("900");
      expect(
        container.querySelectorAll(".psm-table tbody tr:not(.psm-group)")
      ).toHaveLength(2);
      expect(mocks.docs).not.toHaveBeenCalled();
      expect(mocks.save).not.toHaveBeenCalled();
    }
  );
  it("opens settings for rows, columns and sources directly, without any write until Save", () => {
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Definições da matriz" })
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Elementos por área")).toBeTruthy();
    expect(
      within(dialog).getByText("Standards, diretivas e clientes")
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("button", {
        name: "Editar informação de referência",
      })
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Editar informação de referência",
      })
    );
    const dialogs = screen.getAllByRole("dialog");
    const editor = dialogs[dialogs.length - 1];
    expect(
      within(editor)
        .getByLabelText("Informação / requisito integral")
        .getAttribute("maxlength")
    ).toBe("5000");
    expect(within(editor).getByDisplayValue("Fonte de ensaio R2")).toBeTruthy();
    expect(mocks.configure).not.toHaveBeenCalled();
    expect(mocks.saveReference).not.toHaveBeenCalled();
  });
  it("opens a single cell's active requirements, source revision and private documents with all disclosures closed", () => {
    show();
    fireEvent.click(
      screen.getByRole("button", {
        name: /LED · Caderno de ensaio R2 · Ver requisitos e documentos/,
      })
    );
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", {
        name: "LED · Caderno de ensaio R2",
      })
    ).toBeTruthy();
    expect(within(dialog).getByText("Projeto R2")).toBeTruthy();
    expect(within(dialog).getByText("Potência de ensaio")).toBeTruthy();
    expect(within(dialog).queryByText(/8\.2/)).toBeNull();
    expect(dialog.querySelectorAll("details[open]")).toHaveLength(0);
    expect(mocks.docs).toHaveBeenCalledWith({
      projectId: 31,
      rowId: "fixture-led",
    });
    expect(
      within(dialog)
        .getByRole("link", { name: /fixture.pdf/ })
        .getAttribute("href")
    ).toBe("/api/storage/object/leed/fixture.pdf");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: /Betão · Caderno de ensaio R2 · Ver requisitos e documentos/,
      })
    );
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByText("Potência de ensaio")).toBeNull();
    expect(mocks.docs).toHaveBeenLastCalledWith({
      projectId: 31,
      rowId: "fixture-concrete",
    });
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("moves end-goal provenance into the element dialog and replaces it with the clicked exact requirement selection", () => {
    const { container } = show();
    fireEvent.click(container.querySelector(".psm-goal-preview")!);
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "LED · Objetivo final" })
    ).toBeTruthy();
    expect(dialog.querySelectorAll("details[open]")).toHaveLength(0);
    expect(dialog.querySelector(".psm-numeric-trace")?.textContent).toContain(
      "Fixture revision 90"
    );
    expect(dialog.querySelector(".psm-numeric-trace")?.textContent).toContain(
      "Fixture revision 100"
    );
    fireEvent.click(
      within(dialog).getByText("Caderno de ensaio R2 · Por definir")
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: /Potência de ensaio.*Fixture R2 §7/,
      })
    );
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(
      screen.getByRole("heading", { name: "LED · Caderno de ensaio R2" })
    ).toBeTruthy();
  });
  it("preserves English settings and never reveals Admin controls in read-only workspaces", () => {
    mocks.language = "en";
    const view = show();
    expect(
      screen.getByRole("button", { name: "Matrix settings" })
    ).toBeTruthy();
    expect(screen.getByText("End goal")).toBeTruthy();
    view.unmount();
    mocks.workspace = { ...workspace(), canConfigure: false, canWrite: false };
    show();
    expect(
      screen.queryByRole("button", { name: "Matrix settings" })
    ).toBeNull();
  });
  it("picks only the engine's stricter comparable bound, not the original weaker values", () => {
    expect(
      compactMatrixGoal(goalSummary([numeric(80), numeric(100)]), "pt")
    ).toBe("Indicador de ensaio: ≥ 100 lm/W");
    expect(
      compactMatrixGoal(
        goalSummary([
          numeric(200, { operator: "max" }),
          numeric(150, { operator: "max" }),
        ]),
        "en"
      )
    ).toContain("≤ 150 lm/W");
    expect(
      compactMatrixGoal(
        goalSummary([
          numeric(20, { unit: "kW", operator: "max" }),
          numeric(18000, { unit: "W", operator: "max" }),
        ]),
        "en"
      )
    ).toContain("≤ 18,000 W");
  });
  it.each([
    { unit: "W/m²" },
    { scope: "Outro equipamento" },
    { basis: "Outro método" },
    { unit: "%" },
  ])(
    "does not rank incomparable limits %j as an end-goal threshold",
    overrides => {
      const goal = compactMatrixGoal(
        goalSummary([numeric(80), numeric(100, overrides)]),
        "pt"
      );
      expect(goal).toContain("Sem limiar comparável");
      expect(goal).toContain("não comparáveis");
      expect(goal).not.toContain("≥");
    }
  );
  it("retains conflict, pending and absent values honestly without deriving a value from saved prose", () => {
    expect(compactMatrixGoal(goalSummary([]), "en")).toBe(
      "No comparable limit"
    );
    const conflict = compactMatrixGoal(
      goalSummary([numeric(100), numeric(80, { operator: "max" })]),
      "pt"
    );
    expect(conflict).toContain("Conflito");
    expect(conflict).not.toContain("100");
    const pending = compactMatrixGoal(
      goalSummary([numeric(100, { confirmed: false })]),
      "en"
    );
    expect(pending).toContain("Source / scope unconfirmed");
    expect(pending).not.toContain("100");
  });
  it("preserves SIN02 NSCALE and SIN04 Orange scoping with an excluded rather than applicable legacy mark", () => {
    const nscale = scopeMatrixClientConfig(defaultMatrixConfig(), "SIN02");
    const orange = scopeMatrixClientConfig(defaultMatrixConfig(), "SIN04");
    expect(nscale.columns.some(column => column.label === "NSCALE")).toBe(true);
    expect(nscale.columns.some(column => column.label === "Orange")).toBe(
      false
    );
    expect(orange.columns.some(column => column.label === "Orange")).toBe(true);
    const row = nscale.rows.find(row => row.id === "concrete")!;
    const column = orange.columns.find(column => column.label === "Orange")!;
    const summary = compileMatrixRowNeeds({
      row,
      columns: [column],
      cells: {},
      projectCode: "SIN02",
      leed: null,
      language: "pt",
    });
    const { container } = render(
      React.createElement(MatrixRequirementLinks, {
        rowId: row.id,
        rowLabel: "Betão",
        column,
        cell: emptyMatrixCell(),
        reference: summary.references[0],
        excludedReason: summary.excluded[0]?.reason,
        language: "pt",
        onOpen: vi.fn(),
      })
    );
    expect(container.textContent).toContain("N/A");
    expect(container.textContent).not.toContain("×");
  });
  it("uses semantic light/dark tokens and mobile compact widths with keyboard and 44px touch targets", () => {
    const css = readFileSync(
      "client/src/components/standards/project-standards-matrix.css",
      "utf8"
    );
    expect(css).toContain(".dark .psm-dialog");
    expect(css).toContain(".psm-settings-trigger");
    expect(css).toContain("min-height: 44px");
    expect(css).toContain("min-width: 120px");
    expect(css).toContain("var(--card)");
    expect(css).toContain("focus-visible");
    expect(css).toContain(".psm-root > .psm-header");
    expect(css).toContain("position: sticky");
  });
});
