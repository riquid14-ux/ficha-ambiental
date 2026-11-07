// @vitest-environment jsdom
import React, { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ create: vi.fn(), upload: vi.fn(), analyse: vi.fn(), update: vi.fn(), invalidate: vi.fn(), options: {} as Record<string, any> }));
vi.mock("@/lib/trpc", () => ({ trpc: { useUtils: () => ({ leed: { workspace: { invalidate: mocks.invalidate }, materialHistory: { invalidate: mocks.invalidate } } }), leed: {
  createMaterial: { useMutation: (options?: unknown) => { mocks.options.create = options; return { mutate: mocks.create, mutateAsync: mocks.create, isPending: false }; } },
  uploadMaterialDocument: { useMutation: () => ({ mutateAsync: mocks.upload, isPending: false }) },
  analyseMaterialDocument: { useMutation: () => ({ mutateAsync: mocks.analyse, isPending: false }) },
  updateMaterial: { useMutation: (options?: unknown) => { mocks.options.update = options; return { mutate: mocks.update, isPending: false }; } },
} } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialProcurement } from "../client/src/components/leed/LeedMaterialProcurement";
import { LeedMaterialExtractionConfirmation } from "../client/src/components/leed/LeedMaterialExtractionConfirmation";
import { LeedMaterialRecordForm } from "../client/src/components/leed/LeedMaterialRecordForm";
import { materialAnalysisContext } from "../shared/leed-as-built";
import { procurementDocumentLabel, procurementText } from "../client/src/components/leed/leed-material-procurement-text";
import { documentaryVerdict } from "../client/src/components/leed/leed-material-analysis-view";
const version = "LEED v4.1 BD+C: Data Centers";
const credit = { id: 3, certificationId: 2, itemCode: "MRc2", title: "Environmental Product Declarations", requirements: "Supply the exact verified product EPD" };
const material = { id: 11, certificationId: 2, buildingArea: "estrutura", elementName: "Concrete category", materialFamily: "Concrete", productName: null, manufacturer: null, recordStatus: "to_verify", creditIdsJson: "[3]", metadataJson: JSON.stringify({ procurementCategoryId: "concrete", identityConfirmed: false }) };
const citation = { page: 1, quote: "Maker Alpha Mix C35 Rev 2" };
const literal = (value: string | null) => ({ value, citations: value ? [citation] : [] });
const analysis = { version, context: materialAnalysisContext(material, version, [credit]), materialExtraction: { productName: literal("Mix C35"), manufacturer: literal("Maker Alpha"), productGrade: literal("C35"), reference: literal(null), documentRevision: literal("Rev 2") } };
const document = { id: 31, filename: "private.pdf", fileKey: "leed/materials/1/11/private.pdf", analysisStatus: "completed", analysisJson: JSON.stringify(analysis) };
beforeEach(() => { vi.stubGlobal("React", React); vi.clearAllMocks(); mocks.options = {}; mocks.create.mockResolvedValue({ id: 11 }); mocks.upload.mockResolvedValue({ id: 31 }); mocks.analyse.mockResolvedValue({ review: analysis }); });
afterEach(cleanup);
describe("procurement category plus private PDF", () => {
  it("shows internal/current requirements and saves a category-only pending dossier before upload/analysis, once", async () => {
    const user = userEvent.setup(); const onOpen = vi.fn();
    render(createElement(LeedMaterialProcurement, { certificationId: 2, version, credits: [credit], language: "en", onOpen }));
    await user.selectOptions(screen.getByLabelText("Material category"), "concrete");
    expect(screen.getByText(/Internal library.*not installed material/)).toBeTruthy();
    await user.click(screen.getByText("MRc2 Environmental Product Declarations"));
    expect(screen.getByText(credit.requirements)).toBeTruthy();
    await user.upload(screen.getByLabelText("Private technical sheet (PDF)"), new File(["%PDF-1.4\n%%EOF"], "private.pdf", { type: "application/pdf" }));
    expect(mocks.create).not.toHaveBeenCalled();
    await user.click(screen.getByLabelText(/I confirm the destination/));
    const save = screen.getByRole("button", { name: "Save sheet and extract for confirmation" });
    fireEvent.click(save); fireEvent.click(save);
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(11));
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ productName: null, manufacturer: null, recordStatus: "to_verify", creditIds: [3], metadata: { procurementCategoryId: "concrete", identityConfirmed: false } }));
    expect(mocks.upload).toHaveBeenCalledWith(expect.objectContaining({ materialId: 11, filename: "private.pdf" }));
    expect(mocks.analyse).toHaveBeenCalledWith({ documentId: 31, language: "en" });
    expect(mocks.update).not.toHaveBeenCalled(); expect(mocks.invalidate).toHaveBeenCalled();
  });
  it("preserves saved dossier and exposes manual continuation on Azure inactive, without repeated creation", async () => {
    const user = userEvent.setup(); mocks.analyse.mockRejectedValue(new Error("AI analysis is not enabled in this environment."));
    render(createElement(LeedMaterialProcurement, { certificationId: 2, version, credits: [], language: "en", onOpen: vi.fn() }));
    await user.selectOptions(screen.getByLabelText("Material category"), "concrete");
    expect(screen.getByText(/procurement does not need to invent rules/)).toBeTruthy();
    await user.upload(screen.getByLabelText("Private technical sheet (PDF)"), new File(["%PDF-1.4\n%%EOF"], "private.pdf", { type: "application/pdf" }));
    await user.click(screen.getByLabelText(/I confirm the destination/));
    await user.click(screen.getByRole("button", { name: "Save sheet and extract for confirmation" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not enabled"));
    expect(screen.getByRole("button", { name: "Open saved dossier / continue manually" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: "Save sheet and extract for confirmation" })).toHaveProperty("disabled", true);
    expect(mocks.create).toHaveBeenCalledOnce();
  });
  it("blocks unsupported version and rejects DOCX without API calls", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(createElement(LeedMaterialProcurement, { certificationId: 2, version: "LEED v5", credits: [credit], language: "en", onOpen: vi.fn() }));
    await user.selectOptions(screen.getByLabelText("Material category"), "concrete");
    expect(screen.getByText(/no verified coverage/)).toBeTruthy();
    await user.upload(screen.getByLabelText("Private technical sheet (PDF)"), new File(["x"], "file.docx"));
    expect(screen.getByRole("alert").textContent).toContain("valid PDF"); expect(mocks.create).not.toHaveBeenCalled();
  });
});
describe("human literal extraction confirmation", () => {
  it("keeps data unapplied until explicitly confirmed and sends only audited material update", async () => {
    const user = userEvent.setup(); render(createElement(LeedMaterialExtractionConfirmation, { document, material, version, credits: [credit], language: "en" }));
    expect(screen.getByLabelText("Exact product / model")).toHaveProperty("value", "Mix C35");
    expect(screen.getAllByText("“Maker Alpha Mix C35 Rev 2”").length).toBe(4);
    expect(screen.getByRole("button", { name: "Save confirmed identity" })).toHaveProperty("disabled", true);
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(screen.getByLabelText(/I checked this dossier/));
    const save = screen.getByRole("button", { name: "Save confirmed identity" }); fireEvent.click(save); fireEvent.click(save);
    expect(mocks.update).toHaveBeenCalledOnce(); expect(mocks.update).toHaveBeenCalledWith({ materialId: 11, productName: "Mix C35", manufacturer: "Maker Alpha", metadata: { procurementCategoryId: "concrete", identityConfirmed: true, productGrade: "C35", documentRevision: "Rev 2" } });
    await act(async () => mocks.options.update.onSuccess()); expect(mocks.invalidate).toHaveBeenCalled();
  });
  it("does not allow stale extraction to overwrite identity", () => {
    render(createElement(LeedMaterialExtractionConfirmation, { document, material: { ...material, manufacturer: "Changed" }, version, credits: [credit], language: "en" }));
    expect(screen.queryByRole("button", { name: "Save confirmed identity" })).toBeNull(); expect(mocks.update).not.toHaveBeenCalled();
  });
  it("compares plain datasheet identity without requiring an EPD and detects product conflicts", () => {
    const reviewed = { ...document, analysisJson: JSON.stringify({ ...analysis, checks: [{ checkId: "credit:3:1", creditId: 3, requirement: credit.requirements, status: "supports", rationale: "Matched literal data", citations: [citation], gaps: [] }] }) };
    expect(documentaryVerdict(reviewed, { ...material, productName: "Mix C35", manufacturer: "Maker Alpha" }, version)).toBe("compatible");
    expect(documentaryVerdict(reviewed, { ...material, productName: "Mix C50", manufacturer: "Maker Alpha" }, version)).toBe("mismatch");
  });
});
describe("used material declaration", () => {
  it("saves kg/t and m² with actual destination and confirmations, not invented as-built rules", async () => {
    const user = userEvent.setup();
    const actual = { ...material, productName: "Mix C35", manufacturer: "Maker Alpha", metadataJson: JSON.stringify({ procurementCategoryId: "concrete", identityConfirmed: true, location: "Level 1 slab", installationDate: "2026-11-01", installationReference: "ASB-12", installationResponsible: "Site reviewer" }) };
    render(createElement(LeedMaterialRecordForm, { certificationId: 2, leedSystem: version, saveUsed: true, activeArea: "estrutura", material: actual, credits: [credit], language: "en", onClose: vi.fn(), onSaved: vi.fn() }));
    const form = within(screen.getByRole("dialog"));
    expect(form.getByText(/Project-specific specifications.*optional/).closest("details")?.open).toBe(false);
    await user.click(form.getByRole("button", { name: "Save record" })); expect(mocks.update).not.toHaveBeenCalled();
    await user.type(form.getByLabelText("Weight used"), "2.5"); await user.selectOptions(form.getByLabelText("Weight unit"), "t");
    await user.type(form.getByLabelText("Area used (m²)"), "22"); await user.click(form.getByLabelText(/I confirm these quantities/));
    await user.click(form.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledOnce(); expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ recordStatus: "installed", quantity: "2.5", quantityUnit: "t", metadata: expect.objectContaining({ usedQuantities: { weight: 2.5, weightUnit: "t", areaM2: 22 }, usedConfirmed: true, asBuiltRequirements: [] }) }));
  });
  it("has complete PT-European/English local copy", () => { for (const pair of Object.values(procurementText)) { expect(pair.pt).toBeTruthy(); expect(pair.en).toBeTruthy(); } });
  it("displays only the selected document-label language, leaving technical units intact", () => {
    expect(procurementDocumentLabel("Ficha técnica / Technical datasheet", "en")).toBe("Technical datasheet");
    expect(procurementDocumentLabel("Ficha técnica / Technical datasheet", "pt")).toBe("Ficha técnica");
    expect(procurementDocumentLabel("Datasheet e quantidade kg/m³", "pt")).toBe("Ficha técnica e quantidade kg/m³");
  });
});
