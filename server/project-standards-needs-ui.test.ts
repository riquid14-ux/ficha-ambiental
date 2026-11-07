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
const summary = () =>
  compileMatrixRowNeeds({
    row,
    columns: [column],
    cells: {},
    projectCode: "SIN02",
    leed: null,
    language: "pt",
  });
afterEach(cleanup);
describe("compact intersections and contextual end goal", () => {
  it("opens only the clicked intersection directly, without mounting any requirement list in the cell", () => {
    const onOpen = vi.fn();
    const { container } = render(
      React.createElement(MatrixRequirementLinks, {
        rowId: "bms",
        rowLabel: "BMS",
        column,
        cell: emptyMatrixCell(),
        reference: summary().references[0],
        language: "pt",
        onOpen,
        expanded: true,
      })
    );
    const trigger = screen.getByRole("button", {
      name: /BMS · ISO 50001 · Ver requisitos e documentos · 3 verificações/,
    });
    expect(container.querySelector("details")).toBeNull();
    expect(container.querySelectorAll("button")).toHaveLength(1);
    expect(container.textContent).not.toContain("Contadores BMS");
    fireEvent.click(trigger);
    expect(onOpen).toHaveBeenCalledWith();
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
      screen.getByRole("button", { name: /Sem correspondência mapeada/ })
    ).toBeTruthy();
  });
  it("shows no made-up end goal and moves the complete compilation out of the table", () => {
    const onDetails = vi.fn();
    const onOpen = vi.fn();
    const s = summary();
    const view = render(
      React.createElement(MatrixNeedsSummary, {
        summary: s,
        rowLabel: "BMS",
        language: "pt",
        onOpen,
        onDetails,
      })
    );
    expect(screen.queryByText("O que entregar")).toBeNull();
    expect(view.container.querySelector("details")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: /Sem limiar comparável/ })
    );
    expect(onDetails).toHaveBeenCalledOnce();
    view.rerender(
      React.createElement(MatrixNeedsSummary, {
        summary: s,
        rowLabel: "BMS",
        language: "pt",
        onOpen,
        detail: true,
      })
    );
    expect(screen.getByText("O que entregar")).toBeTruthy();
    expect(screen.getAllByText(/lista de pontos/).length).toBeGreaterThan(0);
    expect(view.container.querySelectorAll("details[open]")).toHaveLength(0);
    fireEvent.click(screen.getByText("ISO 50001 · Por definir"));
    fireEvent.click(
      screen.getByRole("button", { name: "Requisito e evidências · ISO 50001" })
    );
    expect(onOpen).toHaveBeenCalledWith(column);
    expect(screen.getByText(/não atribui certificação/)).toBeTruthy();
  });
  it("supports English compact labels without rendering saved Portuguese prose", () => {
    const { container } = render(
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
      screen.getByRole("button", {
        name: /View requirements and documents · 3 checks/,
      })
    ).toBeTruthy();
    expect(container.textContent).not.toContain("Contadores");
  });
});
