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
import {
  consolidateNumericRequirements,
  type MatrixNumericRequirement,
} from "../shared/project-standards-constraints";
import {
  emptyMatrixCell,
  type MatrixWorkspace,
} from "../shared/project-standards-matrix";
import type {
  MatrixRowSummary,
  SummaryReference,
} from "../shared/project-standards-summary";

const mocks = vi.hoisted(() => ({
  workspace: null as unknown,
  save: vi.fn(),
  configure: vi.fn(),
  refetch: vi.fn(),
  language: "pt",
  busy: false,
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
        useMutation: () => ({ mutateAsync: mocks.save, isPending: mocks.busy }),
      },
      configure: {
        useMutation: () => ({ mutateAsync: mocks.configure, isPending: false }),
      },
    },
  },
}));
vi.mock("../client/src/components/standards/MatrixRequirementDetail", () => ({
  default: (props: { focusCheckId?: string }) =>
    createElement(
      "div",
      { "data-testid": "requirement-detail" },
      props.focusCheckId || "detail"
    ),
}));

import MatrixNeedsSummary from "../client/src/components/standards/MatrixNeedsSummary";
import MatrixRequirementLinks from "../client/src/components/standards/MatrixRequirementLinks";
import MatrixNumericRequirements, {
  MatrixNumericFinal,
} from "../client/src/components/standards/MatrixNumericRequirements";
import ProjectStandardsMatrix, {
  cloneMatrixCellDraft,
} from "../client/src/components/standards/ProjectStandardsMatrix";

const numeric = (
  value: number,
  overrides: Partial<MatrixNumericRequirement> = {}
): MatrixNumericRequirement => ({
  id: `fixture-${value}`,
  metric: "fixture-efficiency",
  label: "Indicador de ensaio",
  operator: "min",
  value,
  unit: "%",
  scope: "Apenas equipamento de ensaio",
  basis: "Base de ensaio documentada",
  reference: `FIXTURE-${value}`,
  sourceUrl: `https://example.com/test-source-${value}`,
  confirmed: true,
  ...overrides,
});
const entry = (
  value: number,
  column: string,
  overrides: Partial<MatrixNumericRequirement> = {}
) => ({ ...numeric(value, overrides), column });
const reference = (): SummaryReference => ({
  column: {
    id: "test-standard",
    label: "Referencial de ensaio",
    kind: "standard",
  },
  cell: emptyMatrixCell(),
  generatedRequirement: "",
  unresolved: false,
  guidance: {
    scope: "Orientação de preparação",
    reference: "Original",
    suggested: true,
    sources: [{ title: "Fonte de ensaio", url: "https://example.com/source" }],
    documents: ["Documento de ensaio", "Documento de ensaio"],
    checks: [
      {
        id: "unique-first",
        title: "Verificar desempenho",
        detail: "Objetivo integral com ressalvas específicas A.",
        reference: "REF-A",
        documents: ["Documento A"],
      },
      {
        id: "unique-second",
        title: "Verificar desempenho",
        detail: "Objetivo integral com ressalvas específicas B.",
        reference: "REF-B",
        documents: ["Documento B"],
      },
    ],
  },
});
const summary = (
  overrides: Partial<MatrixRowSummary> = {}
): MatrixRowSummary => ({
  goals: [
    {
      text: "Verificar desempenho\nObjetivo integral com ressalvas específicas A.",
      columns: ["Referencial de ensaio"],
    },
  ],
  documents: [
    { text: "Documento de ensaio", columns: ["Referencial de ensaio"] },
  ],
  gaps: [],
  evidence: [],
  references: [reference()],
  excluded: [],
  unresolved: [],
  reviewPending: 1,
  humanReviewed: 0,
  checkCount: 2,
  numericConstraints: { requirements: [], pending: [] },
  ...overrides,
});
const workspace = (): MatrixWorkspace => ({
  config: {
    rows: [{ id: "fixture-row", label: "Elemento de ensaio", area: "agua" }],
    columns: [
      {
        id: "fixture-column",
        label: "Referencial de ensaio",
        kind: "standard",
      },
    ],
    includeLeed: false,
  },
  cells: {
    "fixture-row:fixture-column": {
      ...emptyMatrixCell(),
      status: "in_progress",
      requirement: "Requisito registado",
      reference: "REV-A",
      sourceUrl: "https://example.com/specification",
      humanReviewed: true,
      numericRequirements: [numeric(30)],
    },
  },
  revision: 8,
  canWrite: true,
  canConfigure: true,
  leed: null,
  isoOptions: [],
  updatedAt: null,
});

beforeEach(() => {
  mocks.workspace = workspace();
  mocks.language = "pt";
  mocks.busy = false;
  mocks.save.mockResolvedValue({ success: true });
  mocks.configure.mockResolvedValue({ success: true });
  mocks.refetch.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("project standards final visual UI", () => {
  it("shows only the shared engine's minimum 30 in the final card and retains 20/30 provenance inside details", () => {
    const result = consolidateNumericRequirements([
      entry(20, "Fonte A"),
      entry(30, "Fonte B"),
    ]);
    const { container } = render(
      createElement(MatrixNumericFinal, { result, language: "pt" })
    );
    const main = container.querySelector(".psm-final-limit")!;
    expect(main.textContent).toContain("Mínimo 30 %");
    expect(main.textContent).not.toContain("20");
    expect(main.querySelector("a")).toBeNull();
    const trace = container.querySelector(
      ".psm-numeric-trace"
    ) as HTMLDetailsElement;
    expect(trace.open).toBe(false);
    fireEvent.click(within(trace).getByText("Fontes e limites originais"));
    expect(trace.textContent).toContain("FIXTURE-20");
    expect(trace.textContent).toContain("FIXTURE-30");
    expect(trace.querySelectorAll("a").length).toBe(2);
  });
  it("keeps unconfirmed sources pending and never treats confirmation as approval", () => {
    const result = consolidateNumericRequirements([
      entry(20, "Fonte A"),
      entry(30, "Fonte B", { confirmed: false }),
    ]);
    const { container } = render(
      createElement(MatrixNumericFinal, { result, language: "pt" })
    );
    expect(container.querySelector(".psm-final-limit")?.textContent).toContain(
      "Mínimo 20 %"
    );
    expect(screen.getByText(/Limites por confirmar · 1/)).toBeTruthy();
    expect(
      container.querySelector(".psm-final-limit")?.textContent
    ).not.toContain("30");
  });
  it("labels contradictory bounds as a conflict without a false final value", () => {
    const result = consolidateNumericRequirements([
      entry(30, "Fonte A"),
      entry(20, "Fonte B", { operator: "max" }),
    ]);
    const { container } = render(
      createElement(MatrixNumericFinal, { result, language: "pt" })
    );
    const main = container.querySelector(".psm-final-limit")!;
    expect(main.textContent).toContain("Conflito: revisão necessária");
    expect(main.textContent).not.toContain("Mínimo 30");
    expect(main.textContent).not.toContain("Máximo 20");
    expect(main.querySelector(".psm-final-number")).toBeNull();
  });
  it("preserves incompatible groups and does not claim a stricter rule", () => {
    const result = consolidateNumericRequirements([
      entry(20, "Fonte A"),
      entry(30, "Fonte B", { scope: "Outro equipamento" }),
    ]);
    const { container } = render(
      createElement(MatrixNumericFinal, { result, language: "en" })
    );
    expect(container.querySelectorAll(".psm-final-limit").length).toBe(2);
    expect(
      screen.getAllByText(/Separate groups: confirm compatibility/).length
    ).toBe(2);
    expect(container.textContent).not.toMatch(
      /more demanding|stricter|mais exigente/i
    );
  });
  it("renders short exact deduplicated checklist titles, with full objectives and specific IDs only in details", () => {
    const onOpen = vi.fn();
    const { container } = render(
      createElement(MatrixNeedsSummary, {
        summary: summary(),
        rowLabel: "Elemento",
        language: "pt",
        onOpen,
      })
    );
    const main = container.querySelector(".psm-final-checklist")!;
    expect(main.querySelectorAll("li").length).toBe(0);
    expect(main.textContent).toContain("1 requisitos");
    expect(main.textContent).not.toContain("ressalvas");
    expect(main.textContent).not.toContain("REF-A");
    const details = container.querySelector(
      ".psm-needs-details"
    ) as HTMLDetailsElement;
    expect(details.open).toBe(false);
    fireEvent.click(within(details).getByText("Ver compilado completo"));
    expect(details.open).toBe(true);
    expect(details.querySelector("ul")?.textContent).toContain(
      "Verificar desempenho"
    );
    const original = container.querySelector(
      ".psm-original-goals"
    ) as HTMLDetailsElement;
    expect(original.open).toBe(false);
    fireEvent.click(within(original).getByText("O que cumprir / demonstrar"));
    expect(original.textContent).toContain(
      "Objetivo integral com ressalvas específicas A."
    );
    const refs = container.querySelector(".psm-needs-references details")!;
    fireEvent.click(
      within(refs).getByText(/Referencial de ensaio · Por definir/)
    );
    fireEvent.click(
      within(refs).getByRole("button", { name: /Verificar desempenho.*REF-B/ })
    );
    expect(onOpen).toHaveBeenCalledWith(reference().column, "unique-second");
  });
  it("shows a compact central X and real check count, expands documents and preserves onOpen(checkId)", () => {
    const ref = reference();
    const onOpen = vi.fn();
    const { container } = render(
      createElement(MatrixRequirementLinks, {
        rowId: "fixture-row",
        rowLabel: "Elemento",
        column: ref.column,
        cell: ref.cell,
        reference: ref,
        language: "pt",
        onOpen,
      })
    );
    const details = container.querySelector("details") as HTMLDetailsElement;
    const trigger = container.querySelector(".psm-cross-summary")!;
    expect(trigger.textContent).toContain("×");
    expect(trigger.textContent).toContain("2");
    expect(trigger.textContent).toContain("Por definir");
    expect(trigger.textContent).not.toContain("Verificar desempenho");
    expect(trigger.textContent).not.toContain("REF-A");
    expect(details.open).toBe(false);
    fireEvent.click(trigger);
    expect(details.open).toBe(true);
    expect(within(details).getAllByText("Documento de ensaio").length).toBe(1);
    fireEvent.click(within(details).getByRole("button", { name: /REF-B/ }));
    expect(onOpen).toHaveBeenCalledWith("unique-second");
  });
  it("clones legacy arrays explicitly, preserving all numeric provenance without sharing mutable objects", () => {
    expect(cloneMatrixCellDraft(emptyMatrixCell()).numericRequirements).toEqual(
      []
    );
    const saved = { ...emptyMatrixCell(), numericRequirements: [numeric(30)] };
    const draft = cloneMatrixCellDraft(saved);
    expect(draft.numericRequirements).toEqual(saved.numericRequirements);
    expect(draft.numericRequirements).not.toBe(saved.numericRequirements);
    expect(draft.numericRequirements?.[0]).not.toBe(
      saved.numericRequirements[0]
    );
    draft.numericRequirements![0].reference = "Changed draft";
    expect(saved.numericRequirements[0].reference).toBe("FIXTURE-30");
  });
  it("edits numeric arrays in a cell draft without autosave, invalidates review and retains cancel protection", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      createElement(ProjectStandardsMatrix, {
        projectId: 10,
        projectCode: "SIN02",
        context: "Projeto de ensaio",
      })
    );
    const rowToggle = screen.getByRole("button", {
      name: /Expandir elemento · Elemento de ensaio/,
    });
    fireEvent.click(rowToggle);
    expect(rowToggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(
      screen.getByRole("button", { name: /Requisito guardado neste projeto/ })
    );
    const dialog = screen.getByRole("dialog");
    const editor = dialog.querySelector(
      ".psm-numeric-editor"
    ) as HTMLDetailsElement;
    expect(editor.open).toBe(false);
    fireEvent.click(within(editor).getByText("Limites comparáveis"));
    expect(within(editor).getByLabelText("Valor").getAttribute("value")).toBe(
      "30"
    );
    fireEvent.change(within(editor).getByLabelText("Valor"), {
      target: { value: "31" },
    });
    expect(
      (
        within(editor).getByLabelText(
          "Fonte e aplicabilidade confirmadas"
        ) as HTMLInputElement
      ).checked
    ).toBe(false);
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog")).toBeTruthy();
    confirm.mockReturnValue(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(
      (mocks.workspace as MatrixWorkspace).cells["fixture-row:fixture-column"]
        .numericRequirements?.[0].value
    ).toBe(30);
  });
  it("saves the edited array only on Save and clears the cell's humanReviewed flag", async () => {
    render(
      createElement(ProjectStandardsMatrix, {
        projectId: 10,
        projectCode: "SIN02",
        context: "Projeto de ensaio",
      })
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: /Expandir elemento · Elemento de ensaio/,
      })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Requisito guardado neste projeto/ })
    );
    const dialog = screen.getByRole("dialog");
    const editor = dialog.querySelector(".psm-numeric-editor")!;
    fireEvent.click(within(editor).getByText("Limites comparáveis"));
    fireEvent.change(within(editor).getByLabelText("Valor"), {
      target: { value: "31" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      projectId: 10,
      expectedRevision: 8,
      cell: {
        humanReviewed: false,
        numericRequirements: [
          { value: 31, reference: "FIXTURE-30", confirmed: false },
        ],
      },
    });
  });
  it("does not permit numeric writes or approval in read-only mode", () => {
    const onChange = vi.fn();
    const { container } = render(
      createElement(MatrixNumericRequirements, {
        requirements: [numeric(30)],
        language: "en",
        canWrite: false,
        onChange,
      })
    );
    fireEvent.click(screen.getByText("Comparable limits"));
    expect(container.querySelector("fieldset")?.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Add limit" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove limit/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("Value"), {
      target: { value: "31" },
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/it does not approve the material/)).toBeTruthy();
  });
  it("rejects confirmation for incomplete or non-HTTPS sources and prevents writes while busy", () => {
    const onChange = vi.fn();
    const { container } = render(
      createElement(MatrixNumericRequirements, {
        requirements: [
          numeric(30, {
            sourceUrl: "http://example.com/source",
            confirmed: false,
          }),
        ],
        language: "pt",
        canWrite: true,
        busy: true,
        onChange,
      })
    );
    fireEvent.click(screen.getByText("Limites comparáveis"));
    expect(container.querySelector("fieldset")?.disabled).toBe(true);
    expect(
      (
        screen.getByLabelText(
          "Fonte e aplicabilidade confirmadas"
        ) as HTMLInputElement
      ).disabled
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("Valor"), {
      target: { value: "31" },
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/Preencha métrica/)).toBeTruthy();
  });
  it("requires the unchanged verified fields even when numeric applicability is confirmed", () => {
    const ws = workspace();
    ws.cells["fixture-row:fixture-column"] = {
      ...ws.cells["fixture-row:fixture-column"],
      status: "verified",
      evidence: "",
      humanReviewed: true,
    };
    mocks.workspace = ws;
    render(
      createElement(ProjectStandardsMatrix, {
        projectId: 10,
        projectCode: "SIN02",
        context: "Projeto de ensaio",
      })
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: /Expandir elemento · Elemento de ensaio/,
      })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Requisito guardado neste projeto/ })
    );
    const dialog = screen.getByRole("dialog");
    const editor = dialog.querySelector(".psm-numeric-editor")!;
    fireEvent.click(within(editor).getByText("Limites comparáveis"));
    fireEvent.change(within(editor).getByLabelText("Valor"), {
      target: { value: "31" },
    });
    fireEvent.click(
      within(editor).getByLabelText("Fonte e aplicabilidade confirmadas")
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(mocks.save).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("alert").textContent).toContain(
      "complete requisito, referência, fonte HTTPS e evidência"
    );
  });
  it("leaves the full matrix read-only with no Save action while retaining source access", () => {
    mocks.workspace = { ...workspace(), canWrite: false, canConfigure: false };
    render(
      createElement(ProjectStandardsMatrix, {
        projectId: 10,
        projectCode: "SIN02",
        context: "Projeto de ensaio",
      })
    );
    expect(
      screen.queryByRole("button", { name: "Escolher colunas e áreas" })
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: /Expandir elemento · Elemento de ensaio/,
      })
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Requisito guardado neste projeto/ })
    );
    const dialog = screen.getByRole("dialog");
    const editor = dialog.querySelector(".psm-numeric-editor")!;
    fireEvent.click(within(editor).getByText("Limites comparáveis"));
    expect(editor.querySelector("fieldset")?.disabled).toBe(true);
    expect(
      within(editor)
        .getByRole("link", { name: "Abrir documento / fonte" })
        .getAttribute("href")
    ).toBe("https://example.com/test-source-30");
    expect(
      within(dialog).queryByRole("button", { name: "Guardar" })
    ).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("adds an empty limit without inventing a numerical default and retains every existing source", () => {
    const onChange = vi.fn();
    render(
      createElement(MatrixNumericRequirements, {
        requirements: [numeric(30)],
        language: "pt",
        canWrite: true,
        onChange,
      })
    );
    fireEvent.click(screen.getByText("Limites comparáveis"));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar limite" }));
    expect(onChange).toHaveBeenCalledOnce();
    const next = onChange.mock.calls[0][0] as MatrixNumericRequirement[];
    expect(next[0]).toEqual(numeric(30));
    expect(next[1]).toMatchObject({
      metric: "",
      label: "",
      sourceUrl: "",
      confirmed: false,
    });
    expect(Number.isNaN(next[1].value)).toBe(true);
  });
});
