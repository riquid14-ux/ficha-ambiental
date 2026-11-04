// @vitest-environment jsdom
import React, { createElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { connectionActionSummary } from "../shared/standards-connection-actions";
import { requirementIsVerified } from "../shared/standards-progress";
import {
  standardsReuseLinks,
  standardsReuseOffers,
  type StandardsReuseOffer,
} from "../shared/standards-reuse";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardFamily,
} from "../shared/standards-types";

const locale = vi.hoisted(() => ({ language: "pt" as "pt" | "en" }));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: locale.language }),
}));
import {
  StandardsInlineReuse,
  type StandardsInlineReuseProps,
} from "../client/src/components/standards/StandardsInlineReuse";

const NOW = 1_800_000_000_000;
const quality = STANDARD_CATALOG.find(item => item.id === "iso-9001")!;
const environment = STANDARD_CATALOG.find(item => item.id === "iso-14001")!;
const catalog = [quality, environment];
const requirement = (standard: StandardDefinition, family: StandardFamily) =>
  standard.requirements.find(item => item.familyKey === family)!;
const target = requirement(quality, "context");
const source = requirement(environment, "context");
const document: StandardEvidence = {
  id: 71,
  projectId: null,
  scopeKey: "corporate",
  title: "Mapa de limites do campus e partes interessadas",
  familyKey: "context",
  sourceUrl: "https://example.org/sharepoint/campus-scope.pdf",
  sourceSystem: "SharePoint",
  version: "Rev. 5 — aprovada",
  owner: "Equipa ISO",
  validUntil: NOW + 60_000,
  createdBy: 1,
};
const assessment: StandardAssessment = {
  id: 81,
  projectId: null,
  scopeKey: "corporate",
  standardId: environment.id,
  requirementId: source.id,
  status: "verified",
  checkedEvidenceJson: JSON.stringify(source.evidence.map((_, i) => i)),
  evidenceIdsJson: "[71]",
  notes:
    "Conclusão confidencial da revisão ambiental: âmbito e partes interessadas revistos.",
  gap: "Acção exclusiva da fonte.",
  responsible: "Revisor da fonte",
  dueAt: NOW + 1000,
  justification: null,
  reviewedBy: 1,
  reviewedAt: NOW - 1000,
};

function props(
  overrides: Partial<StandardsInlineReuseProps> = {}
): StandardsInlineReuseProps {
  return {
    catalog,
    standard: quality,
    requirement: target,
    assessments: [assessment],
    evidence: [document],
    selectedEvidenceIds: [],
    disabled: false,
    onReuse: vi.fn(),
    ...overrides,
  };
}
function mount(overrides: Partial<StandardsInlineReuseProps> = {}) {
  return render(createElement(StandardsInlineReuse, props(overrides)));
}

beforeEach(() => {
  locale.language = "pt";
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  vi.stubGlobal("React", React);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("StandardsInlineReuse: documents only, no transferred review", () => {
  it("automatically finds the source and shows its actual clause, title, URL and version", () => {
    const { container } = mount();
    expect(
      screen.getByRole("heading", { name: "Já entregaste isto na ISO 14001" })
    ).toBeTruthy();
    expect(
      screen.getByText(`${source.clause} · ${source.title.pt}`)
    ).toBeTruthy();
    const link = screen.getByRole("link", { name: document.title });
    expect(link.getAttribute("href")).toBe(document.sourceUrl);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText(`Versão ${document.version}`)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Usar nesta ISO" })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText(assessment.notes!)).toBeNull();
    expect(screen.queryByText(assessment.responsible!)).toBeNull();
    expect(screen.queryByText(/Fonte verificada|Source verified/)).toBeNull();
    expect(container.textContent).not.toContain(
      standardsReuseLinks(catalog, quality.id, target)[0].commonBasis.pt
    );
    expect(
      screen.getByText("Documentos partilhados; decisão própria em cada ISO.")
    ).toBeTruthy();
  });

  it("associates every offered document into a local draft without copying source fields or saving", () => {
    const second = {
      ...document,
      id: 72,
      title: "Mapa de interfaces",
      version: "3",
    };
    const sourceRow = Object.freeze({
      ...assessment,
      evidenceIdsJson: "[71,72]",
    });
    let draft: StandardAssessment = {
      ...assessment,
      standardId: quality.id,
      requirementId: target.id,
      status: "not_started",
      checkedEvidenceJson: "[]",
      evidenceIdsJson: "[]",
      notes: "Notas próprias do destino.",
      gap: null,
      responsible: null,
      reviewedBy: null,
      reviewedAt: null,
    };
    const onReuse = vi.fn((offer: StandardsReuseOffer) => {
      draft = {
        ...draft,
        evidenceIdsJson: JSON.stringify(offer.documents.map(doc => doc.id)),
      };
    });
    const onPrepareTogether = vi.fn();
    function DraftHarness() {
      const [ids, setIds] = useState<number[]>([]);
      return createElement(
        StandardsInlineReuse,
        props({
          assessments: [sourceRow],
          evidence: [document, second],
          selectedEvidenceIds: ids,
          onPrepareTogether,
          onReuse: offer => {
            onReuse(offer);
            setIds(offer.documents.map(doc => doc.id));
          },
        })
      );
    }
    render(createElement(DraftHarness));
    fireEvent.click(screen.getByRole("button", { name: "Usar nesta ISO" }));
    const linked = screen.getByRole("button", {
      name: "Documentos associados",
    }) as HTMLButtonElement;
    expect(linked.disabled).toBe(true);
    expect(onReuse).toHaveBeenCalledOnce();
    expect(onReuse.mock.calls[0][0].documents.map(doc => doc.id)).toEqual([
      71, 72,
    ]);
    expect(onPrepareTogether).not.toHaveBeenCalled();
    expect(draft).toMatchObject({
      status: "not_started",
      checkedEvidenceJson: "[]",
      evidenceIdsJson: "[71,72]",
      notes: "Notas próprias do destino.",
      reviewedBy: null,
      reviewedAt: null,
      responsible: null,
      gap: null,
    });
    expect(requirementIsVerified(target, draft, [document, second], NOW)).toBe(
      false
    );
    expect(sourceRow).toEqual({ ...assessment, evidenceIdsJson: "[71,72]" });
    expect(screen.queryByText(sourceRow.notes!)).toBeNull();
  });

  it("shows associated only when ALL valid offered IDs are in the draft, not when source is verified", () => {
    const second = { ...document, id: 72, title: "Mapa de interfaces" };
    const input = props({
      assessments: [{ ...assessment, evidenceIdsJson: "[71,72]" }],
      evidence: [document, second],
    });
    const { rerender } = render(createElement(StandardsInlineReuse, input));
    expect(
      screen.queryByRole("button", { name: "Documentos associados" })
    ).toBeNull();
    rerender(
      createElement(StandardsInlineReuse, {
        ...input,
        selectedEvidenceIds: [71],
      })
    );
    expect(screen.getByRole("button", { name: "Usar nesta ISO" })).toBeTruthy();
    rerender(
      createElement(StandardsInlineReuse, {
        ...input,
        selectedEvidenceIds: [72, 99, 71],
      })
    );
    expect(
      screen.getByRole("button", { name: "Documentos associados" })
    ).toBeTruthy();
  });

  it.each([
    { validUntil: NOW - 1 },
    { validUntil: NOW },
    { validUntil: Number.NaN },
    { sourceUrl: "http://example.org/file.pdf" },
    { sourceUrl: "https://user:secret@example.org/file.pdf" },
    { projectId: 1, scopeKey: "project-1" },
  ])("never displays or offers a blocked document: %j", change => {
    mount({ evidence: [{ ...document, ...change }] });
    expect(screen.queryByRole("link", { name: document.title })).toBeNull();
    expect(screen.queryByRole("button", { name: "Usar nesta ISO" })).toBeNull();
    expect(
      screen.getByText("Podes preparar este documento também para ISO 14001.")
    ).toBeTruthy();
  });

  it("offers only the current document in a mixed expired/missing source without exposing blocked metadata", () => {
    const onReuse = vi.fn();
    mount({
      assessments: [{ ...assessment, evidenceIdsJson: "[71,72,999]" }],
      evidence: [
        document,
        { ...document, id: 72, title: "Documento expirado", validUntil: NOW },
      ],
      onReuse,
    });
    expect(screen.queryByText("Documento expirado")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Usar nesta ISO" }));
    expect(onReuse.mock.calls[0][0].documents).toEqual([document]);
    expect(onReuse.mock.calls[0][0].unavailableIds).toEqual([72, 999]);
  });

  it.each([
    { evidenceIdsJson: "[]", notes: "Apenas notas antigas." },
    { evidenceIdsJson: "[999]" },
    { projectId: 1, scopeKey: "project-1" },
    { status: "not_applicable" as const },
  ])(
    "does not invent offers from notes, missing references or out-of-scope sources: %j",
    change => {
      mount({ assessments: [{ ...assessment, ...change }] });
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
      expect(
        screen.getByText("Podes preparar este documento também para ISO 14001.")
      ).toBeTruthy();
    }
  );

  it("keeps the helper's best source first and discloses remaining valid sources only", () => {
    const generic = {
      ...environment,
      id: "iso-custom",
      code: "ISO Custom",
      requirements: [{ ...source, id: "custom-context" }],
    };
    const rows = [
      assessment,
      {
        ...assessment,
        standardId: generic.id,
        requirementId: "custom-context",
        status: "in_progress" as const,
      },
    ];
    const catalogs = [quality, generic, environment];
    const expected = standardsReuseOffers(
      catalogs,
      quality.id,
      target,
      rows,
      [document],
      NOW
    );
    const { container } = mount({ catalog: catalogs, assessments: rows });
    const cards = container.querySelectorAll("article");
    expect(
      within(cards[0] as HTMLElement).getByText(
        `Já entregaste isto na ${expected[0].link.sourceStandard.code}`
      )
    ).toBeTruthy();
    const disclosure = container.querySelector(
      ".iso-inline-reuse-others"
    ) as HTMLDetailsElement;
    expect(disclosure.open).toBe(false);
    expect(disclosure.querySelector("summary")?.textContent).toBe(
      "Outras fontes (1)"
    );
    // jsdom does not consistently hide descendants of closed native details.
    // The remaining card must be INSIDE the closed disclosure, not alongside it.
    expect(disclosure.contains(cards[0])).toBe(false);
    expect(disclosure.contains(cards[1])).toBe(true);
    fireEvent.click(disclosure.querySelector("summary")!);
    expect(disclosure.open).toBe(true);
    expect(
      screen.getAllByRole("button", { name: "Usar nesta ISO" })
    ).toHaveLength(2);
    expect(
      within(cards[1] as HTMLElement).getByRole("heading", {
        name: "Possível apoio · ISO Custom",
      })
    ).toBeTruthy();
  });

  it("respects disabled without making the optional joint callback available", () => {
    const onReuse = vi.fn();
    const onPrepareTogether = vi.fn();
    mount({ disabled: true, onReuse, onPrepareTogether });
    fireEvent.click(screen.getByRole("button", { name: "Usar nesta ISO" }));
    expect(onReuse).not.toHaveBeenCalled();
    expect(onPrepareTogether).not.toHaveBeenCalled();
  });

  it("shows just the related 9001/14001 preparation first, with the OTHER ISO's extras hidden initially", () => {
    const { container } = mount({ catalog: STANDARD_CATALOG, assessments: [] });
    expect(
      container.querySelectorAll(".iso-inline-reuse-preparation")
    ).toHaveLength(1);
    expect(
      screen.getByText("Podes preparar este documento também para ISO 14001.")
    ).toBeTruthy();
    const disclosure = container.querySelector("details") as HTMLDetailsElement;
    expect(disclosure.open).toBe(false);
    expect(disclosure.querySelector("summary")?.textContent).toBe(
      "O que acrescentar para ISO 14001"
    );
    expect(container.textContent).toContain(
      "Registar condições de energia, água, clima, comunidade e licenças."
    );
    expect(container.textContent).not.toContain(
      "Identificar requisitos do cliente, contratos e serviços incluídos."
    );
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("localizes all generated copy, retains real document metadata and labels generic support honestly", () => {
    locale.language = "en";
    const { container } = mount();
    expect(
      screen.getByRole("heading", {
        name: "You already submitted this in ISO 14001",
      })
    ).toBeTruthy();
    expect(
      screen.getByText(`${source.clause} · ${source.title.en}`)
    ).toBeTruthy();
    expect(screen.getByText(`Version ${document.version}`)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Use in this ISO" })
    ).toBeTruthy();
    expect(container.textContent).not.toMatch(
      /O que acrescentar|Documentos partilhados|Podes preparar/
    );
    cleanup();
    const other = STANDARD_CATALOG.find(item => item.id === "iso-27001")!;
    const req = requirement(other, "context");
    const genericRow = {
      ...assessment,
      standardId: other.id,
      requirementId: req.id,
    };
    const rendered = mount({
      catalog: [quality, other],
      assessments: [genericRow],
    });
    expect(
      screen.getByRole("heading", { name: `Possible support · ${other.code}` })
    ).toBeTruthy();
    expect(rendered.container.textContent).toContain(
      "Expected evidence in ISO 9001"
    );
    target.evidence.forEach(item =>
      expect(rendered.container.textContent).toContain(item.en)
    );
  });

  it("renders nothing when the catalogue has no related requirement", () => {
    const { container } = mount({ catalog: [quality], assessments: [] });
    expect(container.textContent).toBe("");
  });
});

const families: StandardFamily[] = [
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
  "inventory",
];

describe("connectionActionSummary", () => {
  it.each(families)(
    "provides concise concrete bilingual actions in both directions for %s",
    family => {
      for (const standard of catalog) {
        const [link] = standardsReuseLinks(
          catalog,
          standard.id,
          requirement(standard, family)
        );
        for (const language of ["pt", "en"] as const) {
          const actions = connectionActionSummary(link, language);
          expect(actions.reuseBullets.length).toBeGreaterThanOrEqual(1);
          expect(actions.extraBullets.length).toBeGreaterThanOrEqual(1);
          expect(actions.extraBullets.length).toBeLessThanOrEqual(3);
          expect(actions.possibleSupport).toBe(family === "inventory");
          for (const item of [
            ...actions.reuseBullets,
            ...actions.extraBullets,
          ]) {
            expect(item.length).toBeLessThanOrEqual(125);
            expect(item).not.toMatch(
              /Consultar a guideline|equivalência|equivalence|checklist completa|complete checklist/i
            );
          }
        }
        expect(connectionActionSummary(link, "pt").extraBullets).not.toEqual(
          connectionActionSummary(link, "en").extraBullets
        );
      }
    }
  );

  it("uses risk-based audit frequency rather than a blanket annual requirement", () => {
    for (const standard of catalog) {
      const [link] = standardsReuseLinks(
        catalog,
        standard.id,
        requirement(standard, "audit")
      );
      expect(
        connectionActionSummary(link, "pt").extraBullets.join(" ")
      ).toMatch(/frequência ao risco/);
      expect(
        connectionActionSummary(link, "en").extraBullets.join(" ")
      ).toMatch(/frequency to risk/);
      expect(JSON.stringify(connectionActionSummary(link, "pt"))).not.toMatch(
        /anual/i
      );
      expect(JSON.stringify(connectionActionSummary(link, "en"))).not.toMatch(
        /annual/i
      );
    }
  });

  it("retains every actual target evidence item verbatim for other standards and fabricated same-family pairs", () => {
    const other = STANDARD_CATALOG.find(item => item.id === "iso-27001")!;
    const [generic] = standardsReuseLinks(
      [other, quality],
      other.id,
      requirement(other, "context")
    );
    const fabricated = {
      ...environment,
      requirements: [{ ...source, id: "not-the-original-context" }],
    };
    const [nonOriginal] = standardsReuseLinks(
      [quality, fabricated],
      quality.id,
      target
    );
    for (const link of [generic, nonOriginal]) {
      for (const language of ["pt", "en"] as const) {
        expect(connectionActionSummary(link, language)).toEqual({
          reuseBullets: [],
          extraBullets: link.targetRequirement.evidence.map(
            item => item[language]
          ),
          possibleSupport: true,
        });
      }
    }
  });

  it("returns fresh arrays and never modifies existing mapping paragraphs", () => {
    const [link] = standardsReuseLinks(catalog, quality.id, target);
    const before = JSON.stringify(link);
    const first = connectionActionSummary(link, "pt");
    const expected = [...first.extraBullets];
    first.extraBullets[0] = "Mutação local";
    first.reuseBullets.length = 0;
    expect(connectionActionSummary(link, "pt").extraBullets).toEqual(expected);
    expect(connectionActionSummary(link, "pt").reuseBullets).toHaveLength(1);
    expect(JSON.stringify(link)).toBe(before);
  });
});
