// @vitest-environment jsdom
import React, { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ language: "en", create: vi.fn(), update: vi.fn(), upload: vi.fn(), analyse: vi.fn(), review: vi.fn(), invalidate: vi.fn(), options: {} as Record<string, any> }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: mocks.language }) }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ leed: { workspace: { invalidate: mocks.invalidate }, materialHistory: { invalidate: mocks.invalidate } } }),
  leed: {
    createMaterial: { useMutation: (options: unknown) => { mocks.options.create = options; return { mutate: mocks.create, isPending: false }; } },
    updateMaterial: { useMutation: (options: unknown) => { mocks.options.update = options; return { mutate: mocks.update, isPending: false }; } },
    uploadMaterialDocument: { useMutation: (options: unknown) => { mocks.options.upload = options; return { mutate: mocks.upload, isPending: false }; } },
    analyseMaterialDocument: { useMutation: (options: unknown) => { mocks.options.analyse = options; return { mutate: mocks.analyse, isPending: false }; } },
    reviewMaterial: { useMutation: () => ({ mutate: mocks.review, isPending: false }) },
    materialHistory: { useQuery: () => ({ data: [], isLoading: false }) },
  },
} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialWorkbench } from "../client/src/components/leed/LeedMaterialWorkbench";
import { LeedMaterialEvidence } from "../client/src/components/leed/LeedMaterialEvidence";
import { LeedMaterialAnalysisMatrix } from "../client/src/components/leed/LeedMaterialAnalysisMatrix";
import { documentaryVerdict, privateDocumentUrl, textFieldVerdict, validatedAnalysisChecks } from "../client/src/components/leed/leed-material-analysis-view";
import { submissionText } from "../client/src/components/leed/leed-material-submission-text";
const material = { id: 12, buildingArea: "estrutura", elementName: "Actual concrete", productName: "Mix C35", manufacturer: "Acme", recordStatus: "to_verify", technicalStatus: "evidence_pending", creditIdsJson: "[1]" };
const citation = { page: 4, quote: "Acme Mix C35 EPD-2026" };
const check = { checkId: "credit:1:1", creditId: 1, requirement: "Exact product declaration", status: "supports", rationale: "Exact model and manufacturer identified", citations: [citation], gaps: [] };
const review = { documentSummary: "Supplier source claim", version: "LEED v4.1", checks: [check], gaps: ["Missing batch reference"], missingData: ["Installation date"], epdSnapshot: { productName: "Mix C35", manufacturer: "Acme", epdNumber: "EPD-2026", citations: [citation] } };
const document = { id: 33, filename: "sheet.pdf", fileKey: "leed/materials/1/12/sheet.pdf", documentType: "datasheet", analysisStatus: "completed", analysisJson: JSON.stringify(review) };
const props = { certificationId: 2, leedSystem: "LEED v4.1", credits: [], materials: [material], documentsByMaterial: {}, activeArea: "estrutura", onAreaChange: vi.fn() };
beforeEach(() => { vi.stubGlobal("React", React); mocks.language = "en"; vi.clearAllMocks(); mocks.options = {}; });
afterEach(cleanup);

describe("visible technical-sheet submission entry", () => {
  it("opens an existing real-product dossier from the entry and uploads/analyzes only the returned saved document ID", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialWorkbench, props));
    expect(screen.getByRole("heading", { name: "Submit technical sheet / Verify material" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Submit technical sheet" }));
    expect(screen.getByText(/A PDF can only be attached after selecting/)).toBeTruthy();
    expect(screen.queryByLabelText("Attach PDF")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Existing record — product / manufacturer"), "12");
    await user.click(screen.getByRole("button", { name: "Continue to attach PDF" }));
    const dossier = within(screen.getByRole("dialog"));
    expect(dossier.getByLabelText("Document type")).toHaveProperty("value", "datasheet");
    await user.upload(dossier.getByLabelText("Attach PDF"), new File(["%PDF-1.4\n%%EOF"], "sheet.pdf", { type: "application/pdf" }));
    expect(mocks.upload).not.toHaveBeenCalled();
    await user.click(dossier.getByRole("button", { name: "Save PDF in this record" }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    const uploadInput = mocks.upload.mock.calls[0][0];
    expect(uploadInput).toEqual(expect.objectContaining({ materialId: 12, documentType: "datasheet", filename: "sheet.pdf", data: expect.any(String) }));
    expect(screen.getByText(/Reading and saving the PDF/)).toBeTruthy();
    await act(async () => mocks.options.upload.onSuccess({ id: 33, filename: "sheet.pdf", url: "/api/storage/object/leed/materials/1/12/sheet.pdf" }, uploadInput));
    expect(dossier.getByText(/PDF saved. Use the action/)).toBeTruthy();
    expect(dossier.getByRole("link", { name: "Open / download original PDF" }).getAttribute("href")).toBe("/api/storage/object/leed/materials/1/12/sheet.pdf");
    const analyseButton = dossier.getByRole("button", { name: "Compare evidence with requirements" });
    fireEvent.click(analyseButton); fireEvent.click(analyseButton);
    expect(mocks.analyse).toHaveBeenCalledOnce();
    expect(mocks.analyse).toHaveBeenCalledWith({ documentId: 33, language: "en" });
    expect(screen.getByRole("button", { name: "Analyzing…" })).toHaveProperty("disabled", true);
    await act(async () => mocks.options.analyse.onSuccess({ review }, { documentId: 33, language: "en" }));
    expect(dossier.getByText("Documentary verdict: Insufficient evidence")).toBeTruthy();
    expect(dossier.getAllByText(/Outdated analysis/).length).toBeGreaterThan(0);
    expect(dossier.getAllByText("sheet.pdf · p. 4").length).toBeGreaterThan(0);
    expect(dossier.getAllByText("“Acme Mix C35 EPD-2026”").length).toBeGreaterThan(0);
    expect(dossier.getByText("Missing batch reference")).toBeTruthy();
    expect(mocks.invalidate).toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.review).not.toHaveBeenCalled();
  });

  it("requires actual product identity, creates only once, and automatically selects its returned ID after workspace refresh", async () => {
    const user = userEvent.setup();
    const view = render(createElement(LeedMaterialWorkbench, { ...props, materials: [] }));
    await user.click(screen.getByRole("button", { name: "Submit technical sheet" }));
    await user.selectOptions(within(screen.getByRole("region", { name: "Submit technical sheet / Verify material" })).getByLabelText("Building area"), "agua");
    await user.click(screen.getByRole("button", { name: "Create actual product record" }));
    const form = within(screen.getByRole("dialog"));
    expect(form.getByLabelText("Building area")).toHaveProperty("value", "agua");
    expect(form.getByLabelText("Exact product / model")).toHaveProperty("required", true);
    expect(form.getByLabelText("Manufacturer")).toHaveProperty("required", true);
    expect(form.getByLabelText("Inventory status")).toHaveProperty("value", "to_verify");
    await user.type(form.getByLabelText("Element / application"), "Washbasin tap");
    await user.type(form.getByLabelText("Exact product / model"), "Tap F1");
    await user.type(form.getByLabelText("Manufacturer"), "Supplier One");
    const save = form.getByRole("button", { name: "Save record" });
    fireEvent.click(save); fireEvent.click(save);
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ certificationId: 2, buildingArea: "agua", productName: "Tap F1", manufacturer: "Supplier One", recordStatus: "to_verify" }));
    await act(async () => mocks.options.create.onSuccess({ id: 77 }));
    expect(screen.getByText(/Loading the newly selected record/)).toBeTruthy();
    view.rerender(createElement(LeedMaterialWorkbench, { ...props, materials: [{ ...material, id: 77, buildingArea: "agua", elementName: "Washbasin tap", productName: "Tap F1", manufacturer: "Supplier One" }] }));
    expect(within(screen.getByRole("dialog")).getByLabelText("Attach PDF")).toBeTruthy();
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Washbasin tap" })).toBeTruthy();
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it("opens verify beside an existing file without creating or uploading another record", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialWorkbench, { ...props, documentsByMaterial: { 12: [document] } }));
    await user.click(screen.getByRole("button", { name: "Verify material" }));
    await user.selectOptions(screen.getByLabelText("Existing record — product / manufacturer"), "12");
    await user.click(screen.getByRole("button", { name: "Open documents and verify" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Compare evidence with requirements" }));
    expect(mocks.analyse).toHaveBeenCalledWith({ documentId: 33, language: "en" });
    expect(mocks.upload).not.toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled();
  });

  it("shows PDF-only limitations, rejects DOCX and reports upload errors without manufacturing a match", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(createElement(LeedMaterialEvidence, { material, certificationId: 2, documents: [], guides: [], language: "en", leedSystem: "LEED v4.1" }));
    await user.click(screen.getByText("PDF formats and limits"));
    expect(screen.getByText(/DOCX is not supported/)).toBeTruthy();
    expect(screen.getByText(/Without a document there is no documentary match/)).toBeTruthy();
    await user.upload(screen.getByLabelText("Attach PDF"), new File(["not PDF"], "sheet.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Select a valid PDF up to 12 MB.");
    await user.upload(screen.getByLabelText("Attach PDF"), new File(["%PDF-1.4\n%%EOF"], "sheet.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Save PDF in this record" }));
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledOnce());
    await act(async () => mocks.options.upload.onError({ message: "Access denied" }));
    expect(screen.getByRole("alert").textContent).toBe("Access denied");
    expect(screen.queryByRole("link", { name: "Open / download original PDF" })).toBeNull();
  });

  it("shows the persisted previous result after analysis failure, preserves PDF and allows retry", async () => {
    const user = userEvent.setup();
    render(createElement(LeedMaterialEvidence, { material, documents: [document], guides: [], language: "en", leedSystem: "LEED v4.1" }));
    await user.click(screen.getByRole("button", { name: "Compare evidence with requirements" }));
    await act(async () => mocks.options.analyse.onError({ message: "Searchable PDF required; OCR was not performed" }, { documentId: 33, language: "en" }));
    expect(screen.getByText(/Previous result preserved/)).toBeTruthy();
    expect(screen.getByText("Searchable PDF required; OCR was not performed")).toBeTruthy();
    expect(screen.getByText("Documentary verdict: Insufficient evidence")).toBeTruthy();
    expect(screen.getAllByText("sheet.pdf · p. 4").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Open / download original PDF" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Compare evidence with requirements" }));
    expect(mocks.analyse).toHaveBeenCalledTimes(2);
  });

  it("renders Portuguese entry and keeps local translations complete", () => {
    mocks.language = "pt";
    render(createElement(LeedMaterialWorkbench, props));
    expect(screen.getByRole("button", { name: "Submeter ficha técnica" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Verificar material" }).length).toBeGreaterThan(0);
    for (const pair of Object.values(submissionText)) { expect(pair.pt).toBeTruthy(); expect(pair.en).toBeTruthy(); }
  });
});

describe("documentary verdict safeguards", () => {
  it("never treats missing documents, uncited supports, incomplete product identity, generic guides or outdated versions as compatible", () => {
    expect(documentaryVerdict({}, material, "LEED v4.1")).toBe("insufficient");
    expect(validatedAnalysisChecks({ checks: [{ ...check, citations: [] }] })[0].status).toBe("insufficient");
    expect(documentaryVerdict(document, { ...material, productName: "" }, "LEED v4.1")).toBe("insufficient");
    expect(documentaryVerdict(document, material, "LEED v5")).toBe("insufficient");
    expect(documentaryVerdict({ ...document, analysisJson: JSON.stringify({ ...review, checks: [{ ...check, creditId: null, checkId: "epd-carbon:product-specificity" }] }) }, material, "LEED v4.1")).toBe("insufficient");
    expect(textFieldVerdict("Mix C35", "Mix C35", [])).toBe("insufficient");
  });
  it("maps saved verdicts explicitly and identifies actual product mismatches without awarding conformity", () => {
    expect(documentaryVerdict(document, material, "LEED v4.1")).toBe("compatible");
    expect(documentaryVerdict(document, { ...material, productName: "Mix C40" }, "LEED v4.1")).toBe("mismatch");
    expect(documentaryVerdict({ ...document, analysisJson: JSON.stringify({ ...review, checks: [{ ...check, status: "does_not_support" }] }) }, material, "LEED v4.1")).toBe("mismatch");
    expect(documentaryVerdict({ ...document, analysisJson: JSON.stringify({ ...review, checks: [{ ...check, status: "not_applicable", citations: [], rationale: "Product excluded by registered scope" }] }) }, material, "LEED v4.1")).toBe("outside");
  });
  it("separates identity and VOC declarations without inventing an EPD edition from analysis fields and shows precise saved pages", () => {
    const metadataJson = JSON.stringify({ vocContentGL: 0, emissionsTestReference: "Certificate E4", epdNumber: "EPD-2026" });
    render(createElement(LeedMaterialAnalysisMatrix, { document, material: { ...material, metadataJson }, guides: [], language: "en", leedSystem: "LEED v5" }));
    expect(screen.getByText(/saved analysis uses a different LEED version/)).toBeTruthy();
    expect(screen.queryByText("EPD edition / version")).toBeNull();
    expect(screen.getByText("Certificate E4")).toBeTruthy();
    expect(screen.getByText(/Recorded values are user declarations, not AI results/)).toBeTruthy();
    expect(screen.getAllByText("sheet.pdf · p. 4").length).toBeGreaterThan(0);
    expect(screen.getByText("Documentary verdict: Insufficient evidence")).toBeTruthy();
    expect(screen.getByText(/does not grant LEED approval or points/)).toBeTruthy();
  });
  it("links only safe same-origin authorized storage paths", () => {
    expect(privateDocumentUrl("leed/materials/1/12/sheet.pdf")).toBe("/api/storage/object/leed/materials/1/12/sheet.pdf");
    for (const value of ["https://evil.example/x.pdf", "../sheet.pdf", "leed/../sheet.pdf", null]) expect(privateDocumentUrl(value)).toBeUndefined();
  });
});
