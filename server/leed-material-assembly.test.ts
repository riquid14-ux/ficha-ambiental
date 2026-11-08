import { describe, expect, it } from "vitest";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";
import {
  LEED_MATERIAL_ASSEMBLY_MAX_LAYERS,
  leedMaterialAssemblySchema,
  moveLeedMaterialAssemblyLayer,
  type LeedMaterialAssembly,
  type LeedMaterialAssemblyLayer,
} from "../shared/leed-material-assembly";
import {
  createLeedMaterialInputSchema,
  updateLeedMaterialInputSchema,
  readLeedMaterialMetadata,
} from "../shared/leed-material-record";
import {
  materialAnalysisContext,
  isMaterialAnalysisCurrent,
} from "../shared/leed-as-built";
import {
  assertLeedMaterialConformEvidence,
  buildLeedExpectedChecks,
  buildLeedMaterialUpdate,
} from "./leed-material-analysis";
import type { LeedMaterial } from "../drizzle/schema";

const layers: LeedMaterialAssemblyLayer[] = [
  {
    id: "outer",
    role: "cladding",
    categoryId: "facade-panels",
    thicknessMM: 2.5,
    productName: "Panel A",
    manufacturer: "Actual manufacturer",
    productReference: "PA-2026",
    finish: "Anodizado",
    location: "Alçado norte",
    evidenceReference: "Ficha PA R2 p. 4",
    notes: "Revestimento exterior",
  },
  {
    id: "core",
    role: "insulation",
    categoryId: "insulation",
    thicknessMM: 140,
    weightKgM2: 8.3,
  },
  {
    id: "inner",
    role: "membrane",
    categoryId: "below-grade-waterproofing",
    notes: "Categoria de referência; adequação à aplicação por verificar",
  },
];
const assembly: LeedMaterialAssembly = {
  layers,
  notes: "Exterior para interior, desenho F-01 R2",
};
const version = "LEED v4.1 BD+C";
const requirement = {
  id: "composition",
  requirement: "Composição declarada no desenho aprovado",
  source: "Projeto F-01",
  revision: "R2",
  operator: "documentary" as const,
  value: null,
  unit: "",
};
const metadata = {
  assembly,
  identityConfirmed: true,
  asBuiltRequirements: [requirement],
};
const base = {
  id: 10,
  certificationId: 20,
  buildingArea: "fachada",
  elementName: "Fachada norte",
  productName: "Facade assembly A",
  manufacturer: "Facade supplier",
  recordStatus: "proposed",
  creditIdsJson: "[]",
  metadataJson: JSON.stringify(metadata),
  technicalStatus: "conform",
  assessorConclusion: "Old decision",
  assessorConfidence: 85,
} as LeedMaterial;
const analysis = {
  version,
  context: materialAnalysisContext(base, version, []),
  documentSummary: "Composition document",
  findings: [],
  evidenceAssessment: "insufficient_evidence",
  confidence: 50,
  humanReviewRequired: true,
  gaps: [],
  missingData: [],
  checks: [
    {
      checkId: "asbuilt:composition",
      creditId: null,
      requirement: requirement.requirement,
      status: "insufficient",
      rationale: "Verify actual component scope",
      citations: [],
      gaps: [],
    },
  ],
};
const document = {
  id: 30,
  materialId: 10,
  analysisStatus: "completed",
  analysisJson: JSON.stringify(analysis),
} as any;
const decision = {
  confirmed: true,
  documentIds: [30],
  evidenceReference: "Signed review R2",
};
const withAssembly = (value: LeedMaterialAssembly | undefined) => ({
  ...base,
  metadataJson: JSON.stringify({ ...metadata, assembly: value }),
});

function legacyStable(value: any): any {
  if (Array.isArray(value)) return value.map(legacyStable);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, legacyStable(value[key])])
    );
  return value ?? null;
}

describe("declared multilayer material assembly", () => {
  it("round-trips actual layers and explicit independent numbers through existing metadata JSON", () => {
    const input = {
      certificationId: 20,
      buildingArea: "fachada",
      elementName: "Fachada norte",
      metadata: { assembly },
    };
    const saved = createLeedMaterialInputSchema.parse(input);
    expect(
      readLeedMaterialMetadata(JSON.stringify(saved.metadata))?.assembly
    ).toEqual(assembly);
    expect(
      updateLeedMaterialInputSchema.parse({
        materialId: 10,
        metadata: { assembly },
      }).metadata?.assembly
    ).toEqual(assembly);
    expect(saved.metadata).not.toHaveProperty("gwpA1A3");
    expect(saved.metadata?.assembly?.layers[0]).not.toHaveProperty(
      "weightKgM2"
    );
  });
  it("keeps historical records without assembly valid and does not create layers from category labels", () => {
    expect(
      readLeedMaterialMetadata('{"procurementCategoryId":"facade-panels"}')
    ).toEqual({ procurementCategoryId: "facade-panels" });
    expect(
      createLeedMaterialInputSchema.safeParse({
        certificationId: 20,
        buildingArea: "fachada",
        elementName: "Old facade",
      }).success
    ).toBe(true);
    expect(
      leedMaterialAssemblySchema.parse({
        layers: [{ id: "x", role: "frame", categoryId: "facade-frames" }],
      }).layers[0]
    ).toEqual({ id: "x", role: "frame", categoryId: "facade-frames" });
  });
  it("accepts exactly 20 unique layers, an application limit not a LEED limit", () => {
    const many = Array.from(
      { length: LEED_MATERIAL_ASSEMBLY_MAX_LAYERS },
      (_, i) => ({ ...layers[0], id: `layer_${i}` })
    );
    expect(leedMaterialAssemblySchema.safeParse({ layers: many }).success).toBe(
      true
    );
    expect(
      leedMaterialAssemblySchema.safeParse({
        layers: [...many, { ...layers[0], id: "overflow" }],
      }).success
    ).toBe(false);
    expect(leedMaterialAssemblySchema.safeParse({ layers: [] }).success).toBe(
      false
    );
    expect(
      leedMaterialAssemblySchema.safeParse({ layers: [layers[0], layers[0]] })
        .success
    ).toBe(false);
  });
  it.each([0, -1, NaN, Infinity, "140", null])(
    "rejects invalid optional thickness/weight %s rather than coercing or converting",
    value => {
      for (const key of ["thicknessMM", "weightKgM2"])
        expect(
          leedMaterialAssemblySchema.safeParse({
            layers: [{ ...layers[0], [key]: value }],
          }).success
        ).toBe(false);
    }
  );
  it.each(["", "unknown-library-id", "insulation "])(
    "rejects category id %j outside the library",
    categoryId => {
      expect(
        leedMaterialAssemblySchema.safeParse({
          layers: [{ ...layers[0], categoryId }],
        }).success
      ).toBe(false);
    }
  );
  it("supports cladding, insulation, membrane, frames, glass and fixings selected from the real library", () => {
    for (const [role, categoryId] of [
      ["cladding", "facade-panels"],
      ["insulation", "insulation"],
      ["membrane", "roof-membrane"],
      ["frame", "facade-frames"],
      ["glazing", "glazing"],
      ["fixing", "anchors"],
    ]) {
      expect(LEED_MATERIAL_LIBRARY.some(item => item.id === categoryId)).toBe(
        true
      );
      expect(
        leedMaterialAssemblySchema.safeParse({
          layers: [{ id: "x", role, categoryId }],
        }).success
      ).toBe(true);
    }
  });
  it.each([
    "https://example.com/evidence.pdf",
    "http://example.com",
    "See https://example.com",
    "www.example.com",
    "data:text/html,hello",
    "javascript:alert(1)",
  ])("rejects free URL evidence reference %j", evidenceReference => {
    expect(
      leedMaterialAssemblySchema.safeParse({
        layers: [{ ...layers[0], evidenceReference }],
      }).success
    ).toBe(false);
  });
  it("rejects extra fields, invented compliance/EPD/U-value and malformed identifiers", () => {
    for (const key of [
      "uValue",
      "epdRequired",
      "compliant",
      "evidenceVerified",
      "layersUrl",
    ]) {
      expect(
        leedMaterialAssemblySchema.safeParse({ ...assembly, [key]: true })
          .success
      ).toBe(false);
      expect(
        leedMaterialAssemblySchema.safeParse({
          layers: [{ ...layers[0], [key]: true }],
        }).success
      ).toBe(false);
    }
    expect(
      leedMaterialAssemblySchema.safeParse({
        layers: [{ ...layers[0], id: "../x" }],
      }).success
    ).toBe(false);
    expect(
      leedMaterialAssemblySchema.safeParse({
        layers: [{ ...layers[0], role: "approved" }],
      }).success
    ).toBe(false);
  });
  it("rejects arbitrary project/certification/material/document links; documentary references are text metadata only", () => {
    for (const key of [
      "projectId",
      "certificationId",
      "materialId",
      "documentId",
      "documentIds",
      "fileKey",
      "sourceUrl",
    ]) {
      expect(
        leedMaterialAssemblySchema.safeParse({ ...assembly, [key]: 999 })
          .success
      ).toBe(false);
      expect(
        leedMaterialAssemblySchema.safeParse({
          layers: [{ ...layers[0], [key]: 999 }],
        }).success
      ).toBe(false);
    }
    expect(
      readLeedMaterialMetadata(JSON.stringify({ assembly }))?.assembly
        ?.layers[0].evidenceReference
    ).toBe("Ficha PA R2 p. 4");
  });
  it("moves layers without mutating identifiers, data or source order", () => {
    const moved = moveLeedMaterialAssemblyLayer(layers, 1, -1);
    expect(moved.map(layer => layer.id)).toEqual(["core", "outer", "inner"]);
    expect(moved[0]).toBe(layers[1]);
    expect(layers.map(layer => layer.id)).toEqual(["outer", "core", "inner"]);
    expect(moveLeedMaterialAssemblyLayer(layers, 0, -1)).toBe(layers);
    expect(moveLeedMaterialAssemblyLayer(layers, 2, 1)).toBe(layers);
  });
});

describe("assembly analysis and human-decision context", () => {
  it.each([
    "role",
    "categoryId",
    "thicknessMM",
    "weightKgM2",
    "productName",
    "manufacturer",
    "productReference",
    "finish",
    "location",
    "notes",
    "evidenceReference",
  ] as const)(
    "invalidates analyses and conformity evidence when layer %s changes",
    key => {
      const values = {
        role: "other",
        categoryId: "glazing",
        thicknessMM: 9,
        weightKgM2: 10,
        productName: "Other model",
        manufacturer: "Other manufacturer",
        productReference: "New ref",
        finish: "Painted",
        location: "East",
        notes: "Changed",
        evidenceReference: "Other document R3 p. 6",
      };
      const changed = withAssembly({
        ...assembly,
        layers: layers.map((layer, i) =>
          i === 0
            ? ({ ...layer, [key]: values[key] } as LeedMaterialAssemblyLayer)
            : layer
        ),
      });
      expect(isMaterialAnalysisCurrent(analysis, changed, version, [])).toBe(
        false
      );
      expect(() =>
        assertLeedMaterialConformEvidence(
          changed,
          [document],
          [],
          version,
          decision
        )
      ).toThrow(/desatualizada|stale/);
    }
  );
  it("invalidates for reordering, adding/removing layers, assembly notes and removing the assembly", () => {
    for (const changed of [
      undefined,
      { ...assembly, layers: [...layers].reverse() },
      { ...assembly, layers: [...layers, { ...layers[0], id: "new" }] },
      { ...assembly, layers: layers.slice(1) },
      { ...assembly, notes: "New drawing" },
    ]) {
      expect(
        isMaterialAnalysisCurrent(analysis, withAssembly(changed), version, [])
      ).toBe(false);
    }
  });
  it("remains current for equivalent JSON object key order, but never sorts layers", () => {
    const equivalent = {
      ...base,
      metadataJson: JSON.stringify({
        asBuiltRequirements: [requirement],
        identityConfirmed: true,
        assembly: {
          notes: assembly.notes,
          layers: layers.map(layer =>
            Object.fromEntries(Object.entries(layer).reverse())
          ),
        },
      }),
    };
    expect(isMaterialAnalysisCurrent(analysis, equivalent, version, [])).toBe(
      true
    );
    expect(
      materialAnalysisContext(
        { ...base, metadataJson: undefined, metadata },
        version,
        []
      )
    ).toEqual(materialAnalysisContext(base, version, []));
  });
  it("preserves the exact historical context shape for JSON records with no assembly", () => {
    const old = { ...base, metadataJson: '{"reference":"Doc R1"}' };
    const keys = [
      "id",
      "certificationId",
      "buildingArea",
      "elementName",
      "materialFamily",
      "productName",
      "manufacturer",
      "supplier",
      "recordStatus",
      "quantity",
      "quantityUnit",
      "sourceSystem",
      "sourceReferenceUrl",
    ];
    const expectedKey = JSON.stringify(
      legacyStable({
        ...Object.fromEntries(
          keys.map(key => [key, (old as any)[key] ?? null])
        ),
        metadata: { reference: "Doc R1" },
      })
    );
    expect(materialAnalysisContext(old, version, [])).toEqual({
      version,
      materialKey: expectedKey,
      requirementsKey: "[]",
    });
  });
  it("uses the existing backend update invalidation, not a new migration or auto approval", () => {
    const changed = {
      ...metadata,
      assembly: { ...assembly, notes: "Revision R3" },
    };
    const patch = buildLeedMaterialUpdate(
      base,
      { materialId: 10, metadata: changed },
      []
    );
    expect(patch).toMatchObject({
      metadataJson: JSON.stringify(changed),
      technicalStatus: "evidence_pending",
      assessorConclusion: null,
      assessorConfidence: null,
    });
    expect(base.assessorConclusion).toBe("Old decision");
  });
  it("creates no expected limits/checks/EPD eligibility from declared thickness, weight or documentary notes", () => {
    const noRequirements = {
      ...base,
      metadataJson: JSON.stringify({ assembly, identityConfirmed: true }),
    };
    expect(buildLeedExpectedChecks([], [], "pt", noRequirements)).toEqual([]);
    expect(() =>
      assertLeedMaterialConformEvidence(noRequirements, [], [], version, {
        ...decision,
        documentIds: [],
      })
    ).toThrow(/documentos|documents/);
  });
});
