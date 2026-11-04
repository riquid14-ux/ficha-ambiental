import { describe, expect, it } from "vitest";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { requirementIsVerified } from "../shared/standards-progress";
import {
  standardsReuseLinks,
  standardsReuseOffers,
  type StandardsReuseLink,
  type StandardsReuseOffer,
} from "../shared/standards-reuse";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardFamily,
  StandardRequirement,
} from "../shared/standards-types";

const NOW = 1_800_000_000_000;
const quality = STANDARD_CATALOG.find(item => item.id === "iso-9001")!;
const environment = STANDARD_CATALOG.find(item => item.id === "iso-14001")!;
const originalCatalog = [quality, environment];
const explicitFamilies: StandardFamily[] = [
  "context",
  "leadership",
  "risk",
  "objectives",
  "competence",
  "document-control",
  "technical-design",
  "procurement",
  "operational-control",
  "monitoring",
  "audit",
  "management-review",
  "improvement",
];

function requirement(standard: StandardDefinition, family: StandardFamily) {
  return standard.requirements.find(item => item.familyKey === family)!;
}
const target = requirement(quality, "context");
const source = requirement(environment, "context");

function assessment(
  overrides: Partial<StandardAssessment> = {},
  standard = environment,
  req = requirement(standard, "context")
): StandardAssessment {
  return {
    projectId: null,
    scopeKey: "corporate",
    standardId: standard.id,
    requirementId: req.id,
    status: "verified",
    checkedEvidenceJson: JSON.stringify(req.evidence.map((_, index) => index)),
    evidenceIdsJson: "[10]",
    notes: "Independent source review with an adequate conclusion.",
    gap: null,
    responsible: "Source reviewer",
    dueAt: null,
    justification: null,
    reviewedBy: 7,
    reviewedAt: NOW - 1000,
    ...overrides,
  };
}
function document(overrides: Partial<StandardEvidence> = {}): StandardEvidence {
  return {
    id: 10,
    projectId: null,
    scopeKey: "corporate",
    title: "Corporate scope map already submitted for ISO 14001",
    familyKey: "context",
    sourceUrl: "https://example.org/scope-map.pdf",
    sourceSystem: "SharePoint",
    version: "2",
    owner: "Corporate reviewer",
    validUntil: null,
    createdBy: 7,
    ...overrides,
  };
}
function offers(rows = [assessment()], docs = [document()]) {
  return standardsReuseOffers(
    originalCatalog,
    quality.id,
    target,
    rows,
    docs,
    NOW
  );
}
function freezeDeep<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

// Compile-time guards keep the exact public signatures consumable by either UI.
const linkContract: (
  catalog: StandardDefinition[],
  targetStandardId: string,
  targetRequirement: StandardRequirement
) => StandardsReuseLink[] = standardsReuseLinks;
const offerContract: (
  catalog: StandardDefinition[],
  targetStandardId: string,
  targetRequirement: StandardRequirement,
  assessments: StandardAssessment[],
  evidence: StandardEvidence[],
  now?: number
) => StandardsReuseOffer[] = standardsReuseOffers;

describe("standardsReuseLinks: original guidance, not normative equivalence", () => {
  it("exports the exact contracts and returns the source and target checkpoints", () => {
    const [link] = linkContract(originalCatalog, quality.id, target);
    expect(Object.keys(link).sort()).toEqual(
      [
        "sourceStandard",
        "sourceRequirement",
        "targetStandard",
        "targetRequirement",
        "commonBasis",
        "targetAdditions",
        "explicit",
      ].sort()
    );
    expect(link.sourceStandard).toBe(environment);
    expect(link.sourceRequirement).toBe(source);
    expect(link.targetStandard).toBe(quality);
    expect(link.targetRequirement).toBe(target);
    const [offer] = offerContract(
      originalCatalog,
      quality.id,
      target,
      [assessment()],
      [document()],
      NOW
    );
    expect(Object.keys(offer).sort()).toEqual(
      [
        "link",
        "assessment",
        "documents",
        "unavailableIds",
        "sourceVerified",
      ].sort()
    );
  });

  it.each(explicitFamilies)(
    "explains both directions for the original %s pair",
    family => {
      const [toQuality] = standardsReuseLinks(
        originalCatalog,
        quality.id,
        requirement(quality, family)
      );
      const [toEnvironment] = standardsReuseLinks(
        originalCatalog,
        environment.id,
        requirement(environment, family)
      );
      expect(toQuality.explicit).toBe(true);
      expect(toEnvironment.explicit).toBe(true);
      expect(toQuality.commonBasis).toEqual(toEnvironment.commonBasis);
      expect(toQuality.targetAdditions).not.toEqual(
        toEnvironment.targetAdditions
      );
      for (const link of [toQuality, toEnvironment]) {
        for (const language of ["pt", "en"] as const) {
          expect(link.commonBasis[language].length).toBeGreaterThan(150);
          expect(link.targetAdditions[language].length).toBeGreaterThan(150);
        }
      }
    }
  );

  it.each([
    {
      family: "context" as const,
      destination: quality,
      pt: [/mapa/i, /partes interessadas/i, /interfaces/i],
      extraPt: [/cliente/i, /contrat/i, /serviços/i, /SGQ/],
      en: [/map/i, /interested.part/i, /interface/i],
      extraEn: [/customer/i, /contract/i, /services/i, /QMS/],
    },
    {
      family: "context" as const,
      destination: environment,
      pt: [/limites/i, /partes interessadas/i, /âmbito/i],
      extraPt: [/energia/i, /água/i, /clima/i, /licenças/i, /SGA/],
      en: [/boundar/i, /interested.part/i, /scope/i],
      extraEn: [/energy/i, /water/i, /climate/i, /permit/i, /EMS/],
    },
    {
      family: "competence" as const,
      destination: quality,
      pt: [/matriz/i, /formação/i, /avaliação/i, /validade/i],
      extraPt: [
        /testes/i,
        /comissionamento/i,
        /avaliação prática/i,
        /recursos/i,
      ],
      en: [/matrix/i, /training/i, /assessment/i, /validity/i],
      extraEn: [
        /testing/i,
        /commissioning/i,
        /practical assessment/i,
        /resources/i,
      ],
    },
    {
      family: "competence" as const,
      destination: environment,
      pt: [/função/i, /empreiteiros/i, /qualificações/i],
      extraPt: [
        /política ambiental/i,
        /incidentes/i,
        /refrigerantes/i,
        /resíduos/i,
        /químicos/i,
      ],
      en: [/role/i, /contractor/i, /qualification/i],
      extraEn: [
        /environmental policy/i,
        /incident/i,
        /refrigerant/i,
        /waste/i,
        /chemical/i,
      ],
    },
    {
      family: "audit" as const,
      destination: quality,
      pt: [/programa/i, /amostras/i, /independentes/i, /constatações/i],
      extraPt: [/SGQ/, /cliente/i, /processo/i, /encerramento/i, /eficácia/i],
      en: [/programme/i, /sampling/i, /independent/i, /findings/i],
      extraEn: [/QMS/, /customer/i, /process/i, /closure/i, /effectiveness/i],
    },
    {
      family: "audit" as const,
      destination: environment,
      pt: [/relatório/i, /próprio trabalho/i, /critérios/i],
      extraPt: [
        /SGA/,
        /aspectos/i,
        /obrigações de conformidade/i,
        /frequência/i,
        /eficácia/i,
      ],
      en: [/report/i, /own work/i, /criteria/i],
      extraEn: [
        /EMS/,
        /aspects/i,
        /compliance obligations/i,
        /frequency/i,
        /effectiveness/i,
      ],
    },
  ])("provides contextual $family guidance toward $destination.code", data => {
    const [link] = standardsReuseLinks(
      originalCatalog,
      data.destination.id,
      requirement(data.destination, data.family)
    );
    for (const pattern of data.pt) expect(link.commonBasis.pt).toMatch(pattern);
    for (const pattern of data.en) expect(link.commonBasis.en).toMatch(pattern);
    for (const pattern of data.extraPt)
      expect(link.targetAdditions.pt).toMatch(pattern);
    for (const pattern of data.extraEn)
      expect(link.targetAdditions.en).toMatch(pattern);
  });

  it("does not substitute environmental policy for quality policy", () => {
    const [link] = standardsReuseLinks(
      originalCatalog,
      quality.id,
      requirement(quality, "leadership")
    );
    expect(link.commonBasis.pt).toMatch(
      /política ambiental não é uma política da qualidade/i
    );
    expect(link.commonBasis.en).toMatch(
      /environmental policy is not a quality policy/i
    );
    expect(link.targetAdditions.pt).toMatch(
      /aprovação e comunicação próprias/i
    );
    expect(link.targetAdditions.en).toMatch(/own approval and communication/i);
  });

  it("keeps inventory contextual and requires additional traceability and flows", () => {
    const [toQuality] = standardsReuseLinks(
      originalCatalog,
      quality.id,
      requirement(quality, "inventory")
    );
    const [toEnvironment] = standardsReuseLinks(
      originalCatalog,
      environment.id,
      requirement(environment, "inventory")
    );
    expect(toQuality.explicit).toBe(false);
    expect(toEnvironment.explicit).toBe(false);
    expect(toQuality.commonBasis.pt).toMatch(
      /não serve sozinho para rastreabilidade/i
    );
    expect(toQuality.commonBasis.en).toMatch(
      /alone does not provide quality traceability/i
    );
    expect(toQuality.targetAdditions.pt).toMatch(/série e lote/i);
    expect(toQuality.targetAdditions.en).toMatch(/serial and batch/i);
    expect(toEnvironment.targetAdditions.pt).toMatch(
      /balanços de energia, água, materiais e resíduos/i
    );
    expect(toEnvironment.targetAdditions.en).toMatch(
      /energy, water, material and waste balances/i
    );
    for (const link of [toQuality, toEnvironment]) {
      expect(link.targetAdditions.pt).toMatch(
        /guideline e a checklist completa/i
      );
      expect(link.targetAdditions.en).toMatch(
        /guideline and complete checklist/i
      );
    }
  });

  it("other standards only suggest same-family opportunities and a complete target review", () => {
    const links = standardsReuseLinks(STANDARD_CATALOG, quality.id, target);
    const generic = links.filter(
      link => link.sourceStandard.id !== environment.id
    );
    expect(generic.length).toBeGreaterThan(0);
    for (const link of generic) {
      expect(link.explicit).toBe(false);
      expect(link.sourceRequirement.familyKey).toBe(target.familyKey);
      expect(link.sourceStandard.id).not.toBe(quality.id);
      expect(link.commonBasis.pt).toMatch(/oportunidade genérica/i);
      expect(link.commonBasis.en).toMatch(/generic reuse opportunity/i);
      expect(link.targetAdditions.pt).toMatch(
        /guideline e a checklist completa/i
      );
      expect(link.targetAdditions.en).toMatch(
        /guideline and complete checklist/i
      );
      expect(link.targetAdditions.pt).toContain(target.title.pt);
      expect(link.targetAdditions.en).toContain(target.title.en);
    }
  });

  it("does not label fabricated same-family requirements as original explicit pairs", () => {
    const other = {
      ...environment,
      requirements: [{ ...source, id: "custom-context" }],
    };
    const [link] = standardsReuseLinks([quality, other], quality.id, target);
    expect(link.explicit).toBe(false);
    expect(link.targetAdditions.en).toMatch(/complete checklist/i);
  });

  it("rejects unknown targets and uses catalogue family rather than supplied family", () => {
    expect(standardsReuseLinks(originalCatalog, "unknown", target)).toEqual([]);
    expect(
      standardsReuseLinks(originalCatalog, quality.id, {
        ...target,
        id: "unknown",
      })
    ).toEqual([]);
    const [link] = standardsReuseLinks(originalCatalog, quality.id, {
      ...target,
      familyKey: "audit",
    });
    expect(link.sourceRequirement.familyKey).toBe("context");
    expect(link.targetRequirement).toBe(target);
  });
});

describe("standardsReuseOffers: linked corporate source evidence only", () => {
  it("shows the existing source assessment and only linked available documents", () => {
    const row = assessment();
    const linked = document();
    const [offer] = offers([row], [linked, document({ id: 11 })]);
    expect(offer.assessment).toBe(row);
    expect(offer.documents).toEqual([linked]);
    expect(offer.unavailableIds).toEqual([]);
    expect(offer.sourceVerified).toBe(
      requirementIsVerified(source, row, [linked], NOW)
    );
    expect(offer.sourceVerified).toBe(true);
    expect(offer).not.toHaveProperty("status");
    expect(offer).not.toHaveProperty("checkedEvidenceJson");
    expect(offer).not.toHaveProperty("notes");
    expect(offer).not.toHaveProperty("reviewedBy");
  });

  it.each(["not_started", "in_progress", "under_review"] as const)(
    "allows a linked %s source but does not claim verification",
    status => {
      const [offer] = offers([assessment({ status })]);
      expect(offer.sourceVerified).toBe(false);
      expect(offer.documents).toHaveLength(1);
    }
  );

  it.each([
    { projectId: 4, scopeKey: "project-4" },
    { projectId: 4, scopeKey: "corporate" },
    { projectId: null, scopeKey: "project-4" },
    { projectId: null, scopeKey: "" },
  ])("blocks source assessments outside corporate scope: %j", scope => {
    expect(offers([assessment(scope)])).toEqual([]);
  });

  it("accepts undefined scopeKey only with null projectId", () => {
    const [offer] = offers(
      [assessment({ scopeKey: undefined })],
      [document({ scopeKey: undefined })]
    );
    expect(offer.documents).toHaveLength(1);
    expect(offer.sourceVerified).toBe(true);
  });

  it("does not expose legacy notes or select a project row ahead of the corporate row", () => {
    const legacy = assessment({
      projectId: 4,
      scopeKey: "project-4",
      notes: "SECRET LEGACY NOTES",
    });
    const corporate = assessment({
      notes: "Corporate source only, not a target note.",
    });
    const [offer] = offers([legacy, corporate]);
    expect(offer.assessment).toBe(corporate);
    expect(JSON.stringify(offer)).not.toContain("SECRET LEGACY NOTES");
    expect(offers([legacy])).toEqual([]);
  });

  it("omits missing, unrelated and not-applicable source assessments", () => {
    expect(offers([])).toEqual([]);
    expect(offers([assessment({ requirementId: "unrelated" })])).toEqual([]);
    expect(offers([assessment({ standardId: quality.id })])).toEqual([]);
    expect(
      offers([assessment({ status: "not_applicable", justification: null })])
    ).toEqual([]);
    expect(
      offers([
        assessment({
          status: "not_applicable",
          justification: "A sufficient explanation of exclusion.",
        }),
      ])
    ).toEqual([]);
  });

  it.each([null, "[]", "broken JSON", "{}", '["10", -1, 2.5, null, {}]'])(
    "never offers notes-only sources or unlinked library documents: %s",
    evidenceIdsJson => {
      expect(
        offers([
          assessment({
            evidenceIdsJson,
            notes: "Legacy notes about documents with no linked evidence.",
          }),
        ])
      ).toEqual([]);
    }
  );

  it("preserves missing reference IDs and never substitutes same-family library documents", () => {
    const [offer] = offers([assessment({ evidenceIdsJson: "[999]" })]);
    expect(offer.documents).toEqual([]);
    expect(offer.unavailableIds).toEqual([999]);
    expect(offer.sourceVerified).toBe(false);
  });

  it.each([
    { name: "expired", change: { validUntil: NOW - 1 } },
    { name: "expires exactly now", change: { validUntil: NOW } },
    { name: "invalid expiry", change: { validUntil: Number.NaN } },
    {
      name: "project evidence",
      change: { projectId: 5, scopeKey: "project-5" },
    },
    {
      name: "project with corporate key",
      change: { projectId: 5, scopeKey: "corporate" },
    },
    { name: "foreign scope", change: { scopeKey: "project-5" } },
    { name: "HTTP", change: { sourceUrl: "http://example.org/file.pdf" } },
    { name: "invalid URL", change: { sourceUrl: "not-a-url" } },
    { name: "relative URL", change: { sourceUrl: "/file.pdf" } },
    { name: "data URL", change: { sourceUrl: "data:text/plain,secret" } },
    {
      name: "username",
      change: { sourceUrl: "https://username@example.org/file.pdf" },
    },
    {
      name: "password",
      change: { sourceUrl: "https://:password@example.org/file.pdf" },
    },
    {
      name: "credentials",
      change: { sourceUrl: "https://username:password@example.org/file.pdf" },
    },
    {
      name: "encoded credentials",
      change: { sourceUrl: "https://%75ser:%70ass@example.org/file.pdf" },
    },
  ])("blocks $name documents and marks their IDs unavailable", ({ change }) => {
    const blocked = document(change);
    const [offer] = offers([assessment()], [blocked]);
    expect(offer.documents).toEqual([]);
    expect(offer.unavailableIds).toEqual([10]);
    expect(offer.sourceVerified).toBe(false);
    expect(JSON.stringify(offer)).not.toContain(blocked.sourceUrl);
  });

  it("accepts future expiry and evaluates the exact supplied clock", () => {
    const docs = [document({ validUntil: NOW + 1 })];
    expect(offers([assessment()], docs)[0].documents).toHaveLength(1);
    const [expired] = standardsReuseOffers(
      originalCatalog,
      quality.id,
      target,
      [assessment()],
      docs,
      NOW + 1
    );
    expect(expired.documents).toEqual([]);
    expect(expired.unavailableIds).toEqual([10]);
  });

  it("returns valid references separately, deduplicating IDs without altering stored JSON", () => {
    const row = assessment({ evidenceIdsJson: "[10,11,12,999,10,11]" });
    const [offer] = offers(
      [row],
      [
        document(),
        document({ id: 11, validUntil: NOW }),
        document({ id: 12, projectId: 5 }),
      ]
    );
    expect(offer.documents.map(item => item.id)).toEqual([10]);
    expect(offer.unavailableIds).toEqual([11, 12, 999]);
    expect(offer.sourceVerified).toBe(false);
    expect(row.evidenceIdsJson).toBe("[10,11,12,999,10,11]");
  });

  it.each([
    { reviewedBy: null },
    { reviewedAt: null },
    { reviewedAt: 0 },
    { checkedEvidenceJson: "[]" },
    { checkedEvidenceJson: "[0,1,999]" },
    { notes: "OK" },
  ])(
    "sourceVerified requires the existing full verification rules: %j",
    change => {
      const row = assessment(change);
      const [offer] = offers([row]);
      expect(offer.sourceVerified).toBe(
        requirementIsVerified(source, row, [document()], NOW)
      );
      expect(offer.sourceVerified).toBe(false);
      expect(offer.documents).toHaveLength(1);
    }
  );

  it("orders verified sources first, then valid document counts, then explicit pairs", () => {
    function generic(id: string) {
      return {
        ...environment,
        id,
        code: id,
        requirements: [{ ...source, id: `${id}-context` }],
      };
    }
    const verified = generic("verified-source");
    const manyDocs = generic("many-documents");
    const tied = generic("generic-tie");
    const unavailable = generic("no-valid-documents");
    const catalog = [
      quality,
      tied,
      unavailable,
      environment,
      manyDocs,
      verified,
    ];
    const rows = [
      assessment({ status: "under_review" }, tied),
      assessment({ evidenceIdsJson: "[999]" }, unavailable),
      assessment({ status: "under_review" }),
      assessment(
        { status: "under_review", evidenceIdsJson: "[10,11]" },
        manyDocs
      ),
      assessment({}, verified),
    ];
    const result = standardsReuseOffers(
      catalog,
      quality.id,
      target,
      rows,
      [document(), document({ id: 11 })],
      NOW
    );
    expect(result.map(item => item.link.sourceStandard.id)).toEqual([
      verified.id,
      manyDocs.id,
      environment.id,
      tied.id,
      unavailable.id,
    ]);
  });

  it("neither helper mutates inputs, source or destination assessments", () => {
    const catalogue = freezeDeep(structuredClone(originalCatalog));
    const targetRequirement = requirement(catalogue[0], "context");
    const sourceRow = assessment();
    const targetRow = assessment(
      {
        status: "not_started",
        evidenceIdsJson: "[]",
        checkedEvidenceJson: "[]",
        notes: "Independent target notes.",
        reviewedBy: null,
        reviewedAt: null,
      },
      quality,
      target
    );
    const rows = freezeDeep([sourceRow, targetRow]);
    const docs = freezeDeep([document()]);
    const before = structuredClone({
      catalogue,
      rows,
      docs,
      targetRequirement,
    });
    expect(() =>
      standardsReuseLinks(catalogue, quality.id, targetRequirement)
    ).not.toThrow();
    expect(() =>
      standardsReuseOffers(
        catalogue,
        quality.id,
        targetRequirement,
        rows,
        docs,
        NOW
      )
    ).not.toThrow();
    expect({ catalogue, rows, docs, targetRequirement }).toEqual(before);
    expect(targetRow.status).toBe("not_started");
    expect(targetRow.checkedEvidenceJson).toBe("[]");
    expect(targetRow.evidenceIdsJson).toBe("[]");
    expect(targetRow.notes).toBe("Independent target notes.");
    expect(targetRow.reviewedBy).toBeNull();
    expect(targetRow.reviewedAt).toBeNull();
  });

  it("does not share mutable guidance objects across calls", () => {
    const [first] = standardsReuseLinks(originalCatalog, quality.id, target);
    const original = first.commonBasis.pt;
    first.commonBasis.pt = "consumer edit";
    first.targetAdditions.en = "consumer edit";
    const [next] = standardsReuseLinks(originalCatalog, quality.id, target);
    expect(next.commonBasis.pt).toBe(original);
    expect(next.targetAdditions.en).not.toBe("consumer edit");
  });
});
