// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const ui = vi.hoisted(() => ({
  docs: {} as any,
  query: vi.fn(),
  register: vi.fn(),
  use: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    projectStandards: {
      elementDocuments: {
        useQuery: (input: unknown) => {
          ui.query(input);
          return ui.docs;
        },
      },
    },
    standardsRegister: {
      workspace: {
        useQuery: (...args: unknown[]) => {
          ui.register(...args);
          return { data: { records: [] } };
        },
      },
    },
  },
}));
vi.mock("@/components/ui/button", () => ({
  Button: (props: any) => React.createElement("button", props, props.children),
}));
import MatrixRequirementDetail from "../client/src/components/standards/MatrixRequirementDetail";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
} from "../shared/project-standards-matrix";
const row = defaultMatrixConfig().rows.find(
  row => row.id === "interior-lighting"
)!;
function show(overrides: any = {}) {
  return render(
    React.createElement(MatrixRequirementDetail, {
      projectId: 2,
      projectCode: "SIN02",
      row,
      column: {
        id: "iso-50001",
        standardId: "iso-50001",
        kind: "iso",
        label: "ISO 50001",
      },
      value: emptyMatrixCell(),
      leedSystem: "LEED v4 BD+C: Data Centers",
      language: "pt",
      canWrite: true,
      onUseGuidance: ui.use,
      ...overrides,
    })
  );
}
afterEach(cleanup);
beforeEach(() => {
  ui.query.mockClear();
  ui.register.mockClear();
  ui.use.mockClear();
  ui.docs = {
    data: { canReadDocuments: true, materials: [], documents: [], credits: [] },
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  };
});
describe("clicked matrix requirement detail", () => {
  it("shows element-specific clauses/documents and queries only the active project's element", () => {
    show();
    expect(
      screen.getByRole("heading", {
        name: "O que este elemento tem de demonstrar",
      })
    ).toBeTruthy();
    expect(screen.getAllByText(/potência de entrada/).length).toBeGreaterThan(
      0
    );
    expect(ui.query).toHaveBeenCalledWith({
      projectId: 2,
      rowId: "interior-lighting",
    });
    expect(screen.getByText(/Ainda não foram encontrados/)).toBeTruthy();
  });
  it("opens existing private document links without treating upload as approval", () => {
    ui.docs.data = {
      canReadDocuments: true,
      materials: [
        {
          id: 8,
          elementName: "Iluminação interior",
          productName: "Luminaire X",
          manufacturer: "Supplier",
          recordStatus: "proposed",
        },
      ],
      documents: [
        {
          id: 9,
          materialId: 8,
          filename: "datasheet-led.pdf",
          documentType: "datasheet",
          url: "/api/storage/object/leed/2/test.pdf",
        },
      ],
      credits: [],
    };
    show();
    expect(
      screen
        .getByRole("link", { name: /datasheet-led.pdf/ })
        .getAttribute("href")
    ).toBe("/api/storage/object/leed/2/test.pdf");
    expect(screen.getByText(/Proposto/)).toBeTruthy();
    expect(screen.queryByText(/Ainda não foram encontrados/)).toBeNull();
  });
  it("distinguishes a retrieval failure from no files", () => {
    ui.docs = {
      isLoading: false,
      error: new Error("network"),
      refetch: vi.fn(),
    };
    show();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText(/Ainda não foram encontrados/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(ui.docs.refetch).toHaveBeenCalledTimes(1);
  });
  it("RAA reads requirements but cannot access private LEED files or change a draft", () => {
    ui.docs.data.canReadDocuments = false;
    show({ canWrite: false });
    expect(
      screen.getByText(/documentos privados LEED mantêm os acessos/)
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Usar estes requisitos/ })
    ).toBeNull();
  });
  it("applying concrete guidance updates only the caller's draft and contains no compliance decision", () => {
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Usar estes requisitos no rascunho" })
    );
    const value = ui.use.mock.calls[0][0];
    expect(value.requirement).toContain("luminárias");
    expect(value.reference).toContain("8.2");
    expect(value.evidence).toBe("");
    expect(value).not.toHaveProperty("status");
    expect(value).not.toHaveProperty("humanReviewed");
  });
  it("preserves but collapses the old recorded text and permits preparing the specific replacement", () => {
    show({
      value: { ...emptyMatrixCell(), requirement: "Old saved requirement" },
    });
    const recorded = screen
      .getByText("Old saved requirement")
      .closest("details");
    expect(recorded?.hasAttribute("open")).toBe(false);
    expect(
      screen.getByRole("button", { name: "Usar estes requisitos no rascunho" })
    ).toBeTruthy();
  });
  it("uses English labels and does not expose unsafe source URLs", () => {
    show({
      language: "en",
      value: {
        ...emptyMatrixCell(),
        requirement: "Old",
        sourceUrl: "javascript:alert(1)",
      },
    });
    expect(
      screen.getByRole("heading", { name: "Documents to collect" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Open document / source" })
    ).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Use these requirements in the draft",
      })
    ).toBeTruthy();
  });
  it("highlights the selected requirement but never auto-opens details", () => {
    const view = show({ focusCheckId: "operational-controls-seus" });
    const selected = view.container.querySelector(
      '[data-requirement-id="operational-controls-seus"]'
    );
    const first = view.container.querySelector(
      '[data-requirement-id="energy-design-criteria"]'
    );
    expect(selected?.hasAttribute("open")).toBe(false);
    expect(selected?.getAttribute("data-focused")).toBe("true");
    expect(first?.hasAttribute("open")).toBe(false);
    expect(
      view.container.querySelector(".psm-material-context")?.textContent
    ).toContain("fotometria");
    expect(
      view.container.querySelector(".psm-required-documents")?.textContent
    ).toContain("Parametrização dos controlos");
  });
});
