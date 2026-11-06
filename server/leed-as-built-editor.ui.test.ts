// @vitest-environment jsdom
import React, { createElement } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("@/lib/trpc", () => ({ trpc: { useUtils: () => ({ leed: { workspace: { invalidate: vi.fn() }, materialHistory: { invalidate: vi.fn() } } }), leed: { createMaterial: { useMutation: () => ({ mutate: mocks.create }) }, updateMaterial: { useMutation: () => ({ mutate: mocks.update }) } } } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialRecordForm } from "../client/src/components/leed/LeedMaterialRecordForm";
import { LeedMaterialReviewQueue } from "../client/src/components/leed/LeedMaterialReviewQueue";
import { asBuiltText } from "../client/src/components/leed/leed-as-built-text";
const material = { id: 1, certificationId: 2, buildingArea: "estrutura", elementName: "Column", productName: "Product P1", manufacturer: "Maker", metadataJson: JSON.stringify({ identityConfirmed: true }), creditIdsJson: "[]", recordStatus: "to_verify" };
beforeEach(() => { vi.stubGlobal("React", React); vi.clearAllMocks(); });
afterEach(cleanup);
describe("as-built editor and review queue", () => {
  it("saves a sourced numeric project requirement, traceability and identity, not an automatic decision", async () => {
    const user = userEvent.setup(); render(createElement(LeedMaterialRecordForm, { material, certificationId: 2, activeArea: "estrutura", credits: [], language: "en", onClose: vi.fn(), onSaved: vi.fn() }));
    await user.click(screen.getByRole("button", { name: "Add as-built requirement" }));
    await user.type(screen.getByLabelText("Requirement / exact property to verify"), "Declared strength at 28 days");
    await user.type(screen.getByLabelText("Source document / section / reference"), "Approved specification section 4");
    await user.type(screen.getByLabelText("Requirement revision / version"), "R2");
    await user.selectOptions(screen.getByLabelText("Comparison type"), "min");
    await user.type(screen.getByLabelText("Required value"), "30"); await user.type(screen.getByLabelText("Unit and comparison basis"), "MPa");
    await user.type(screen.getByLabelText("Installation / as-built drawing / ACC reference"), "ACC drawing 24");
    await user.click(screen.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ materialId: 1, metadata: expect.objectContaining({ identityConfirmed: true, installationReference: "ACC drawing 24", asBuiltRequirements: [expect.objectContaining({ operator: "min", value: 30, unit: "MPa", source: "Approved specification section 4", revision: "R2" })] }) }));
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("technicalStatus");
  });
  it("requires a new confirmation after changing the product identity", async () => {
    const user = userEvent.setup(); render(createElement(LeedMaterialRecordForm, { material, certificationId: 2, activeArea: "estrutura", credits: [], language: "en", onClose: vi.fn(), onSaved: vi.fn() }));
    const checkbox = screen.getByRole("checkbox", { name: /I confirmed the manufacturer/ }); expect(checkbox).toHaveProperty("checked", true);
    await user.type(screen.getByLabelText("Exact product / model"), " revised"); expect(checkbox).toHaveProperty("checked", false);
  });
  it("never saves an incomplete source/revision requirement", async () => {
    const user = userEvent.setup(); render(createElement(LeedMaterialRecordForm, { material, certificationId: 2, activeArea: "estrutura", credits: [], language: "en", onClose: vi.fn(), onSaved: vi.fn() }));
    await user.click(screen.getByRole("button", { name: "Add as-built requirement" })); await user.click(screen.getByRole("button", { name: "Save record" }));
    expect(mocks.update).not.toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled();
  });
  it("filters actual material records and opens the selected record", async () => {
    const user = userEvent.setup(); const open = vi.fn(); render(createElement(LeedMaterialReviewQueue, { materials: [material], documentsByMaterial: {}, credits: [], version: "v4.1", onOpenMaterial: open, onCreate: vi.fn() }));
    expect(screen.getByText("Attach technical datasheet")).toBeTruthy(); await user.click(screen.getByRole("button", { name: /Current decision/ })); expect(screen.queryByText("Product P1")).toBeNull();
    await user.click(screen.getByRole("button", { name: /All materials/ })); await user.click(screen.getByRole("button", { name: "Review record" })); expect(open).toHaveBeenCalledWith(material);
  });
  it("all route and editor messages have Portuguese and English counterparts", () => { for (const pair of Object.values(asBuiltText)) { expect(pair.pt.trim()).toBeTruthy(); expect(pair.en.trim()).toBeTruthy(); } });
});
