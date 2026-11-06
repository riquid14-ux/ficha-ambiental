// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import MatrixRequirementLinks from "../client/src/components/standards/MatrixRequirementLinks";
import MatrixNeedsSummary from "../client/src/components/standards/MatrixNeedsSummary";
import { compileMatrixRowNeeds } from "../shared/project-standards-summary";
import {
  defaultMatrixConfig,
  emptyMatrixCell,
  type MatrixColumn,
} from "../shared/project-standards-matrix";
const row = defaultMatrixConfig().rows.find(row => row.id === "bms")!;
const column: MatrixColumn = {
  id: "iso-50001",
  standardId: "iso-50001",
  label: "ISO 50001",
  kind: "iso",
};
const summary = (columns = [column]) =>
  compileMatrixRowNeeds({
    row,
    columns,
    cells: {},
    projectCode: "SIN02",
    leed: null,
    language: "pt",
  });
afterEach(cleanup);
describe("specific X buttons and end-goal column", () => {
  it("opens the named BMS requirement ID rather than the whole generic standard", () => {
    const onOpen = vi.fn();
    const s = summary();
    render(
      React.createElement(MatrixRequirementLinks, {
        rowId: "bms",
        rowLabel: "BMS",
        column,
        cell: emptyMatrixCell(),
        reference: s.references[0],
        language: "pt",
        onOpen,
      })
    );
    const points = screen.getByRole("button", {
      name: /Contadores BMS e linha de base/,
    });
    fireEvent.click(points);
    expect(onOpen).toHaveBeenCalledWith("energy-baseline-enpis");
    fireEvent.click(
      screen.getByRole("button", { name: /Sequências e setpoints BMS/ })
    );
    expect(onOpen).toHaveBeenLastCalledWith("operational-controls-seus");
    expect(
      screen.getByLabelText(
        /BMS · ISO 50001 · Ver requisitos e documentos · 3 verificações/
      )
    ).toBeTruthy();
  });
  it("does not display an unexplained X when the technical source is undefined", () => {
    render(
      React.createElement(MatrixRequirementLinks, {
        rowId: "bms",
        rowLabel: "BMS",
        column: { id: "directives", kind: "directive", label: "Diretivas" },
        cell: emptyMatrixCell(),
        language: "pt",
        onOpen: vi.fn(),
      })
    );
    expect(screen.queryByText("×")).toBeNull();
    expect(
      screen.getByRole("button", { name: /Definir requisito/ })
    ).toBeTruthy();
  });
  it("shows the consolidated deliverables, a full-compilation control and the exact selected reference", () => {
    const onOpen = vi.fn();
    const s = summary();
    render(
      React.createElement(MatrixNeedsSummary, {
        summary: s,
        rowLabel: "BMS",
        language: "pt",
        onOpen,
      })
    );
    expect(screen.getAllByText("O que entregar").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/lista de pontos/).length).toBeGreaterThan(0);
    const expand = screen.getByText("Ver compilado completo");
    fireEvent.click(expand);
    expand.closest("details")?.setAttribute("open", "");
    const reference = screen.getByText("ISO 50001 · Por definir");
    fireEvent.click(reference);
    reference.closest("details")?.setAttribute("open", "");
    fireEvent.click(
      screen.getByRole("button", { name: "Requisito e evidências · ISO 50001" })
    );
    expect(onOpen).toHaveBeenCalledWith(column);
    expect(screen.getByText(/não atribui certificação/)).toBeTruthy();
  });
  it("supports English summaries and precise labels", () => {
    render(
      React.createElement(MatrixRequirementLinks, {
        rowId: "bms",
        rowLabel: "BMS",
        column,
        cell: emptyMatrixCell(),
        reference: summary().references[0],
        language: "en",
        onOpen: vi.fn(),
      })
    );
    expect(
      screen.getByRole("button", { name: /BMS meters and energy baseline/ })
    ).toBeTruthy();
  });
});
