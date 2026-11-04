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
import userEvent from "@testing-library/user-event";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { standardsReuseLinks } from "../shared/standards-reuse";
import {
  standardsSynergyCandidates,
  synergyCandidateKey,
} from "../shared/standards-synergy";
import type {
  StandardDefinition,
  StandardEvidence,
  StandardPlan,
} from "../shared/standards-types";
import { standardsSynergyText } from "../client/src/lib/standards-synergy-text";
import {
  StandardsSynergyPanel,
  type StandardsJointDrafts,
} from "../client/src/components/standards/StandardsSynergyPanel";

const ui = vi.hoisted(() => ({ language: "pt" as "pt" | "en" }));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
const environment = STANDARD_CATALOG.find(item => item.id === "iso-14001")!;
const quality = STANDARD_CATALOG.find(item => item.id === "iso-9001")!;
const document: StandardEvidence = {
  id: 10,
  projectId: null,
  scopeKey: "corporate",
  title: "Fonte da principal",
  familyKey: "context",
  sourceUrl: "https://example.org/original",
  sourceSystem: "SharePoint",
  version: "1",
  owner: "Reviewer",
  validUntil: null,
  createdBy: 7,
};
type PanelProps = React.ComponentProps<typeof StandardsSynergyPanel>;
function mount(overrides: Partial<PanelProps> = {}, source = environment) {
  const sourceRequirement = source.requirements.find(
    item => item.familyKey === "context"
  )!;
  const onSelect = vi.fn();
  const onUpdate = vi.fn();
  const onBatchConfirm = vi.fn();
  function Harness() {
    const [targets, setTargets] = useState<StandardsJointDrafts>({});
    return createElement(StandardsSynergyPanel, {
      candidates: standardsSynergyCandidates(
        STANDARD_CATALOG,
        source.id,
        sourceRequirement
      ),
      targets,
      assessments: [],
      plans: [],
      evidence: [document],
      sharedEvidenceIds: [10],
      disabled: false,
      editable: true,
      batchConfirmed: false,
      canConfirmBatch: false,
      attempted: false,
      sourceStandardId: source.id,
      sourceRequirement,
      catalog: STANDARD_CATALOG,
      onSelect: (candidate, selected) => {
        onSelect(candidate, selected);
        const key = synergyCandidateKey(
          candidate.standard.id,
          candidate.requirement.id
        );
        setTargets(previous => {
          const next = { ...previous };
          if (!selected) delete next[key];
          else
            next[key] = {
              projectId: null,
              standardId: candidate.standard.id,
              requirementId: candidate.requirement.id,
              status: "verified",
              checkedEvidence: [],
              evidenceIds: [10],
              notes: "",
              gap: null,
              responsible: null,
              dueAt: null,
              justification: null,
              humanConfirmed: false,
            };
          return next;
        });
      },
      onUpdate: (key, update) => {
        onUpdate(key, update);
        setTargets(previous => ({
          ...previous,
          [key]: { ...previous[key], ...update },
        }));
      },
      onBatchConfirm,
      ...overrides,
    });
  }
  const result = render(createElement(Harness));
  return { ...result, onSelect, onUpdate, onBatchConfirm, sourceRequirement };
}
const destination = () =>
  screen.getByRole("combobox", {
    name: "Norma de destino",
  }) as HTMLSelectElement;
const targetArticle = (code: string) =>
  screen.getByRole("article", {
    name: new RegExp(`Pode também apoiar ${code}`),
  });
const selectTarget = (code: string) =>
  screen.getByRole("checkbox", { name: new RegExp(`Incluir ${code}`) });
const targetRegion = (code: string) =>
  screen.getByRole("region", {
    name: new RegExp(`Revisão independente · ${code}`),
  });

beforeEach(() => {
  vi.stubGlobal("React", React);
  ui.language = "pt";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Outgoing ISO synergy panel", () => {
  it("defaults to ISO 9001 for an ISO 14001 primary and shows only that destination", () => {
    mount();
    expect(destination().value).toBe("iso-9001");
    expect(
      screen.getByRole("heading", { name: "Completar também outra ISO" })
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole("article")
        .every(article =>
          article.getAttribute("aria-label")?.includes("ISO 9001")
        )
    ).toBe(true);
    expect(
      screen.getByText("O que já estás a preparar na principal")
    ).toBeTruthy();
    expect(screen.getByText("O que pode ser aproveitado")).toBeTruthy();
    expect(screen.getByText("O que acrescentar para ISO 9001")).toBeTruthy();
    expect(
      screen.getByText(/Fontes selecionadas na principal: 1/)
    ).toBeTruthy();
  });

  it("uses the actual directional common basis and quality additions from the primary link", () => {
    const { sourceRequirement } = mount();
    const requirement = quality.requirements.find(
      item => item.familyKey === "context"
    )!;
    const link = standardsReuseLinks(
      STANDARD_CATALOG,
      quality.id,
      requirement
    ).find(
      item =>
        item.sourceStandard.id === environment.id &&
        item.sourceRequirement.id === sourceRequirement.id
    )!;
    expect(screen.getByText(link.commonBasis.pt)).toBeTruthy();
    expect(screen.getByText(link.targetAdditions.pt)).toBeTruthy();
    expect(
      screen.getByText(`ISO 14001 · cláusula ${sourceRequirement.clause}`)
    ).toBeTruthy();
    expect(
      screen.getByText(
        `Pode também apoiar ISO 9001 · cláusula ${requirement.clause}`
      )
    ).toBeTruthy();
  });

  it("defaults to ISO 14001 for ISO 9001 and uses environmental additions rather than the reverse direction", () => {
    const { sourceRequirement } = mount({}, quality);
    expect(destination().value).toBe(environment.id);
    const requirement = environment.requirements.find(
      item => item.familyKey === "context"
    )!;
    const link = standardsReuseLinks(
      STANDARD_CATALOG,
      environment.id,
      requirement
    ).find(
      item =>
        item.sourceStandard.id === quality.id &&
        item.sourceRequirement.id === sourceRequirement.id
    )!;
    expect(screen.getByText(link.targetAdditions.pt)).toBeTruthy();
    expect(screen.getByText("O que acrescentar para ISO 14001")).toBeTruthy();
  });

  it("defaults to the first selected corporate preparation plan for another primary", () => {
    const primary = STANDARD_CATALOG.find(item => item.id === "iso-27001")!;
    const plan: StandardPlan = {
      id: 1,
      scopeKey: "corporate",
      standardId: environment.id,
      selected: true,
      mode: "unscheduled",
      targetYear: null,
      targetAt: null,
      responsible: null,
      notes: null,
      startedAt: null,
      updatedBy: 7,
      updatedAt: new Date(),
    };
    mount({ plans: [plan] }, primary);
    expect(destination().value).toBe(environment.id);
  });

  it("keeps all expected items and long guidance in closed details until a target is selected", async () => {
    mount();
    const article = targetArticle("ISO 9001");
    const preview = article.querySelector("details")!;
    expect(preview.open).toBe(false);
    const requirement = quality.requirements.find(
      item => item.familyKey === "context"
    )!;
    for (const item of requirement.evidence) {
      expect(within(preview).getByText(item.pt)).toBeTruthy();
    }
    expect(within(preview).getByText(requirement.guideline.pt)).toBeTruthy();
    await userEvent.click(selectTarget("ISO 9001"));
    for (const item of requirement.evidence) {
      expect(
        within(targetArticle("ISO 9001"))
          .getByRole("checkbox", { name: item.pt })
          .getAttribute("aria-checked")
      ).toBe("false");
    }
    expect(targetArticle("ISO 9001").querySelector("details")?.open).toBe(true);
    expect(
      within(targetRegion("ISO 9001")).getByRole("checkbox", {
        name: /Revi pessoalmente TODOS/,
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("checkbox", {
        name: standardsSynergyText.batchConfirm.pt,
      })
    ).toBeTruthy();
  });

  it("changes visibility only and restores independent notes and checklist drafts via the selected list", async () => {
    const result = mount();
    await userEvent.click(selectTarget("ISO 9001"));
    const requirement = quality.requirements.find(
      item => item.familyKey === "context"
    )!;
    await userEvent.click(
      within(targetArticle("ISO 9001")).getByRole("checkbox", {
        name: requirement.evidence[0].pt,
      })
    );
    fireEvent.change(
      within(targetRegion("ISO 9001")).getByLabelText(/Conclusão própria/),
      {
        target: { value: "Conclusão independente do requisito da qualidade." },
      }
    );
    const beforeSelect = result.onSelect.mock.calls.length;
    const beforeUpdate = result.onUpdate.mock.calls.length;
    const otherOption = Array.from(destination().options).find(
      option => option.value !== quality.id
    )!;
    fireEvent.change(destination(), { target: { value: otherOption.value } });
    expect(
      screen.queryByRole("article", { name: /Pode também apoiar ISO 9001/ })
    ).toBeNull();
    expect(
      screen.getByText(/1 destino\(s\) selecionado\(s\) noutra norma/)
    ).toBeTruthy();
    expect(result.onSelect).toHaveBeenCalledTimes(beforeSelect);
    expect(result.onUpdate).toHaveBeenCalledTimes(beforeUpdate);
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
    await userEvent.click(
      within(
        screen.getByRole("region", { name: "Destinos selecionados" })
      ).getByRole("button", { name: /ISO 9001/ })
    );
    expect(destination().value).toBe(quality.id);
    expect(
      (
        within(targetRegion("ISO 9001")).getByLabelText(
          /Conclusão própria/
        ) as HTMLTextAreaElement
      ).value
    ).toBe("Conclusão independente do requisito da qualidade.");
    expect(
      within(targetArticle("ISO 9001"))
        .getByRole("checkbox", { name: requirement.evidence[0].pt })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(
      within(targetRegion("ISO 9001"))
        .getByRole("checkbox", { name: /Revi pessoalmente TODOS/ })
        .getAttribute("aria-checked")
    ).toBe("false");
  });

  it("selection alone does not confirm the target or batch, and keeps original source references", async () => {
    const result = mount();
    await userEvent.click(selectTarget("ISO 9001"));
    expect(result.onSelect).toHaveBeenCalledOnce();
    expect(result.onUpdate).not.toHaveBeenCalled();
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
    const region = targetRegion("ISO 9001");
    expect(
      (
        within(region).getByLabelText(
          /Conclusão própria/
        ) as HTMLTextAreaElement
      ).value
    ).toBe("");
    const confirmation = within(region).getByRole("checkbox", {
      name: /Revi pessoalmente TODOS/,
    }) as HTMLButtonElement;
    expect(confirmation.disabled).toBe(true);
    expect(confirmation.getAttribute("aria-checked")).toBe("false");
    expect(
      within(region)
        .getByRole("link", { name: document.title })
        .getAttribute("href")
    ).toBe(document.sourceUrl);
    expect(
      (
        screen.getByRole("checkbox", {
          name: standardsSynergyText.batchConfirm.pt,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });

  it("accepts legacy callers without the new optional props and falls back to the first candidate", () => {
    const result = mount({
      sourceStandardId: undefined,
      sourceRequirement: undefined,
      catalog: undefined,
    });
    const first = standardsSynergyCandidates(
      STANDARD_CATALOG,
      environment.id,
      result.sourceRequirement
    )[0];
    expect(destination().value).toBe(first.standard.id);
    expect(
      screen.getByText(standardsSynergyText.basisFallback.pt)
    ).toBeTruthy();
    expect(screen.getByText("Requisito principal desta revisão")).toBeTruthy();
  });

  it("does not infer equivalence when two unrelated families have the same clause number", () => {
    const sourceRequirement = environment.requirements.find(
      item => item.familyKey === "context"
    )!;
    const unrelated: StandardDefinition = {
      ...quality,
      id: "unrelated",
      code: "ISO Unrelated",
      requirements: [
        {
          ...quality.requirements[0],
          id: "unrelated-requirement",
          clause: sourceRequirement.clause,
          familyKey: "leadership",
        },
      ],
    };
    mount({
      catalog: [environment, unrelated],
      candidates: [
        {
          standard: unrelated,
          requirement: unrelated.requirements[0],
          matchingEvidence: [],
          extraEvidence: [0],
        },
      ],
    });
    expect(
      screen.getByText(standardsSynergyText.basisFallback.pt)
    ).toBeTruthy();
    expect(
      screen.getByText(/mesmo número de cláusula não demonstram equivalência/)
    ).toBeTruthy();
  });

  it("preserves saved assessment badges and keeps read-only selection unavailable", () => {
    mount({ editable: false });
    expect(
      within(targetArticle("ISO 9001")).getByText("Por iniciar")
    ).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: /Incluir/ })).toBeNull();
    expect(destination()).toBeTruthy();
  });

  it("renders the new explanatory vocabulary in English", () => {
    ui.language = "en";
    mount();
    expect(
      screen.getByRole("heading", { name: standardsSynergyText.heading.en })
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Target standard" })
    ).toBeTruthy();
    expect(
      screen.getByText(standardsSynergyText.primaryPreparing.en)
    ).toBeTruthy();
    expect(
      screen.getByText(standardsSynergyText.reusableBasis.en)
    ).toBeTruthy();
    expect(screen.getByText("What to add for ISO 9001")).toBeTruthy();
  });
});
