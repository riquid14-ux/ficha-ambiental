// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
const state = vi.hoisted(() => ({
  role: "admin",
  query: vi.fn(),
  confirm: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({ activeProject: { id: 2 } }),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: state.role } }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      leed: {
        elementRequirementsWorkspace: { invalidate: vi.fn() },
        requirementsForElement: { invalidate: vi.fn() },
        workspace: { invalidate: vi.fn() },
      },
    }),
    leed: {
      createMaterial: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      uploadMaterialDocument: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      elementRequirementsWorkspace: {
        useQuery: (input: unknown) => {
          state.query(input);
          return {
            data: {
              revision: 0,
              version: "LEED v4 BD+C: Data Centers",
              confirmed: [],
              suggestions: [],
            },
            isLoading: false,
          };
        },
      },
      confirmElementRequirement: {
        useMutation: () => ({ mutate: state.confirm, isPending: false }),
      },
      removeElementRequirement: {
        useMutation: () => ({ mutate: state.remove, isPending: false }),
      },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialJourney } from "../client/src/components/leed/LeedMaterialJourney";
import { LeedElementRequirements } from "../client/src/components/leed/LeedElementRequirements";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.role = "admin";
});
const version = "LEED v4 BD+C: Data Centers";
const base = {
  certificationId: 1,
  version,
  language: "en" as const,
  credits: [{ id: 8, title: "Low-emitting materials" }],
  materials: [],
  activeArea: "all",
  onAreaChange: vi.fn(),
  onCreate: vi.fn(),
  onOpen: vi.fn(),
};
describe("ZIP LEED — model to actual product", () => {
  it("starts with two choices, then lists only the selected area's elements", async () => {
    const user = userEvent.setup();
    render(React.createElement(LeedMaterialJourney, base));
    expect(
      screen.getByLabelText("2 · Component to check").hasAttribute("disabled")
    ).toBe(true);
    expect(state.query).not.toHaveBeenCalled();
    await user.selectOptions(
      screen.getByLabelText("1 · Building area"),
      "salas_servidores"
    );
    const options = within(screen.getByLabelText("2 · Component to check"))
      .getAllByRole("option")
      .map(x => (x as HTMLOptionElement).value);
    expect(options).toContain("paint-flat");
    expect(options).toContain("adhesives");
    expect(options).toContain("carpet");
    expect(options).not.toContain("concrete");
    await user.selectOptions(
      screen.getByLabelText("2 · Component to check"),
      "paint-flat"
    );
    expect(state.query).toHaveBeenLastCalledWith({
      projectId: 2,
      certificationId: 1,
      area: "salas_servidores",
      elementId: "paint-flat",
    });
    expect(
      screen.getByText("No confirmed requirements for this component yet.")
    ).toBeTruthy();
    expect(base.onCreate).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: /Create product and attach document/ })
    );
    expect(base.onCreate).toHaveBeenCalledWith(
      LEED_MATERIAL_LIBRARY.find(t => t.id === "paint-flat")
    );
  });
  it("a model material request selects category but never creates a product by itself", () => {
    render(
      React.createElement(LeedMaterialJourney, {
        ...base,
        categoryRequest: { id: "concrete", sequence: 2 },
      })
    );
    expect(
      (screen.getByLabelText("1 · Building area") as HTMLSelectElement).value
    ).toBe("estrutura");
    expect(
      (screen.getByLabelText("2 · Component to check") as HTMLSelectElement)
        .value
    ).toBe("concrete");
    expect(base.onCreate).not.toHaveBeenCalled();
  });
  it("separates real products by selected certification and category", () => {
    const open = vi.fn();
    render(
      React.createElement(LeedMaterialJourney, {
        ...base,
        onOpen: open,
        categoryRequest: { id: "concrete", sequence: 2 },
        materials: [
          {
            id: 1,
            certificationId: 1,
            buildingArea: "estrutura",
            productName: "Actual scoped product",
            manufacturer: "Actual manufacturer",
            metadataJson: JSON.stringify({ procurementCategoryId: "concrete" }),
          },
          {
            id: 2,
            certificationId: 9,
            buildingArea: "estrutura",
            productName: "Other certification product",
            metadataJson: JSON.stringify({ procurementCategoryId: "concrete" }),
          },
        ],
      })
    );
    expect(screen.getByText("Actual scoped product")).toBeTruthy();
    expect(screen.queryByText("Other certification product")).toBeNull();
  });
});
describe("ZIP LEED — requirement human confirmation", () => {
  it("keeps requirements settings unavailable to a role without review permissions", () => {
    state.role = "ee";
    render(
      React.createElement(LeedElementRequirements, {
        certificationId: 1,
        version,
        area: "salas_servidores",
        elementId: "paint-flat",
        language: "en",
      })
    );
    expect(
      screen.queryByRole("button", { name: /Define requirements/ })
    ).toBeNull();
  });
  it("requires source, revision, credit option and explicit confirmation before saving a numeric limit", async () => {
    const user = userEvent.setup();
    render(
      React.createElement(LeedElementRequirements, {
        certificationId: 1,
        version,
        area: "salas_servidores",
        elementId: "paint-flat",
        language: "en",
        credits: base.credits,
      })
    );
    await user.click(
      screen.getByRole("button", { name: "Define requirements" })
    );
    await user.click(screen.getByRole("button", { name: "Add requirement" }));
    await user.type(
      screen.getByLabelText("Requirement", { selector: "textarea" }),
      "TEST — max VOC, not a live project limit"
    );
    await user.selectOptions(screen.getByLabelText("Condition"), "max");
    await user.type(screen.getByLabelText("Confirmed final value"), "50");
    await user.type(screen.getByLabelText("Unit"), "g/L");
    const save = screen.getByRole("button", {
      name: "Confirm and save to project",
    });
    expect(save.hasAttribute("disabled")).toBe(true);
    await user.type(screen.getByLabelText("Revision / edition"), "TEST-R1");
    await user.type(
      screen.getByLabelText("Exact source"),
      "Synthetic unit test source"
    );
    await user.selectOptions(
      screen.getByLabelText("Certification credit"),
      "8"
    );
    await user.type(
      screen.getByLabelText("Credit option / scope"),
      "Synthetic test option"
    );
    expect(save.hasAttribute("disabled")).toBe(true);
    await user.click(
      screen.getByRole("checkbox", { name: /I verified source/ })
    );
    await user.click(save);
    expect(state.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 2,
        certificationId: 1,
        area: "salas_servidores",
        elementId: "paint-flat",
        version,
        creditId: 8,
        confirmed: true,
        expectedRevision: 0,
        requirement: expect.objectContaining({
          operator: "max",
          value: 50,
          unit: "g/L",
          revision: "TEST-R1",
        }),
      })
    );
  });
});
