// @vitest-environment jsdom
import React, { createElement } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  upload: vi.fn(),
  analyse: vi.fn(),
  update: vi.fn(),
  invalidate: vi.fn(),
  options: {} as Record<string, any>,
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      leed: {
        workspace: { invalidate: mocks.invalidate },
        materialHistory: { invalidate: mocks.invalidate },
      },
    }),
    leed: {
      createMaterial: {
        useMutation: (options?: unknown) => {
          mocks.options.create = options;
          return {
            mutate: mocks.create,
            mutateAsync: mocks.create,
            isPending: false,
          };
        },
      },
      uploadMaterialDocument: {
        useMutation: () => ({ mutateAsync: mocks.upload, isPending: false }),
      },
      analyseMaterialDocument: {
        useMutation: () => ({ mutateAsync: mocks.analyse, isPending: false }),
      },
      updateMaterial: {
        useMutation: (options?: unknown) => {
          mocks.options.update = options;
          return { mutate: mocks.update, isPending: false };
        },
      },
      reviewMaterial: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
      materialHistory: {
        useQuery: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
      },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { LeedMaterialProcurement } from "../client/src/components/leed/LeedMaterialProcurement";
import { LeedMaterialExtractionConfirmation } from "../client/src/components/leed/LeedMaterialExtractionConfirmation";
import { LeedMaterialRecordForm } from "../client/src/components/leed/LeedMaterialRecordForm";
import { materialAnalysisContext } from "../shared/leed-as-built";
import {
  procurementDocumentLabel,
  procurementText,
} from "../client/src/components/leed/leed-material-procurement-text";
import { documentaryVerdict } from "../client/src/components/leed/leed-material-analysis-view";
import { LeedMaterialAnalysisMatrix } from "../client/src/components/leed/LeedMaterialAnalysisMatrix";
import { LeedMaterialEvidence } from "../client/src/components/leed/LeedMaterialEvidence";
const version = "LEED v4.1 BD+C: Data Centers";
const credit = {
  id: 3,
  certificationId: 2,
  itemCode: "MRc2",
  title: "Environmental Product Declarations",
  requirements: "Supply the exact verified product EPD",
};
const material = {
  id: 11,
  certificationId: 2,
  buildingArea: "estrutura",
  elementName: "Concrete category",
  materialFamily: "Concrete",
  productName: null,
  manufacturer: null,
  recordStatus: "to_verify",
  creditIdsJson: "[3]",
  metadataJson: JSON.stringify({
    procurementCategoryId: "concrete",
    identityConfirmed: false,
  }),
};
const citation = { page: 1, quote: "Maker Alpha Mix C35 Rev 2" };
const literal = (value: string | null) => ({
  value,
  citations: value ? [citation] : [],
});
const analysis = {
  version,
  context: materialAnalysisContext(material, version, [credit]),
  materialExtraction: {
    productName: literal("Mix C35"),
    manufacturer: literal("Maker Alpha"),
    productGrade: literal("C35"),
    reference: literal(null),
    documentRevision: literal("Rev 2"),
  },
};
const document = {
  id: 31,
  filename: "private.pdf",
  fileKey: "leed/materials/1/11/private.pdf",
  analysisStatus: "completed",
  analysisJson: JSON.stringify(analysis),
};
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  mocks.options = {};
  mocks.create.mockResolvedValue({ id: 11 });
  mocks.upload.mockResolvedValue({ id: 31 });
  mocks.analyse.mockResolvedValue({ review: analysis });
});
afterEach(cleanup);
describe("procurement category plus private PDF", () => {
  it.each(["pt", "en"] as const)(
    "progresses category to PDF to scan/review with closed details in %s",
    async language => {
      const user = userEvent.setup();
      render(
        createElement(LeedMaterialProcurement, {
          certificationId: 2,
          version,
          credits: [credit],
          language,
          onOpen: vi.fn(),
        })
      );
      const p = (key: keyof typeof procurementText) =>
        procurementText[key][language];
      expect(screen.queryByLabelText(p("file"))).toBeNull();
      expect(screen.queryByRole("button", { name: p("start") })).toBeNull();
      await user.selectOptions(
        screen.getByLabelText(p("category")),
        "concrete"
      );
      expect(screen.getByLabelText(p("file"))).toBeTruthy();
      expect(screen.queryByLabelText(p("consent"))).toBeNull();
      expect(screen.getByText(p("library")).closest("details")?.open).toBe(
        false
      );
      expect(
        screen.getByText(new RegExp(p("viewRequirements"))).closest("details")
          ?.open
      ).toBe(false);
      await user.upload(
        screen.getByLabelText(p("file")),
        new File(["%PDF-1.4"], "supplier.pdf", { type: "application/pdf" })
      );
      expect(screen.getByRole("button", { name: p("start") })).toHaveProperty(
        "disabled",
        true
      );
      await user.click(screen.getByLabelText(p("consent")));
      expect(screen.getByRole("button", { name: p("start") })).toHaveProperty(
        "disabled",
        false
      );
      await user.selectOptions(screen.getByLabelText(p("category")), "evse");
      expect(screen.queryByLabelText(p("consent"))).toBeNull();
      expect(screen.getByLabelText(p("file"))).toHaveProperty("value", "");
      expect(mocks.create).not.toHaveBeenCalled();
    }
  );
  it("EVSE never renders water/lighting/bicycle credits and separates closed optional material context", async () => {
    const user = userEvent.setup();
    const scorecard = [
      {
        id: 6,
        certificationId: 2,
        title: "Electric Vehicles",
        requirements: "Install EVSE for parking spaces",
      },
      ...[
        "Indoor Water Use Reduction",
        "Outdoor Water Use Reduction",
        "Interior Lighting",
        "Light Pollution Reduction",
        "Heat Island Reduction",
        "Bicycle Facilities",
        "Environmental Product Declarations",
      ].map((title, i) => ({
        id: 10 + i,
        certificationId: 2,
        title,
        requirements: `Requirement ${i}`,
      })),
    ];
    render(
      createElement(LeedMaterialProcurement, {
        certificationId: 2,
        version,
        credits: scorecard,
        language: "en",
        onOpen: vi.fn(),
      })
    );
    await user.selectOptions(
      screen.getByLabelText("Material category"),
      "evse"
    );
    expect(screen.getAllByText("Electric Vehicles").length).toBeGreaterThan(0);
    for (const title of scorecard.slice(1).map(row => row.title))
      expect(screen.queryByText(title)).toBeNull();
    expect(
      screen.getByText(procurementText.contextual.en).closest("details")?.open
    ).toBe(false);
    expect(
      screen.getByText(procurementText.library.en).closest("details")?.open
    ).toBe(false);
    expect(screen.queryByText(/Size and locate bicycle storage/)).toBeNull();
  });
  it("old wrong-category links remain explicit historical gaps and cannot inflate current matrix support", () => {
    const evCredit = {
      id: 6,
      certificationId: 2,
      title: "Electric Vehicles",
      requirements: "Install EVSE for parking spaces",
    };
    const water = {
      id: 7,
      certificationId: 2,
      title: "Indoor Water Use Reduction",
      requirements: "Water requirement",
    };
    const evse = {
      ...material,
      buildingArea: "exterior",
      elementName: "EVSE",
      creditIdsJson: "[6,7]",
      metadataJson: '{"procurementCategoryId":"evse"}',
    };
    const result = {
      version,
      context: materialAnalysisContext(evse, version, [evCredit, water]),
      checks: [evCredit, water].map(row => ({
        checkId: `credit:${row.id}:1`,
        creditId: row.id,
        requirement: row.requirements,
        status: "supports",
        rationale: "Supplier claim",
        citations: [citation],
        gaps: [],
      })),
    };
    render(
      createElement(LeedMaterialAnalysisMatrix, {
        document: { ...document, analysisJson: JSON.stringify(result) },
        material: evse,
        guides: [],
        language: "en",
        leedSystem: version,
        credits: [evCredit, water],
      })
    );
    const summary = within(
      screen.getByRole("region", { name: "Documentary summary" })
    );
    expect(
      summary.getByText("supported").previousElementSibling?.textContent
    ).toBe("0");
    expect(summary.getByText("gaps").previousElementSibling?.textContent).toBe(
      "1"
    );
    expect(
      screen
        .getByText(/Previous links outside current applicability/)
        .closest("details")?.open
    ).toBe(false);
    expect(
      screen.getByText(/Reference guide · separate/).closest("details")?.open
    ).toBe(false);
    expect(
      screen.getByText("Water requirement").closest(".lab-archived")
    ).toBeTruthy();
    expect(evse.creditIdsJson).toBe("[6,7]");
  });
  it("editing a procurement dossier starts optional forms closed without deleting identity or quantities", () => {
    const existing = {
      ...material,
      productName: "Mix C35",
      manufacturer: "Maker Alpha",
      metadataJson: JSON.stringify({
        procurementCategoryId: "concrete",
        identityConfirmed: true,
        usedQuantities: { weight: 2.5, weightUnit: "t", areaM2: 22 },
        location: "Level 1 slab",
      }),
    };
    render(
      createElement(LeedMaterialRecordForm, {
        certificationId: 2,
        leedSystem: version,
        activeArea: "estrutura",
        material: existing,
        credits: [credit],
        language: "en",
        onClose: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    expect(screen.getByLabelText("Exact product / model")).toHaveProperty(
      "value",
      "Mix C35"
    );
    expect(screen.queryByLabelText("Weight used")).toBeNull();
    for (const details of screen
      .getByRole("dialog")
      .querySelectorAll("details"))
      expect(details.open).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("opening a saved procurement material keeps identity, matrix and human decision details closed until requested", async () => {
    const user = userEvent.setup();
    const view = render(
      createElement(LeedMaterialEvidence, {
        material,
        documents: [document],
        guides: [],
        language: "en",
        leedSystem: version,
        certificationId: 2,
        credits: [credit],
      })
    );
    for (const details of view.container.querySelectorAll("details"))
      expect(details.open).toBe(false);
    const identity = screen.getByText("Review and confirm extracted identity");
    expect(identity.closest("details")?.open).toBe(false);
    await user.click(identity);
    expect(identity.closest("details")?.open).toBe(true);
    expect(
      screen.getByRole("button", { name: "Save confirmed identity" })
    ).toHaveProperty("disabled", true);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.analyse).not.toHaveBeenCalled();
  });
  it("shows internal/current requirements and saves a category-only pending dossier before upload/analysis, once", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      createElement(LeedMaterialProcurement, {
        certificationId: 2,
        version,
        credits: [credit],
        language: "en",
        onOpen,
      })
    );
    await user.selectOptions(
      screen.getByLabelText("Material category"),
      "concrete"
    );
    expect(
      screen.getByText(/Internal library.*not installed material/)
    ).toBeTruthy();
    expect(
      screen
        .getByText(/Internal library.*not installed material/)
        .closest("details")?.open
    ).toBe(false);
    await user.click(screen.getByText(/View registered requirements/));
    await user.click(
      screen.getByText("MRc2 Environmental Product Declarations", {
        selector: "summary",
      })
    );
    expect(screen.getAllByText(credit.requirements).length).toBeGreaterThan(0);
    await user.upload(
      screen.getByLabelText("Private technical sheet (PDF)"),
      new File(["%PDF-1.4\n%%EOF"], "private.pdf", { type: "application/pdf" })
    );
    expect(mocks.create).not.toHaveBeenCalled();
    await user.click(screen.getByLabelText(/I confirm the destination/));
    const save = screen.getByRole("button", {
      name: "Save sheet and extract for confirmation",
    });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(11));
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        productName: null,
        manufacturer: null,
        recordStatus: "to_verify",
        creditIds: [3],
        metadata: {
          procurementCategoryId: "concrete",
          identityConfirmed: false,
        },
      })
    );
    expect(mocks.upload).toHaveBeenCalledWith(
      expect.objectContaining({ materialId: 11, filename: "private.pdf" })
    );
    expect(mocks.analyse).toHaveBeenCalledWith({
      documentId: 31,
      language: "en",
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.invalidate).toHaveBeenCalled();
  });
  it("preserves saved dossier and exposes manual continuation on Azure inactive, without repeated creation", async () => {
    const user = userEvent.setup();
    mocks.analyse.mockRejectedValue(
      new Error("AI analysis is not enabled in this environment.")
    );
    render(
      createElement(LeedMaterialProcurement, {
        certificationId: 2,
        version,
        credits: [],
        language: "en",
        onOpen: vi.fn(),
      })
    );
    await user.selectOptions(
      screen.getByLabelText("Material category"),
      "concrete"
    );
    expect(
      screen.getByText(/No concrete applicable requirement identified/)
    ).toBeTruthy();
    await user.upload(
      screen.getByLabelText("Private technical sheet (PDF)"),
      new File(["%PDF-1.4\n%%EOF"], "private.pdf", { type: "application/pdf" })
    );
    await user.click(screen.getByLabelText(/I confirm the destination/));
    await user.click(
      screen.getByRole("button", {
        name: "Save sheet and extract for confirmation",
      })
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("not enabled")
    );
    expect(
      screen.getByRole("button", {
        name: "Open saved dossier / continue manually",
      })
    ).toHaveProperty("disabled", false);
    expect(
      screen.getByRole("button", {
        name: "Save sheet and extract for confirmation",
      })
    ).toHaveProperty("disabled", true);
    expect(mocks.create).toHaveBeenCalledOnce();
  });
  it("blocks unsupported version and rejects DOCX without API calls", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(
      createElement(LeedMaterialProcurement, {
        certificationId: 2,
        version: "LEED v5",
        credits: [credit],
        language: "en",
        onOpen: vi.fn(),
      })
    );
    await user.selectOptions(
      screen.getByLabelText("Material category"),
      "concrete"
    );
    expect(screen.getByText(/no verified coverage/)).toBeTruthy();
    await user.upload(
      screen.getByLabelText("Private technical sheet (PDF)"),
      new File(["x"], "file.docx")
    );
    expect(screen.getByRole("alert").textContent).toContain("valid PDF");
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
describe("human literal extraction confirmation", () => {
  it("keeps data unapplied until explicitly confirmed and sends only audited material update", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialExtractionConfirmation, {
        document,
        material,
        version,
        credits: [credit],
        language: "en",
      })
    );
    expect(screen.getByLabelText("Exact product / model")).toHaveProperty(
      "value",
      "Mix C35"
    );
    expect(screen.getAllByText("“Maker Alpha Mix C35 Rev 2”").length).toBe(4);
    expect(
      screen.getByRole("button", { name: "Save confirmed identity" })
    ).toHaveProperty("disabled", true);
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(screen.getByLabelText(/I checked this dossier/));
    const save = screen.getByRole("button", {
      name: "Save confirmed identity",
    });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(mocks.update).toHaveBeenCalledWith({
      materialId: 11,
      productName: "Mix C35",
      manufacturer: "Maker Alpha",
      metadata: {
        procurementCategoryId: "concrete",
        identityConfirmed: true,
        productGrade: "C35",
        documentRevision: "Rev 2",
      },
    });
    await act(async () => mocks.options.update.onSuccess());
    expect(mocks.invalidate).toHaveBeenCalled();
  });
  it("does not allow stale extraction to overwrite identity", () => {
    render(
      createElement(LeedMaterialExtractionConfirmation, {
        document,
        material: { ...material, manufacturer: "Changed" },
        version,
        credits: [credit],
        language: "en",
      })
    );
    expect(
      screen.queryByRole("button", { name: "Save confirmed identity" })
    ).toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("compares plain datasheet identity without requiring an EPD and detects product conflicts", () => {
    const reviewed = {
      ...document,
      analysisJson: JSON.stringify({
        ...analysis,
        checks: [
          {
            checkId: "credit:3:1",
            creditId: 3,
            requirement: credit.requirements,
            status: "supports",
            rationale: "Matched literal data",
            citations: [citation],
            gaps: [],
          },
        ],
      }),
    };
    expect(
      documentaryVerdict(
        reviewed,
        { ...material, productName: "Mix C35", manufacturer: "Maker Alpha" },
        version
      )
    ).toBe("compatible");
    expect(
      documentaryVerdict(
        reviewed,
        { ...material, productName: "Mix C50", manufacturer: "Maker Alpha" },
        version
      )
    ).toBe("mismatch");
  });
});
describe("used material declaration", () => {
  it("saves kg/t and m² with actual destination and confirmations, not invented as-built rules", async () => {
    const user = userEvent.setup();
    const actual = {
      ...material,
      productName: "Mix C35",
      manufacturer: "Maker Alpha",
      metadataJson: JSON.stringify({
        procurementCategoryId: "concrete",
        identityConfirmed: true,
        location: "Level 1 slab",
        installationDate: "2026-11-01",
        installationReference: "ASB-12",
        installationResponsible: "Site reviewer",
      }),
    };
    render(
      createElement(LeedMaterialRecordForm, {
        certificationId: 2,
        leedSystem: version,
        saveUsed: true,
        activeArea: "estrutura",
        material: actual,
        credits: [credit],
        language: "en",
        onClose: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    const form = within(screen.getByRole("dialog"));
    expect(
      form
        .getByText(/Project-specific specifications.*optional/)
        .closest("details")?.open
    ).toBe(false);
    await user.click(form.getByRole("button", { name: "Save record" }));
    expect(mocks.update).not.toHaveBeenCalled();
    await user.type(form.getByLabelText("Weight used"), "2.5");
    await user.selectOptions(form.getByLabelText("Weight unit"), "t");
    await user.type(form.getByLabelText("Area used (m²)"), "22");
    await user.click(form.getByLabelText(/I confirm these quantities/));
    await user.click(form.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        recordStatus: "installed",
        quantity: "2.5",
        quantityUnit: "t",
        metadata: expect.objectContaining({
          usedQuantities: { weight: 2.5, weightUnit: "t", areaM2: 22 },
          usedConfirmed: true,
          asBuiltRequirements: [],
        }),
      })
    );
  });
  it("has complete PT-European/English local copy", () => {
    for (const pair of Object.values(procurementText)) {
      expect(pair.pt).toBeTruthy();
      expect(pair.en).toBeTruthy();
    }
  });
  it("displays only the selected document-label language, leaving technical units intact", () => {
    expect(
      procurementDocumentLabel("Ficha técnica / Technical datasheet", "en")
    ).toBe("Technical datasheet");
    expect(
      procurementDocumentLabel("Ficha técnica / Technical datasheet", "pt")
    ).toBe("Ficha técnica");
    expect(procurementDocumentLabel("Datasheet e quantidade kg/m³", "pt")).toBe(
      "Ficha técnica e quantidade kg/m³"
    );
  });
});
