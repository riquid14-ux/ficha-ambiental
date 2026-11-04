// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const ui = vi.hoisted(() => ({
  role: "admin", language: "pt", setProject: vi.fn(),
  projects: [
    { id: 1, code: "SIN01", name: "NEST", enabledModules: "[]" },
    { id: 2, code: "SIN02", name: "SIN02", enabledModules: "[]" },
  ],
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: { role: ui.role } }) }));
vi.mock("@/contexts/ProjectContext", () => ({ useProject: () => ({ projects: ui.projects, setActiveProjectId: ui.setProject }) }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: ui.language }) }));
import StandardsMatrixEntry from "../client/src/components/standards/StandardsMatrixEntry";
import { projectStandardsText } from "../client/src/lib/project-standards-text";
const renderEntry = () => render(React.createElement(StandardsMatrixEntry));

afterEach(cleanup);
beforeEach(() => { ui.role = "admin"; ui.language = "pt"; ui.setProject.mockClear(); });
describe("Standards matrix entry", () => {
  it("makes the project matrices explicit alongside corporate ISO", () => {
    renderEntry();
    expect(screen.getByRole("heading", { name: "Matrizes de Standards por projeto" })).toBeTruthy();
    expect(screen.getByText(/As ISO corporativas mantêm-se abaixo/)).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /SIN07/ })).toBeNull();
  });
  it("opens exactly the clicked authorised project without a mutation", () => {
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Abrir matriz · SIN02" }));
    expect(ui.setProject).toHaveBeenCalledTimes(1);
    expect(ui.setProject).toHaveBeenCalledWith(2);
  });
  it("also makes the SIN01 operations project discoverable", () => {
    renderEntry();
    fireEvent.click(screen.getByRole("button", { name: "Abrir matriz · SIN01" }));
    expect(ui.setProject).toHaveBeenCalledTimes(1);
    expect(ui.setProject).toHaveBeenCalledWith(1);
  });
  it("shows English labels when English is active", () => {
    ui.language = "en";
    renderEntry();
    expect(screen.getByRole("heading", { name: "Project standards matrices" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open matrix · SIN02" })).toBeTruthy();
    expect(projectStandardsText("en", "title")).toBe("Standards matrix by area");
  });
  it("does not introduce Standards access for EE or EEP", () => {
    for (const role of ["ee", "ee_partner"]) {
      ui.role = role;
      const view = renderEntry();
      expect(screen.queryByRole("button")).toBeNull();
      view.unmount();
    }
  });
});
