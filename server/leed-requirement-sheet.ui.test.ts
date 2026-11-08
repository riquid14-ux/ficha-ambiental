// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LeedMaterialScanPreview } from "../client/src/components/leed/LeedMaterialScanPreview";
afterEach(cleanup);
const version = "LEED v4 BD+C: Data Centers";
const base = { version, certificationId: 1, credits: [] };
describe("supplier condition sheet", () => {
  it.each(["pt", "en"] as const)("shows a single product table with short conditions and required evidence in %s", language => {
    render(React.createElement(LeedMaterialScanPreview, { ...base, categoryId: "concrete", language }));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3);
    expect(within(table).getAllByRole("row")).toHaveLength(6);
    expect(table.textContent).toContain(language === "pt" ? "Conteúdo reciclado" : "Recycled content");
    expect(table.textContent).toContain("A1–A3");
    expect(screen.getByText(language === "pt" ? /Sem limite de projeto/ : /No project limit/)).toBeTruthy();
    for (const details of globalThis.document.querySelectorAll("details")) expect(details.open).toBe(false);
    expect(table.textContent).not.toMatch(/C30\/37|≤ 50|30%/);
  });
  it("keeps the complete project-credit conditions separate from individual supplier parameters", () => {
    const requirement = "Provide at least 15% by total project cost, across three manufacturers.";
    render(React.createElement(LeedMaterialScanPreview, { ...base, categoryId: "concrete", language: "en", credits: [{ id: 2, certificationId: 1, title: "Sourcing of Raw Materials", requirements: requirement, sourceEvidenceUrl: "https://www.usgbc.org/credits" }] }));
    expect(screen.getByRole("table").textContent).not.toContain("15%");
    const details = screen.getByText("Linked credit conditions (1)").closest("details")!;
    expect(details.open).toBe(false);
    expect(within(details).getByText(requirement)).toBeTruthy();
    expect(details.textContent).toContain("not individual technical limits");
  });
  it("shows a matching optional VOC profile with scope, without putting its value in the active product table", () => {
    render(React.createElement(LeedMaterialScanPreview, { ...base, categoryId: "paint-flat", language: "en" }));
    const reference = screen.getByText(/VOC limit examples/).closest("details")!;
    expect(reference.open).toBe(false);
    expect(reference.textContent).toContain("50 g/L");
    expect(reference.textContent).toContain("not active project limits");
    expect(screen.getByRole("table").textContent).not.toContain("50 g/L");
  });
  it("EVSE has no plumbing, lighting or concrete parameter rows and versions outside coverage show no table", () => {
    const { rerender } = render(React.createElement(LeedMaterialScanPreview, { ...base, categoryId: "evse", language: "en" }));
    expect(screen.getByRole("table").textContent).toContain("EVSE");
    expect(screen.getByRole("table").textContent).not.toMatch(/Flow and test|A1–A3 GWP|Photometry/);
    rerender(React.createElement(LeedMaterialScanPreview, { ...base, version: "LEED v5", categoryId: "evse", language: "en" }));
    expect(screen.queryByRole("table")).toBeNull();
  });
});
