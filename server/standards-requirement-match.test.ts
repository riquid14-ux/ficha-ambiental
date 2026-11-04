// @vitest-environment jsdom
import React, { createElement } from "react";
import { readFileSync } from "node:fs";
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
import {
  standardsReuseLinks,
  standardsReuseOffers,
} from "../shared/standards-reuse";
import { standardStepRows } from "../shared/standards-steps";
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
  StandardsRequirementMatch,
  type StandardsRequirementMatchProps,
} from "../client/src/components/standards/StandardsRequirementMatch";
import { StandardsSteps } from "../client/src/components/standards/StandardsSteps";

const NOW = 1_800_000_000_000;
const quality = STANDARD_CATALOG.find(item => item.id === "iso-9001")!;
const environment = STANDARD_CATALOG.find(item => item.id === "iso-14001")!;
const security = STANDARD_CATALOG.find(item => item.id === "iso-27001")!;
const pairCatalog = [quality, environment];
const requirement = (standard: StandardDefinition, family: StandardFamily) =>
  standard.requirements.find(item => item.familyKey === family)!;
const current = requirement(quality, "context");
const other = requirement(environment, "context");
const document: StandardEvidence = {
  id: 71,
  projectId: null,
  scopeKey: "corporate",
  title: "Mapa de limites do campus — entregue",
  familyKey: "context",
  sourceUrl: "https://example.org/sharepoint/campus-scope.pdf",
  sourceSystem: "SharePoint",
  version: "Rev. 5",
  owner: "Equipa ISO",
  validUntil: NOW + 60_000,
  createdBy: 1,
};
const sourceAssessment: StandardAssessment = {
  id: 81,
  projectId: null,
  scopeKey: "corporate",
  standardId: environment.id,
  requirementId: other.id,
  status: "under_review",
  checkedEvidenceJson: "[]",
  evidenceIdsJson: "[71]",
  notes: "Notas privadas da avaliação ambiental.",
  gap: "Lacuna exclusiva da fonte.",
  responsible: "Revisor ambiental",
  dueAt: null,
  justification: null,
  reviewedBy: null,
  reviewedAt: null,
};
function props(
  overrides: Partial<StandardsRequirementMatchProps> = {}
): StandardsRequirementMatchProps {
  return {
    standard: quality,
    requirement: current,
    catalog: pairCatalog,
    assessments: [],
    evidence: [],
    canWrite: true,
    onPrepareTogether: vi.fn(),
    onReuseSource: vi.fn(),
    ...overrides,
  };
}
function mount(overrides: Partial<StandardsRequirementMatchProps> = {}) {
  const input = props(overrides);
  return { ...render(createElement(StandardsRequirementMatch, input)), input };
}
const outgoingFor = (standard: StandardDefinition, family: StandardFamily) => {
  const targetStandard = standard.id === quality.id ? environment : quality;
  return standardsReuseLinks(
    pairCatalog,
    targetStandard.id,
    requirement(targetStandard, family)
  ).find(
    link =>
      link.sourceStandard.id === standard.id &&
      link.sourceRequirement.id === requirement(standard, family).id
  )!;
};

beforeEach(() => {
  locale.language = "pt";
  vi.stubGlobal("React", React);
  vi.spyOn(Date, "now").mockReturnValue(NOW);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("StandardsRequirementMatch — actual directional matches", () => {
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
  it.each(explicitFamilies)(
    "renders the exact %s pair and OTHER ISO extras in both directions and languages",
    family => {
      for (const standard of pairCatalog) {
        for (const language of ["pt", "en"] as const) {
          locale.language = language;
          const link = outgoingFor(standard, family);
          const { container, input } = mount({
            standard,
            requirement: requirement(standard, family),
          });
          const card = container.querySelector(
            ".iso-requirement-match-card"
          ) as HTMLElement;
          expect(link.explicit).toBe(true);
          expect(
            within(card).getByRole("heading", {
              name: `${standard.code} · ${link.sourceRequirement.clause} ↔ ${link.targetStandard.code} · ${link.targetRequirement.clause}`,
            })
          ).toBeTruthy();
          const actions = connectionActionSummary(link, language);
          expect(card.textContent).toContain(actions.reuseBullets[0]);
          actions.extraBullets
            .slice(0, 2)
            .forEach(item => expect(within(card).getByText(item)).toBeTruthy());
          expect(
            card.querySelectorAll(".iso-requirement-match-extras li").length
          ).toBeLessThanOrEqual(2);
          expect(card.querySelector("details")).toBeNull();
          expect(card.textContent).not.toContain(
            link.targetAdditions[language]
          );
          fireEvent.click(
            within(card).getByRole("button", {
              name:
                language === "pt"
                  ? "Preparar as duas ISO"
                  : "Prepare both ISO standards",
            })
          );
          expect(input.onPrepareTogether).toHaveBeenCalledWith(
            standard,
            requirement(standard, family),
            link
          );
          expect(input.onReuseSource).not.toHaveBeenCalled();
          // Endpoint-swapping an inbound link would leave additions for the wrong target.
          expect(
            vi.mocked(input.onPrepareTogether!).mock.calls[0][2].targetAdditions
          ).toEqual(link.targetAdditions);
          cleanup();
        }
      }
    }
  );

  it("shows the exact ISO 9001/14001 card first even when a generic source has a verified offer", () => {
    const securityRequirement = requirement(security, "context");
    const { container } = mount({
      catalog: [quality, security, environment],
      assessments: [
        {
          ...sourceAssessment,
          standardId: security.id,
          requirementId: securityRequirement.id,
          status: "verified",
        },
      ],
      evidence: [document],
    });
    const cards = container.querySelectorAll("article");
    const disclosure = container.querySelector(
      ".iso-requirement-match-others"
    ) as HTMLDetailsElement;
    expect(cards[0].textContent).toContain(
      `ISO 9001 · ${current.clause} ↔ ISO 14001 · ${other.clause}`
    );
    expect(disclosure.open).toBe(false);
    expect(disclosure.contains(cards[0])).toBe(false);
    expect(disclosure.contains(cards[1])).toBe(true);
    expect(
      container.querySelectorAll(".iso-requirement-match > article")
    ).toHaveLength(1);
    expect(disclosure.querySelector("summary")?.textContent).toBe(
      "Outras ligações (1)"
    );
    fireEvent.click(disclosure.querySelector("summary")!);
    expect(disclosure.open).toBe(true);
    expect(cards[1].textContent).toContain(`Possível apoio · ${security.code}`);
  });

  it("uses a registered source with actual document title/version and delegates the inbound offer without saving or copying approval", () => {
    const immutableAssessment = Object.freeze({ ...sourceAssessment });
    const assessments = [immutableAssessment];
    const before = JSON.stringify(assessments);
    const { container, input } = mount({ assessments, evidence: [document] });
    expect(
      screen.getByRole("heading", {
        name: `Já submetido na ISO 14001 · ${other.clause}`,
      })
    ).toBeTruthy();
    const actualLink = screen.getByRole("link", { name: document.title });
    expect(actualLink.getAttribute("href")).toBe(document.sourceUrl);
    expect(actualLink.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText(`Versão ${document.version}`)).toBeTruthy();
    const expected = standardsReuseOffers(
      pairCatalog,
      quality.id,
      current,
      assessments,
      [document],
      NOW
    )[0];
    const inboundActions = connectionActionSummary(expected.link, "pt");
    inboundActions.extraBullets
      .slice(0, 2)
      .forEach(item => expect(screen.getByText(item)).toBeTruthy());
    expect(container.textContent).not.toContain(sourceAssessment.notes);
    expect(container.textContent).not.toContain(sourceAssessment.gap);
    expect(container.textContent).not.toMatch(
      /Fonte verificada|Source verified|Aprovado|Approved/
    );
    expect(
      screen.queryByRole("button", { name: "Preparar as duas ISO" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Usar esta entrega" }));
    expect(input.onReuseSource).toHaveBeenCalledOnce();
    expect(input.onReuseSource).toHaveBeenCalledWith(
      quality,
      current,
      expected
    );
    expect(input.onPrepareTogether).not.toHaveBeenCalled();
    expect(JSON.stringify(assessments)).toBe(before);
    expect(assessments).toHaveLength(1);
    expect(expected.link.targetStandard.id).toBe(quality.id);
  });

  it("finds preexisting ISO 9001 delivery for a current ISO 14001 requirement", () => {
    const assessment = {
      ...sourceAssessment,
      standardId: quality.id,
      requirementId: current.id,
    };
    const { input } = mount({
      standard: environment,
      requirement: other,
      assessments: [assessment],
      evidence: [document],
    });
    expect(
      screen.getByRole("heading", {
        name: `Já submetido na ISO 9001 · ${current.clause}`,
      })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Usar esta entrega" }));
    expect(vi.mocked(input.onReuseSource!).mock.calls[0][0]).toBe(environment);
    expect(vi.mocked(input.onReuseSource!).mock.calls[0][1]).toBe(other);
    expect(
      vi.mocked(input.onReuseSource!).mock.calls[0][2].link.sourceStandard.id
    ).toBe(quality.id);
  });

  it("keeps one actual document visible and tucks further documents away without dropping their IDs from the offer", () => {
    const second = {
      ...document,
      id: 72,
      title: "Mapa de interfaces",
      version: null,
    };
    const { container, input } = mount({
      assessments: [{ ...sourceAssessment, evidenceIdsJson: "[71,72]" }],
      evidence: [document, second],
    });
    const details = container.querySelector(
      ".iso-requirement-match-details"
    ) as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")?.textContent).toBe(
      "Mais documentos (1)"
    );
    expect(
      details.contains(screen.getByRole("link", { name: document.title }))
    ).toBe(false);
    expect(details.contains(screen.getByText(second.title))).toBe(true);
    expect(details.textContent).toContain("Versão não indicada");
    fireEvent.click(screen.getByRole("button", { name: "Usar esta entrega" }));
    expect(
      vi
        .mocked(input.onReuseSource!)
        .mock.calls[0][2].documents.map(item => item.id)
    ).toEqual([71, 72]);
  });

  it.each([
    { evidenceIdsJson: "[]", notes: "Notas apenas." },
    { evidenceIdsJson: "[999]" },
    { projectId: 99, scopeKey: "project-99" },
    { status: "not_applicable" as const },
  ])(
    "does not invent delivery from legacy or unavailable source %j",
    change => {
      mount({
        assessments: [{ ...sourceAssessment, ...change }],
        evidence: [document],
      });
      expect(screen.queryByRole("link")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Usar esta entrega" })
      ).toBeNull();
      expect(
        screen.getByRole("button", { name: "Preparar as duas ISO" })
      ).toBeTruthy();
    }
  );

  it.each([
    { validUntil: NOW },
    { validUntil: Number.NaN },
    { sourceUrl: "http://example.org/unsafe" },
    { sourceUrl: "https://user:password@example.org/private" },
    { projectId: 2, scopeKey: "project-2" },
  ])("never displays blocked document metadata %j", change => {
    mount({
      assessments: [sourceAssessment],
      evidence: [{ ...document, ...change }],
    });
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText(document.title)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Usar esta entrega" })
    ).toBeNull();
  });

  it("keeps missing references honest and delegates only available document objects", () => {
    const expired = {
      ...document,
      id: 72,
      title: "Documento expirado",
      validUntil: NOW,
    };
    const { input } = mount({
      assessments: [{ ...sourceAssessment, evidenceIdsJson: "[71,72,999]" }],
      evidence: [document, expired],
    });
    expect(screen.queryByText(expired.title)).toBeNull();
    expect(screen.getByText(/Há referências indisponíveis/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Usar esta entrega" }));
    const offer = vi.mocked(input.onReuseSource!).mock.calls[0][2];
    expect(offer.documents).toEqual([document]);
    expect(offer.unavailableIds).toEqual([72, 999]);
  });

  it.each([false, true])(
    "allows reading but disables write callbacks in read-only mode (offer=%s)",
    withOffer => {
      const { input } = mount({
        canWrite: false,
        assessments: withOffer ? [sourceAssessment] : [],
        evidence: withOffer ? [document] : [],
      });
      const button = screen.getByRole("button", {
        name: withOffer ? "Usar esta entrega" : "Preparar as duas ISO",
      }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(button.title).toBe("Só de leitura");
      if (withOffer)
        expect(screen.getByRole("link", { name: document.title })).toBeTruthy();
      else
        expect(
          screen.getByText(
            "Registar condições de energia, água, clima, comunidade e licenças."
          )
        ).toBeTruthy();
      fireEvent.click(button);
      expect(input.onReuseSource).not.toHaveBeenCalled();
      expect(input.onPrepareTogether).not.toHaveBeenCalled();
    }
  );

  it("defaults to read-only and keeps CTAs disabled when their optional callback is absent", () => {
    const { rerender } = mount({ canWrite: undefined });
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(
      true
    );
    rerender(
      createElement(
        StandardsRequirementMatch,
        props({ onPrepareTogether: undefined })
      )
    );
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(
      true
    );
    rerender(
      createElement(
        StandardsRequirementMatch,
        props({
          assessments: [sourceAssessment],
          evidence: [document],
          onReuseSource: undefined,
        })
      )
    );
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(
      true
    );
  });

  it.each(["pt", "en"] as const)(
    "labels generic same-family links as possible support in %s, with real target evidence",
    language => {
      locale.language = language;
      const { container, input } = mount({ catalog: [quality, security] });
      expect(
        screen.getByRole("heading", {
          name: `${language === "pt" ? "Possível apoio" : "Possible support"} · ${security.code}`,
        })
      ).toBeTruthy();
      expect(container.textContent).toContain(
        language === "pt"
          ? "não demonstra evidência suficiente"
          : "does not establish sufficient evidence"
      );
      const target = requirement(security, "context");
      target.evidence
        .slice(0, 2)
        .forEach(item => expect(screen.getByText(item[language])).toBeTruthy());
      expect(
        screen.queryByRole("button", {
          name: /Preparar as duas ISO|Prepare both ISO standards/,
        })
      ).toBeNull();
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "pt" ? "Preparar em conjunto" : "Prepare together",
        })
      );
      expect(
        vi.mocked(input.onPrepareTogether!).mock.calls[0][2].explicit
      ).toBe(false);
    }
  );

  it("does not promote fabricated same-family requirement IDs to an explicit ISO match", () => {
    const notOriginal = {
      ...environment,
      requirements: [{ ...other, id: "not-the-exact-requirement" }],
    };
    const { input } = mount({ catalog: [quality, notOriginal] });
    expect(
      screen.getByRole("heading", { name: "Possível apoio · ISO 14001" })
    ).toBeTruthy();
    expect(
      screen.getByText("Família comum; não demonstra evidência suficiente.")
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar as duas ISO" })
    );
    expect(vi.mocked(input.onPrepareTogether!).mock.calls[0][2].explicit).toBe(
      false
    );
    expect(
      vi.mocked(input.onPrepareTogether!).mock.calls[0][2].targetRequirement.id
    ).toBe("not-the-exact-requirement");
  });

  it.each(pairCatalog)(
    "keeps inventory a partial opportunity and uses target extras for $code",
    standard => {
      const link = outgoingFor(standard, "inventory");
      const { container, input } = mount({
        standard,
        requirement: requirement(standard, "inventory"),
      });
      expect(link.explicit).toBe(false);
      expect(
        screen.getByRole("heading", {
          name: `Possível apoio · ${link.targetStandard.code}`,
        })
      ).toBeTruthy();
      expect(
        screen.getByText(
          "Sobreposição parcial; não demonstra evidência suficiente."
        )
      ).toBeTruthy();
      const actions = connectionActionSummary(link, "pt");
      expect(container.textContent).toContain(actions.reuseBullets[0]);
      actions.extraBullets
        .slice(0, 2)
        .forEach(item => expect(screen.getByText(item)).toBeTruthy());
      fireEvent.click(
        screen.getByRole("button", { name: "Preparar as duas ISO" })
      );
      expect(input.onPrepareTogether).toHaveBeenCalledWith(
        standard,
        requirement(standard, "inventory"),
        link
      );
    }
  );

  it("localizes submission, actions, version and disclosures while preserving actual metadata", () => {
    locale.language = "en";
    const { container } = mount({
      catalog: STANDARD_CATALOG,
      assessments: [sourceAssessment],
      evidence: [document],
    });
    expect(
      screen.getByRole("heading", {
        name: `Already submitted in ISO 14001 · ${other.clause}`,
      })
    ).toBeTruthy();
    expect(screen.getByText(`Version ${document.version}`)).toBeTruthy();
    expect(screen.getByRole("link", { name: document.title })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Use this submission" })
    ).toBeTruthy();
    expect(
      container.querySelector(".iso-requirement-match-others summary")
        ?.textContent
    ).toMatch(/^Other connections \(\d+\)$/);
    expect(container.textContent).not.toMatch(
      /Já submetido|Possível apoio|Acrescentar para|Base reutilizável|Preparar as duas ISO|não demonstra/
    );
  });

  it("renders nothing with no actual related catalog requirement", () => {
    const { container } = mount({ catalog: [quality] });
    expect(container.textContent).toBe("");
  });
});

describe("StandardsSteps — matches visible in the checkpoint list", () => {
  it("puts one match immediately after each expanded title/status header; open, collapse and filters still work", () => {
    const onOpen = vi.fn();
    const onPrepareTogether = vi.fn();
    const onReuseSource = vi.fn();
    const rows = standardStepRows(quality, [], [], NOW).filter(row =>
      ["context", "leadership"].includes(row.requirement.familyKey)
    );
    const { container } = render(
      createElement(StandardsSteps, {
        standard: quality,
        rows,
        catalog: pairCatalog,
        assessments: [sourceAssessment],
        evidence: [document],
        canWrite: true,
        onOpen,
        onPrepareTogether,
        onReuseSource,
      })
    );
    expect(
      screen.getAllByText(
        "Reutilizar exige adaptação; aprovação independente em cada ISO."
      )
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Expandir todas" }));
    expect(container.querySelectorAll(".std-checkpoint")).toHaveLength(2);
    for (const checkpoint of container.querySelectorAll(".std-checkpoint")) {
      const header = checkpoint.querySelector(
        ".iso-requirement-checkpoint-header"
      )!;
      const match = checkpoint.querySelector(".iso-requirement-match")!;
      expect(header.querySelector("h5")).toBeTruthy();
      expect(header.querySelector(".std-checkpoint-status")).toBeTruthy();
      expect(header.nextElementSibling).toBe(match);
      expect(match.closest("details")).toBeNull();
      expect(match.querySelectorAll(":scope > article")).toHaveLength(1);
    }
    fireEvent.click(
      screen.getByRole("button", {
        name: `Abrir requisito: ${current.title.pt}`,
      })
    );
    expect(onOpen).toHaveBeenCalledWith(quality, current);
    fireEvent.click(screen.getByRole("button", { name: "Usar esta entrega" }));
    expect(vi.mocked(onReuseSource).mock.calls[0].slice(0, 2)).toEqual([
      quality,
      current,
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar as duas ISO" })
    );
    expect(vi.mocked(onPrepareTogether).mock.calls[0][0]).toBe(quality);
    fireEvent.click(screen.getByRole("button", { name: "Recolher todas" }));
    expect(container.querySelector(".iso-requirement-match")).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: current.title.pt },
    });
    expect(container.querySelectorAll(".std-checkpoint")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Usar esta entrega" })
    ).toBeTruthy();
  });

  it("keeps legacy optional props and onOpen compatible without inventing matches", () => {
    const onOpen = vi.fn();
    const { container } = render(
      createElement(StandardsSteps, {
        standard: quality,
        rows: standardStepRows(quality, [], [], NOW).slice(0, 1),
        evidence: [],
        onOpen,
      })
    );
    expect(container.querySelector(".iso-requirement-match")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: `Abrir requisito: ${current.title.pt}`,
      })
    );
    expect(onOpen).toHaveBeenCalledWith(quality, current);
  });

  it("localizes the single adaptation hint and preserves read-only opening", () => {
    locale.language = "en";
    const onOpen = vi.fn();
    render(
      createElement(StandardsSteps, {
        standard: quality,
        rows: standardStepRows(quality, [], [], NOW).slice(0, 1),
        evidence: [],
        catalog: pairCatalog,
        assessments: [],
        canWrite: false,
        onPrepareTogether: vi.fn(),
        onOpen,
      })
    );
    expect(
      screen.getAllByText(
        "Reuse requires adaptation; approval is independent in each ISO."
      )
    ).toHaveLength(1);
    expect(
      (
        screen.getByRole("button", {
          name: "Prepare both ISO standards",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", {
        name: `Open checkpoint: ${current.title.en}`,
      })
    );
    expect(onOpen).toHaveBeenCalledWith(quality, current);
  });

  it("uses scoped responsive semantic styling and readable type without mini tables", () => {
    const css = readFileSync(
      "client/src/components/standards/iso-requirement-match.css",
      "utf8"
    );
    expect(css).toContain("var(--card)");
    expect(css).toContain("var(--card-foreground)");
    expect(css).toContain("var(--primary-foreground)");
    expect(css).toContain("var(--muted-foreground)");
    expect(css).toContain(":focus-visible");
    // The simplified root loads later; its legacy two-column rule must not
    // squeeze this whole checkpoint preview into the status column.
    expect(css).toContain(
      ".std-simple-root .std-steps-workspace .std-checkpoint.iso-requirement-checkpoint"
    );
    expect(css).toContain(
      ".std-simple-root .iso-requirement-checkpoint-header .std-checkpoint-open"
    );
    expect(css).toContain("@media (max-width: 700px)");
    const sizes = [...css.matchAll(/font-size:\s*(\d+)px/g)].map(match =>
      Number(match[1])
    );
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every(size => size >= 13)).toBe(true);
    const { container } = mount();
    expect(container.querySelector("table")).toBeNull();
  });
});
