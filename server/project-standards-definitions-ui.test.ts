// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { MatrixWorkspace } from "../shared/project-standards-matrix";
import { compileMatrixRowNeeds } from "../shared/project-standards-summary";
const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    projectStandards: {
      saveReference: {
        useMutation: () => ({ mutateAsync: mocks.save, isPending: false }),
      },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
import ProjectStandardsReferenceEditor from "../client/src/components/standards/ProjectStandardsReferenceEditor";
import ProjectStandardsConsolidated from "../client/src/components/standards/ProjectStandardsConsolidated";
const workspace = (): MatrixWorkspace => ({
  config: {
    rows: [{ id: "fixture", label: "Sistema de ensaio", area: "agua" }],
    columns: [
      { id: "fixture-source", label: "Caderno de ensaio", kind: "standard" },
    ],
    includeLeed: false,
    referenceDefinitions: {
      "fixture:fixture-source": {
        pt: {
          scope: "Âmbito sintético",
          reference: "FIXTURE R1",
          checks: [
            {
              id: "fixture-check",
              title: "Requisito concreto",
              detail: "Demonstrar o ensaio integral com todas as ressalvas.",
              reference: "FIXTURE §1",
              documents: ["Relatório de ensaio"],
            },
          ],
          sources: [
            { title: "Fonte de ensaio", url: "https://example.org/fixture" },
          ],
          documents: [],
        },
      },
    },
  },
  cells: {},
  revision: 7,
  canConfigure: true,
  canWrite: true,
  leed: null,
  isoOptions: [],
  updatedAt: null,
});
const props = () => {
  const ws = workspace();
  return {
    workspace: ws,
    projectId: 4,
    projectCode: "SIN04",
    row: ws.config.rows[0],
    column: ws.config.columns[0],
    language: "pt" as const,
    onSaved: vi.fn(),
  };
};
beforeEach(() => {
  mocks.save.mockResolvedValue({ revision: 8 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});
describe("project definitions interactive UI", () => {
  it("hides reference settings entirely for a non-Admin workspace", () => {
    const p = props();
    p.workspace.canConfigure = false;
    render(React.createElement(ProjectStandardsReferenceEditor, p));
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("loads original information, saves Admin's edit with project/revision, and does not save on typing", async () => {
    const p = props();
    render(React.createElement(ProjectStandardsReferenceEditor, p));
    fireEvent.click(
      screen.getByRole("button", { name: "Editar informação de referência" })
    );
    const field = screen.getByLabelText(
      "Informação / requisito integral"
    ) as HTMLTextAreaElement;
    expect(field.value).toContain("Demonstrar o ensaio integral");
    fireEvent.change(field, {
      target: { value: "Informação sintética editada apenas neste projeto." },
    });
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar referência neste projeto" })
    );
    await waitFor(() => expect(mocks.save).toHaveBeenCalledOnce());
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      projectId: 4,
      expectedRevision: 7,
      rowId: "fixture",
      columnId: "fixture-source",
      language: "pt",
      content: {
        checks: [
          { detail: "Informação sintética editada apenas neste projeto." },
        ],
      },
    });
    await waitFor(() => expect(p.onSaved).toHaveBeenCalledOnce());
  });
  it("blocks invalid HTTPS reference sources before sending a mutation", () => {
    render(React.createElement(ProjectStandardsReferenceEditor, props()));
    fireEvent.click(
      screen.getByRole("button", { name: "Editar informação de referência" })
    );
    fireEvent.change(screen.getByLabelText("Fonte ou documento (HTTPS)"), {
      target: { value: "http://example.org/invalid" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar referência neste projeto" })
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "fontes HTTPS válidas"
    );
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("routes a nonnumeric goal to its source detail without inventing a stricter requirement", () => {
    const ws = workspace();
    const onOpen = vi.fn();
    const summary = compileMatrixRowNeeds({
      row: ws.config.rows[0],
      columns: ws.config.columns,
      cells: {},
      projectCode: "SIN04",
      leed: null,
      language: "pt",
      referenceDefinitions: ws.config.referenceDefinitions,
    });
    render(
      React.createElement(ProjectStandardsConsolidated, {
        summary,
        rowLabel: "Sistema de ensaio",
        language: "pt",
        onOpen,
      })
    );
    const requirement = screen.getByRole("button", {
      name: /Sistema de ensaio · Ver detalhe do elemento · Sem limiar comparável/,
    });
    expect(requirement.textContent).not.toContain(
      "Demonstrar o ensaio integral"
    );
    fireEvent.click(requirement);
    expect(onOpen).toHaveBeenCalledWith(ws.config.columns[0]);
  });
  it("never renders old Portuguese prose or title lists in the compact English end goal", () => {
    const ws = workspace();
    const summary = compileMatrixRowNeeds({
      row: ws.config.rows[0],
      columns: ws.config.columns,
      cells: {},
      projectCode: "SIN04",
      leed: null,
      language: "pt",
      referenceDefinitions: ws.config.referenceDefinitions,
    });
    summary.references[0].cell.requirement =
      "Relacionar este elemento com os controlos " +
      "texto original PT ".repeat(50);
    summary.references[0].guidance.checks = Array.from(
      { length: 5 },
      (_, index) => ({
        id: `test-${index}`,
        title: `English requirement ${index}`,
        detail: "Full caveat " + "detail ".repeat(50),
        reference: "FIXTURE",
        documents: [],
      })
    );
    const { container } = render(
      React.createElement(ProjectStandardsConsolidated, {
        summary,
        rowLabel: "Fixture",
        language: "en",
        onOpen: vi.fn(),
        expanded: true,
      })
    );
    expect(
      container.querySelectorAll(".psm-compact-requirements button")
    ).toHaveLength(0);
    expect(container.querySelector("details")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Relacionar este elemento/ })
    ).toBeNull();
    expect(screen.getByText("No comparable limit")).toBeTruthy();
  });
  it("renders English editor chrome and language-specific metadata", () => {
    render(
      React.createElement(ProjectStandardsReferenceEditor, {
        ...props(),
        language: "en",
      })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Edit reference information" })
    );
    expect(screen.getByLabelText("Information language")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Save reference in this project" })
    ).toBeDefined();
  });
});
