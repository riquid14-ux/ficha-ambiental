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
    const actions = connectionActionSummary(
      standardsReuseLinks(catalog, quality.id, target)[0],
      "pt"
    );
    for (const item of [...actions.reuseBullets, ...actions.extraBullets]) {
      expect(screen.getByText(item).closest("details")).toBeNull();
    }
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
    expect(screen.getByText("Preparação conjunta")).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Preparar as duas ISO",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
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
      expect(
        screen.queryByRole("button", { name: "Usar nesta ISO" })
      ).toBeNull();
      expect(screen.getByText("Preparação conjunta")).toBeTruthy();
      expect(
        (
          screen.getByRole("button", {
            name: "Preparar as duas ISO",
          }) as HTMLButtonElement
        ).disabled
      ).toBe(true);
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

  it("respects disabled on submitted offers without invoking joint preparation", () => {
    const onReuse = vi.fn();
    const onPrepareTogether = vi.fn();
    mount({ disabled: true, onReuse, onPrepareTogether });
    fireEvent.click(screen.getByRole("button", { name: "Usar nesta ISO" }));
    expect(onReuse).not.toHaveBeenCalled();
    expect(onPrepareTogether).not.toHaveBeenCalled();
  });

  it("shows the explicit 9001/14001 route, reusable basis and OTHER ISO's real extras without opening details", () => {
    const onPrepareTogether = vi.fn();
    const onReuse = vi.fn();
    const { container } = mount({
      catalog: STANDARD_CATALOG,
      assessments: [],
      onPrepareTogether,
      onReuse,
    });
    expect(
      container.querySelectorAll(".iso-inline-reuse-preparation")
    ).toHaveLength(1);
    expect(screen.getByText("Preparação conjunta")).toBeTruthy();
    expect(
      screen.getByText(
        `${quality.code} ${target.clause} → ${environment.code} ${source.clause}`
      )
    ).toBeTruthy();
    expect(screen.getByText("O que acrescentar para ISO 14001")).toBeTruthy();
    const outgoing = standardsReuseLinks(catalog, environment.id, source)[0];
    const actions = connectionActionSummary(outgoing, "pt");
    for (const item of [...actions.reuseBullets, ...actions.extraBullets]) {
      expect(screen.getByText(item).closest("details")).toBeNull();
    }
    expect(container.textContent).not.toContain(
      "Identificar requisitos do cliente, contratos e serviços incluídos."
    );
    expect(container.textContent).not.toContain(outgoing.commonBasis.pt);
    expect(container.textContent).not.toContain(outgoing.targetAdditions.pt);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: "Usar nesta ISO" })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar as duas ISO" })
    );
    expect(onPrepareTogether).toHaveBeenCalledOnce();
    expect(onPrepareTogether).toHaveBeenCalledWith(outgoing);
    expect(onReuse).not.toHaveBeenCalled();
  });

  it.each(
    catalog.flatMap(standard =>
      (["context", "audit", "inventory"] as StandardFamily[]).map(family => ({
        standard,
        family,
      }))
    )
  )(
    "passes a freshly resolved outgoing mapping for $standard.code / $family without transferring fields",
    ({ standard, family }) => {
      const current = requirement(standard, family);
      const [incoming] = standardsReuseLinks(catalog, standard.id, current);
      const outgoing = standardsReuseLinks(
        catalog,
        incoming.sourceStandard.id,
        incoming.sourceRequirement
      ).find(
        link =>
          link.sourceStandard.id === standard.id &&
          link.sourceRequirement.id === current.id
      )!;
      const onPrepareTogether = vi.fn();
      const onReuse = vi.fn();
      const input = props({
        standard,
        requirement: current,
        assessments: [],
        onPrepareTogether,
        onReuse,
      });
      Object.freeze(input.assessments);
      Object.freeze(input.evidence);
      Object.freeze(input.selectedEvidenceIds);
      const before = JSON.stringify(input);
      mount(input);
      expect(onPrepareTogether).not.toHaveBeenCalled();
      expect(onReuse).not.toHaveBeenCalled();
      expect(
        screen.getByText(
          `${standard.code} ${current.clause} → ${outgoing.targetStandard.code} ${outgoing.targetRequirement.clause}`
        )
      ).toBeTruthy();
      const actions = connectionActionSummary(outgoing, "pt");
      actions.extraBullets.slice(0, 2).forEach(item => {
        expect(screen.getByText(item).closest("details")).toBeNull();
      });
      if (actions.extraBullets.length > 2) {
        const remainder = screen
          .getByText(actions.extraBullets[2])
          .closest("details")!;
        expect(remainder.open).toBe(false);
      }
      fireEvent.click(
        screen.getByRole("button", { name: "Preparar as duas ISO" })
      );
      expect(onPrepareTogether).toHaveBeenCalledOnce();
      const passed = onPrepareTogether.mock.calls[0][0];
      expect(passed).toEqual(outgoing);
      expect(passed.sourceStandard.id).toBe(standard.id);
      expect(passed.sourceRequirement.id).toBe(current.id);
      expect(passed.targetStandard.id).not.toBe(standard.id);
      expect(passed.targetAdditions).not.toEqual(incoming.targetAdditions);
      expect(passed).not.toHaveProperty("assessment");
      expect(passed).not.toHaveProperty("sourceVerified");
      expect(onReuse).not.toHaveBeenCalled();
      expect(JSON.stringify(input)).toBe(before);
    }
  );

  it.each([true, false])(
    "keeps discovery visible and blocks preparation when disabled=%s or no callback is wired",
    disabled => {
      const onPrepareTogether = vi.fn();
      const onReuse = vi.fn();
      mount({
        assessments: [],
        disabled,
        onPrepareTogether: disabled ? onPrepareTogether : undefined,
        onReuse,
      });
      expect(screen.getByText("Preparação conjunta")).toBeTruthy();
      expect(
        screen
          .getByText(
            "Registar condições de energia, água, clima, comunidade e licenças."
          )
          .closest("details")
      ).toBeNull();
      const button = screen.getByRole("button", {
        name: "Preparar as duas ISO",
      }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      fireEvent.click(button);
      expect(onPrepareTogether).not.toHaveBeenCalled();
      expect(onReuse).not.toHaveBeenCalled();
    }
  );

  it("prioritizes a registered 9001/14001 pair over unregistered same-family candidates", () => {
    const unregistered = {
      ...environment,
      requirements: [{ ...source, id: "unregistered-context" }, source],
    };
    const generic = {
      ...environment,
      id: "iso-custom",
      code: "ISO Custom",
      requirements: [{ ...source, id: "custom-context" }],
    };
    const onPrepareTogether = vi.fn();
    mount({
      catalog: [quality, generic, unregistered],
      assessments: [],
      onPrepareTogether,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar as duas ISO" })
    );
    expect(onPrepareTogether.mock.calls[0][0]).toMatchObject({
      explicit: true,
      sourceStandard: { id: quality.id },
      sourceRequirement: { id: target.id },
      targetStandard: { id: environment.id },
      targetRequirement: { id: source.id },
    });
    expect(screen.queryByText(/ISO Custom/)).toBeNull();
  });

  it("labels unregistered preparation as possible support and retains the OTHER clause's actual evidence", () => {
    const otherRequirement = { ...source, id: "unregistered-context" };
    const unregistered = { ...environment, requirements: [otherRequirement] };
    const onPrepareTogether = vi.fn();
    const { container } = mount({
      catalog: [quality, unregistered],
      assessments: [],
      onPrepareTogether,
    });
    expect(
      screen.getByRole("heading", {
        name: "Possível apoio · Preparação conjunta",
      })
    ).toBeTruthy();
    expect(screen.getByText("Evidência esperada em ISO 14001")).toBeTruthy();
    otherRequirement.evidence.forEach((item, index) => {
      const element = screen.getByText(item.pt);
      if (index < 2) expect(element.closest("details")).toBeNull();
      else expect(element.closest("details")?.open).toBe(false);
    });
    expect(container.textContent).not.toMatch(/equivalência|garantid|aprovad/i);
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar as duas ISO" })
    );
    const passed = onPrepareTogether.mock.calls[0][0];
    expect(passed.explicit).toBe(false);
    expect(passed).toEqual(
      standardsReuseLinks(
        [quality, unregistered],
        environment.id,
        otherRequirement
      )[0]
    );
    expect(passed.targetAdditions.en).toContain(otherRequirement.title.en);
  });

  it("localizes the actionable preparation route, basis, extras and CTA in English", () => {
    locale.language = "en";
    const onPrepareTogether = vi.fn();
    const { container } = mount({ assessments: [], onPrepareTogether });
    expect(
      screen.getByRole("heading", { name: "Joint preparation" })
    ).toBeTruthy();
    const [outgoing] = standardsReuseLinks(catalog, environment.id, source);
    const actions = connectionActionSummary(outgoing, "en");
    for (const item of [...actions.reuseBullets, ...actions.extraBullets]) {
      expect(screen.getByText(item).closest("details")).toBeNull();
    }
    expect(container.textContent).not.toMatch(
      /Preparação|acrescentar|aproveitar|partilhados/
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Prepare both ISO standards" })
    );
    expect(onPrepareTogether).toHaveBeenCalledWith(outgoing);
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
