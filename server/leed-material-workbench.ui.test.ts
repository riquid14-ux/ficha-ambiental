// @vitest-environment jsdom
import React, { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const mocks = vi.hoisted(() => ({
  language: "en",
  create: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  analyse: vi.fn(),
  review: vi.fn(),
  history: vi.fn(),
  invalidate: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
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
      elementRequirementsWorkspace: {
        useQuery: () => ({
          data: { revision: 0, confirmed: [], suggestions: [] },
          isLoading: false,
        }),
      },
      confirmElementRequirement: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
      removeElementRequirement: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
      createMaterial: {
        useMutation: () => ({ mutate: mocks.create, isPending: false }),
      },
      updateMaterial: {
        useMutation: () => ({ mutate: mocks.update, isPending: false }),
      },
      uploadMaterialDocument: {
        useMutation: () => ({ mutate: mocks.upload, isPending: false }),
      },
      analyseMaterialDocument: {
        useMutation: () => ({ mutate: mocks.analyse, isPending: false }),
      },
      reviewMaterial: {
        useMutation: () => ({ mutate: mocks.review, isPending: false }),
      },
      materialHistory: {
        useQuery: (input: unknown) => {
          mocks.history(input);
          return {
            data: [
              {
                id: 1,
                occurredAt: 1793781000000,
                actorId: 2,
                actorName: "Reviewer",
                eventType: "created",
                snapshotJson: "{}",
              },
            ],
            isLoading: false,
            refetch: vi.fn(),
          };
        },
      },
    },
  },
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { role: "admin" } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { materialAnalysisContext } from "../shared/leed-as-built";
import { LeedMaterialWorkbench } from "../client/src/components/leed/LeedMaterialWorkbench";
import { LeedMaterialRecordForm } from "../client/src/components/leed/LeedMaterialRecordForm";
import {
  LeedMaterialEvidence,
  validatedAnalysisChecks,
} from "../client/src/components/leed/LeedMaterialEvidence";
import {
  csvCell,
  csvRows,
  materialCreditIds,
  workbenchText,
} from "../client/src/components/leed/leed-material-workbench-text";
const materials = [
  {
    id: 12,
    buildingArea: "estrutura",
    elementName: "Concrete record",
    productName: "Mix C35",
    recordStatus: "proposed",
    technicalStatus: "evidence_pending",
    creditIdsJson: "[]",
  },
  {
    id: 13,
    buildingArea: "agua",
    elementName: "Fixture record",
    productName: "Tap F1",
    recordStatus: "installed",
    technicalStatus: "not_assessed",
    creditIdsJson: "[]",
    quantity: "0",
    quantityUnit: "units",
  },
  {
    id: 14,
    buildingArea: "custom-zone",
    elementName: "Custom material outside library",
    productName: "Unique item",
    recordStatus: "to_verify",
    technicalStatus: "not_assessed",
    creditIdsJson: "[]",
  },
];
beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.language = "en";
  vi.clearAllMocks();
});
afterEach(cleanup);
describe("LEED material workbench", () => {
  it("keeps reference examples separate from real inventory and searches records in every area", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialWorkbench, {
        certificationId: 2,
        leedSystem: "LEED v4.1",
        credits: [],
        materials,
        documentsByMaterial: {},
        activeArea: "estrutura",
        onAreaChange: vi.fn(),
      })
    );
    expect(
      screen
        .getByRole("button", { name: /Verify a material/ })
        .getAttribute("aria-pressed")
    ).toBe("true");
    await user.click(screen.getByRole("button", { name: "Reference library" }));
    expect(screen.getByText("Reference library — not inventory")).toBeTruthy();
    expect(mocks.history).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: /Dossiers and used materials/ })
    );
    expect(screen.getByText("Concrete record")).toBeTruthy();
    expect(screen.getByText("Fixture record")).toBeTruthy();
    expect(screen.getByText("Custom material outside library")).toBeTruthy();
    await user.type(
      screen.getByRole("searchbox", { name: /Search element/ }),
      "Unique"
    );
    expect(screen.queryByText("Concrete record")).toBeNull();
    expect(screen.getByText("Custom material outside library")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open record" }));
    expect(mocks.history).toHaveBeenCalledWith({ materialId: 14 });
    expect(
      within(screen.getByRole("dialog")).getByText("Reviewer")
    ).toBeTruthy();
  });
  it("edits an existing record rather than creating one and preserves a verified zero GWP", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialRecordForm, {
        certificationId: 2,
        activeArea: "estrutura",
        material: {
          ...materials[0],
          metadataJson: JSON.stringify({
            gwpA1A3: 0,
            declaredUnit: "1 m3",
            epdSourceUrl: "https://example.org/epd",
            verificationNote: "Verified source page 4",
          }),
        },
        credits: [],
        language: "en",
        onClose: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    const product = screen.getByLabelText("Exact product / model");
    await user.clear(product);
    await user.type(product, "Mix C40");
    await user.click(screen.getByRole("button", { name: "Save record" }));
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 12,
        productName: "Mix C40",
        metadata: expect.objectContaining({ gwpA1A3: 0, declaredUnit: "1 m3" }),
      })
    );
  });
  it("stores declared negative GWP and VOC content separately from emissions references", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialRecordForm, {
        certificationId: 2,
        activeArea: "estrutura",
        material: {
          ...materials[0],
          metadataJson: JSON.stringify({
            gwpA1A3: -42,
            declaredUnit: "1 kg",
            epdSourceUrl: "https://example.org/epd",
            verificationNote: "Verified biogenic indicator page 4",
            gwpIndicator: "GWP-total",
          }),
        },
        credits: [],
        language: "en",
        onClose: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    await user.type(screen.getByLabelText("Declared VOC content (g/L)"), "0");
    await user.type(
      screen.getByLabelText("VOC product category / application"),
      "Interior coating"
    );
    await user.type(
      screen.getByLabelText("Emissions test / certificate reference"),
      "Certificate E4"
    );
    await user.click(screen.getByRole("button", { name: "Save record" }));
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 12,
        metadata: expect.objectContaining({
          gwpA1A3: -42,
          vocContentGL: 0,
          emissionsTestReference: "Certificate E4",
        }),
      })
    );
  });
  it("requires explicit decision, note, reference and human confirmation even after AI supports a requirement", async () => {
    const user = userEvent.setup();
    const actualMaterial = {
      ...materials[0],
      manufacturer: "Acme",
      certificationId: 2,
      creditIdsJson: "[1]",
      metadataJson: JSON.stringify({ identityConfirmed: true }),
      requirementsSnapshot: JSON.stringify([
        { creditId: 1, requirements: "Exact product declaration" },
      ]),
    };
    const doc = {
      id: 33,
      filename: "epd.pdf",
      fileKey: "leed/materials/epd.pdf",
      documentType: "epd",
      analysisStatus: "completed",
      analysisJson: JSON.stringify({
        context: materialAnalysisContext(actualMaterial, "LEED v4.1"),
        documentSummary: "Source claim only",
        version: "LEED v4.1",
        gaps: ["Batch missing"],
        checks: [
          {
            checkId: "credit:1:1",
            creditId: 1,
            requirement: "Exact product declaration",
            status: "supports",
            rationale: "Exact model shown",
            citations: [{ page: 4, quote: "Mix C35" }],
            gaps: [],
          },
        ],
      }),
    };
    render(
      createElement(LeedMaterialEvidence, {
        material: actualMaterial,
        documents: [doc],
        guides: [],
        language: "en",
        leedSystem: "LEED v4.1",
      })
    );
    expect(screen.getByText("AI: supporting evidence — verify")).toBeTruthy();
    expect(screen.getByText("epd.pdf · p. 4")).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Record human decision",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    await user.selectOptions(
      screen.getByLabelText("Technical status"),
      "conform"
    );
    await user.type(
      screen.getByLabelText(/Human conclusion/),
      "Verified exact product and version"
    );
    await user.type(
      screen.getByLabelText("Decision document / page / reference"),
      "epd.pdf page 4"
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Record human decision",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    await user.click(
      screen.getByRole("checkbox", { name: /epd.pdf.*Current analysis/ })
    );
    expect(
      screen.getByRole("button", { name: "Record human decision" })
    ).toHaveProperty("disabled", true);
    await user.click(
      screen.getByRole("checkbox", { name: /I verified the source/ })
    );
    await user.click(
      screen.getByRole("button", { name: "Record human decision" })
    );
    expect(mocks.review).toHaveBeenCalledWith(
      expect.objectContaining({
        materialId: 12,
        technicalStatus: "conform",
        documentIds: [33],
        evidenceReference: "epd.pdf page 4",
        confirmed: true,
        conclusion: expect.stringContaining("epd.pdf page 4"),
      })
    );
  });
  it("uploads a selected EPD type instead of assuming datasheet and requests the active analysis language", async () => {
    const user = userEvent.setup();
    render(
      createElement(LeedMaterialEvidence, {
        material: { ...materials[0], manufacturer: "Acme" },
        certificationId: 2,
        documents: [
          {
            id: 33,
            filename: "epd.pdf",
            fileKey: "leed/epd.pdf",
            documentType: "epd",
            analysisStatus: "not_requested",
          },
        ],
        guides: [],
        language: "en",
      })
    );
    await user.selectOptions(screen.getByLabelText("Document type"), "epd");
    await user.upload(
      screen.getByLabelText("Attach PDF"),
      new File(["%PDF-1.4\n%%EOF"], "new-epd.pdf", { type: "application/pdf" })
    );
    expect(mocks.upload).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Save PDF in this record" })
    );
    await waitFor(() =>
      expect(mocks.upload).toHaveBeenCalledWith(
        expect.objectContaining({
          materialId: 12,
          documentType: "epd",
          filename: "new-epd.pdf",
        })
      )
    );
    await user.click(
      screen.getByRole("button", { name: "Compare evidence with requirements" })
    );
    expect(mocks.analyse).toHaveBeenCalledWith({
      documentId: 33,
      language: "en",
    });
  });
  it("uses Portuguese local labels and starts seeds as to_verify without saving automatically", () => {
    mocks.language = "pt";
    const onSeedConsumed = vi.fn();
    render(
      createElement(LeedMaterialWorkbench, {
        certificationId: 2,
        leedSystem: "LEED v4.1",
        credits: [],
        materials: [],
        documentsByMaterial: {},
        activeArea: "estrutura",
        onAreaChange: vi.fn(),
        seedTemplate: {
          id: "concrete",
          area: "estrutura",
          elementName: "Betão estrutural",
          materialFamily: "Betão pronto",
          description: "",
          evidence: "",
          leedFocus: "",
        },
        onSeedConsumed,
      })
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      (screen.getByLabelText("2 · Elemento a verificar") as HTMLSelectElement)
        .value
    ).toBe("concrete");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(onSeedConsumed).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: /Criar produto e anexar ficha/ })
    ).toBeTruthy();
    expect(screen.getByLabelText("Ficha técnica privada (PDF)")).toBeTruthy();
  });
});
describe("inventory export and contract guards", () => {
  it("quotes values safely and neutralizes spreadsheet formulas without dropping zero", () => {
    expect(csvCell(0)).toBe('"0"');
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
    for (const value of ["=SUM(A1)", " +cmd", "-2+3", "@SUM(A1)", "\t=cmd"])
      expect(csvCell(value)).toMatch(/^"'/);
    expect(csvRows([[0, null]])).toBe('\uFEFF"0",""\r\n');
  });
  it("ignores malformed records/checks and has complete local language pairs", () => {
    expect(materialCreditIds({ creditIdsJson: "broken" })).toEqual([]);
    expect(
      validatedAnalysisChecks({ checks: [{ status: "conform" }] })
    ).toEqual([]);
    for (const value of Object.values(workbenchText)) {
      expect(value.pt.length).toBeGreaterThan(0);
      expect(value.en.length).toBeGreaterThan(0);
    }
  });
});
