// @vitest-environment jsdom
import React, { createElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import { connectionActionSummary } from "../shared/standards-connection-actions";
import { standardsReuseLinks } from "../shared/standards-reuse";
import {
  standardsSynergyCandidates,
  synergyCandidateKey,
  type JointAssessmentRecord,
  type StandardsSynergyCandidate,
} from "../shared/standards-synergy";
import type {
  StandardDefinition,
  StandardEvidence,
} from "../shared/standards-types";
import { standardsSynergyText } from "../client/src/lib/standards-synergy-text";
import {
  StandardsJointActions,
  standardsJointActionsText,
  type StandardsJointActionsProps,
  type StandardsJointDrafts,
} from "../client/src/components/standards/StandardsJointActions";

const ui = vi.hoisted(() => ({ language: "pt" as "pt" | "en" }));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
const environment = STANDARD_CATALOG.find(item => item.id === "iso-14001")!;
const quality = STANDARD_CATALOG.find(item => item.id === "iso-9001")!;
const primaryRequirement = environment.requirements.find(
  item => item.familyKey === "context"
)!;
const qualityRequirement = quality.requirements.find(
  item => item.familyKey === "context"
)!;
const candidates = standardsSynergyCandidates(
  STANDARD_CATALOG,
  environment.id,
  primaryRequirement
);
const qualityCandidate = candidates.find(
  item => item.standard.id === quality.id
)!;
const qualityKey = synergyCandidateKey(quality.id, qualityRequirement.id);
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
const primaryNotes =
  "Resposta da revisão principal, a adaptar à revisão da qualidade.";
function draft(
  candidate = qualityCandidate,
  patch: Partial<JointAssessmentRecord> = {}
): JointAssessmentRecord {
  return {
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
    ...patch,
  };
}
function mount(
  overrides: Partial<StandardsJointActionsProps> = {},
  source: StandardDefinition = environment
) {
  const sourceRequirement = source.requirements.find(
    item => item.familyKey === "context"
  )!;
  const onSelect = vi.fn();
  const onUpdate = vi.fn();
  const onBatchConfirm = vi.fn();
  function Harness() {
    const [targets, setTargets] = useState<StandardsJointDrafts>(
      overrides.targets || {}
    );
    const [confirmed, setConfirmed] = useState(
      overrides.batchConfirmed || false
    );
    return createElement(StandardsJointActions, {
      candidates: standardsSynergyCandidates(
        STANDARD_CATALOG,
        source.id,
        sourceRequirement
      ),
      assessments: [],
      plans: [],
      evidence: [document],
      sharedEvidenceIds: [10],
      disabled: false,
      editable: true,
      canConfirmBatch: false,
      attempted: false,
      sourceStandardId: source.id,
      sourceRequirement,
      catalog: STANDARD_CATALOG,
      primaryNotes,
      ...overrides,
      targets,
      batchConfirmed: confirmed,
      onSelect: (candidate, selected) => {
        onSelect(candidate, selected);
        const key = synergyCandidateKey(
          candidate.standard.id,
          candidate.requirement.id
        );
        setTargets(previous => {
          const next = { ...previous };
          if (selected) next[key] = draft(candidate);
          else delete next[key];
          return next;
        });
        setConfirmed(false);
      },
      onUpdate: (key, update) => {
        onUpdate(key, update);
        setTargets(previous => ({
          ...previous,
          [key]: {
            ...previous[key],
            ...update,
            humanConfirmed:
              Object.keys(update).length === 1 && "humanConfirmed" in update
                ? update.humanConfirmed === true
                : false,
          },
        }));
        setConfirmed(false);
      },
      onBatchConfirm: value => {
        onBatchConfirm(value);
        setConfirmed(value);
      },
    });
  }
  return {
    ...render(createElement(Harness)),
    onSelect,
    onUpdate,
    onBatchConfirm,
  };
}
const targetArticle = (code = quality.code) =>
  screen.getByRole("article", { name: new RegExp(`^${code} ·`) });
const destination = () =>
  screen.getByRole("combobox", {
    name: standardsJointActionsText.destination[ui.language],
  }) as HTMLSelectElement;
const includeTarget = (code = quality.code) =>
  screen.getByRole("checkbox", {
    name: standardsJointActionsText.include[ui.language].replace(
      "{code}",
      code
    ),
  });
const targetConfirm = (code = quality.code) =>
  within(targetArticle(code)).getByRole("checkbox", {
    name: new RegExp(
      ui.language === "pt" ? "Revi pessoalmente" : "I personally reviewed"
    ),
  }) as HTMLButtonElement;
const batchConfirm = () =>
  screen.getByRole("checkbox", {
    name: standardsSynergyText.batchConfirm[ui.language],
  }) as HTMLButtonElement;
async function expand() {
  await userEvent.click(
    screen.getByText(standardsJointActionsText.heading[ui.language])
  );
  await waitFor(() => expect(destination()).toBeTruthy());
}
async function chooseQuality() {
  await expand();
  await userEvent.click(includeTarget());
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  ui.language = "pt";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("StandardsJointActions", () => {
  it("starts as a closed action disclosure without a destination list or draft callbacks", () => {
    const result = mount();
    expect(
      result.container
        .querySelector(".joint-action-disclosure")
        ?.hasAttribute("open")
    ).toBe(false);
    expect(screen.getByText("Aplicar também noutra ISO")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("article")).toBeNull();
    expect(result.onSelect).not.toHaveBeenCalled();
    expect(result.onUpdate).not.toHaveBeenCalled();
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
  });

  it("prefers ISO 9001 after expansion and uses the directional short actions", async () => {
    mount();
    await expand();
    expect(destination().value).toBe(quality.id);
    expect(
      screen
        .getAllByRole("article")
        .every(item =>
          item.getAttribute("aria-label")?.startsWith(quality.code)
        )
    ).toBe(true);
    expect(
      within(targetArticle()).getByText(
        `ISO 14001 · ${primaryRequirement.clause} → ISO 9001 · ${qualityRequirement.clause}`
      )
    ).toBeTruthy();
    const link = standardsReuseLinks(
      STANDARD_CATALOG,
      quality.id,
      qualityRequirement
    ).find(
      item =>
        item.sourceStandard.id === environment.id &&
        item.sourceRequirement.id === primaryRequirement.id
    )!;
    const actions = connectionActionSummary(link, "pt");
    for (const item of [...actions.reuseBullets, ...actions.extraBullets])
      expect(within(targetArticle()).getByText(item)).toBeTruthy();
    expect(targetArticle().querySelector("details")?.open).toBe(false);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("prefers ISO 14001 for an ISO 9001 primary", async () => {
    mount({}, quality);
    await expand();
    expect(destination().value).toBe(environment.id);
    expect(
      screen
        .getAllByRole("article")
        .every(item =>
          item.getAttribute("aria-label")?.startsWith(environment.code)
        )
    ).toBe(true);
  });

  it("chooses the target without copying checks, notes, approval or batch confirmation", async () => {
    const result = mount();
    await chooseQuality();
    expect(result.onSelect).toHaveBeenCalledWith(qualityCandidate, true);
    expect(result.onUpdate).not.toHaveBeenCalled();
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
    for (const item of qualityRequirement.evidence)
      expect(
        within(targetArticle())
          .getByRole("checkbox", { name: item.pt })
          .getAttribute("aria-checked")
      ).toBe("false");
    expect(
      (
        within(targetArticle()).getByLabelText(
          "Conclusão própria para ISO 9001"
        ) as HTMLTextAreaElement
      ).value
    ).toBe("");
    expect(targetConfirm().disabled).toBe(true);
    expect(targetConfirm().getAttribute("aria-checked")).toBe("false");
    expect(batchConfirm().disabled).toBe(true);
    const details = targetArticle().querySelectorAll("details");
    expect(Array.from(details).every(item => !item.open)).toBe(true);
    const sources = targetArticle().querySelector("details")!;
    expect(
      within(sources)
        .getByRole("link", { name: document.title })
        .getAttribute("href")
    ).toBe(document.sourceUrl);
  });

  it("enables independent confirmation only after every item and a valid conclusion", async () => {
    const result = mount();
    await chooseQuality();
    for (const item of qualityRequirement.evidence)
      await userEvent.click(
        within(targetArticle()).getByRole("checkbox", { name: item.pt })
      );
    expect(targetConfirm().disabled).toBe(true);
    fireEvent.change(
      within(targetArticle()).getByLabelText("Conclusão própria para ISO 9001"),
      {
        target: {
          value: "Revisão independente com fontes válidas para a qualidade.",
        },
      }
    );
    expect(targetConfirm().disabled).toBe(false);
    expect(targetConfirm().getAttribute("aria-checked")).toBe("false");
    await userEvent.click(targetConfirm());
    expect(result.onUpdate).toHaveBeenLastCalledWith(qualityKey, {
      humanConfirmed: true,
    });
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
    expect(batchConfirm().disabled).toBe(true);
    await userEvent.click(
      within(targetArticle()).getByRole("checkbox", {
        name: qualityRequirement.evidence[0].pt,
      })
    );
    expect(targetConfirm().disabled).toBe(true);
    expect(targetConfirm().getAttribute("aria-checked")).toBe("false");
  });

  it.each([
    {
      name: "expired sources",
      evidence: [{ ...document, validUntil: Date.now() - 1 }],
      sharedEvidenceIds: [10],
    },
    { name: "unavailable sources", evidence: [], sharedEvidenceIds: [10] },
    {
      name: "empty shared selection",
      evidence: [document],
      sharedEvidenceIds: [],
    },
    {
      name: "non-corporate sources",
      evidence: [{ ...document, projectId: 99, scopeKey: "project:99" }],
      sharedEvidenceIds: [10],
    },
    {
      name: "unsafe source URLs",
      evidence: [{ ...document, sourceUrl: "http://example.org/original" }],
      sharedEvidenceIds: [10],
    },
  ])(
    "blocks confirmation with $name despite complete notes and checklist",
    ({ evidence, sharedEvidenceIds }) => {
      const result = mount({
        evidence,
        sharedEvidenceIds,
        targets: {
          [qualityKey]: draft(qualityCandidate, {
            checkedEvidence: qualityRequirement.evidence.map(
              (_, index) => index
            ),
            notes: "Conclusão própria completa e independente.",
          }),
        },
      });
      expect(targetConfirm().disabled).toBe(true);
      expect(result.onUpdate).not.toHaveBeenCalled();
    }
  );

  it("copies only notes on the explicit button click, then requires independent confirmation", async () => {
    const result = mount();
    await chooseQuality();
    expect(result.onUpdate).not.toHaveBeenCalled();
    await userEvent.click(
      within(targetArticle()).getByRole("button", {
        name: "Usar a resposta acima",
      })
    );
    expect(result.onUpdate).toHaveBeenCalledTimes(1);
    expect(result.onUpdate).toHaveBeenLastCalledWith(qualityKey, {
      notes: primaryNotes,
    });
    expect(
      (
        within(targetArticle()).getByLabelText(
          "Conclusão própria para ISO 9001"
        ) as HTMLTextAreaElement
      ).value
    ).toBe(primaryNotes);
    for (const item of qualityRequirement.evidence)
      expect(
        within(targetArticle())
          .getByRole("checkbox", { name: item.pt })
          .getAttribute("aria-checked")
      ).toBe("false");
    expect(targetConfirm().disabled).toBe(true);
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
  });

  it("does not offer note copying when the optional primary response is absent", async () => {
    mount({ primaryNotes: undefined });
    await chooseQuality();
    expect(
      screen.queryByRole("button", { name: "Usar a resposta acima" })
    ).toBeNull();
  });

  it("retains visible and removable chosen destinations when switching the selector", async () => {
    const result = mount();
    await chooseQuality();
    fireEvent.change(
      within(targetArticle()).getByLabelText("Conclusão própria para ISO 9001"),
      { target: { value: "Rascunho independente da qualidade para manter." } }
    );
    const beforeUpdate = result.onUpdate.mock.calls.length;
    const second = candidates.find(item => item.standard.id !== quality.id)!;
    fireEvent.change(destination(), { target: { value: second.standard.id } });
    expect(targetArticle()).toBeTruthy();
    expect(result.onSelect).toHaveBeenCalledTimes(1);
    expect(result.onUpdate).toHaveBeenCalledTimes(beforeUpdate);
    await userEvent.click(includeTarget(second.standard.code));
    expect(targetArticle(second.standard.code)).toBeTruthy();
    expect(
      (
        within(targetArticle()).getByLabelText(
          "Conclusão própria para ISO 9001"
        ) as HTMLTextAreaElement
      ).value
    ).toBe("Rascunho independente da qualidade para manter.");
    const third = candidates.find(
      item =>
        item.standard.id !== quality.id &&
        item.standard.id !== second.standard.id
    )!;
    fireEvent.change(destination(), { target: { value: third.standard.id } });
    expect(targetArticle()).toBeTruthy();
    expect(targetArticle(second.standard.code)).toBeTruthy();
    await userEvent.click(
      within(
        screen.getByRole("region", { name: "Destinos selecionados" })
      ).getByRole("button", { name: new RegExp(`Retirar ISO 9001`) })
    );
    expect(result.onSelect).toHaveBeenLastCalledWith(qualityCandidate, false);
    expect(screen.queryByRole("article", { name: /^ISO 9001 ·/ })).toBeNull();
    expect(targetArticle(second.standard.code)).toBeTruthy();
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
  });

  it("uses matchingEvidence as wording only and never automatically checks even matching items", async () => {
    const mixed: StandardsSynergyCandidate = {
      ...qualityCandidate,
      matchingEvidence: [{ targetIndex: 0, sourceIndex: 0 }],
      extraEvidence: qualityRequirement.evidence
        .map((_, index) => index)
        .slice(1),
    };
    mount({ candidates: [mixed] });
    await chooseQuality();
    expect(
      within(targetArticle()).getByText("Texto igual à principal")
    ).toBeTruthy();
    expect(
      within(targetArticle()).getAllByText("Confirmar no destino")
    ).toHaveLength(qualityRequirement.evidence.length);
    expect(
      within(targetArticle())
        .getByRole("checkbox", { name: qualityRequirement.evidence[0].pt })
        .getAttribute("aria-checked")
    ).toBe("false");
    expect(targetConfirm().getAttribute("aria-checked")).toBe("false");
  });

  it("preserves the MAX 8 total and one-requirement-per-standard limits", () => {
    const chosen = candidates
      .filter(
        (candidate, index, all) =>
          all.findIndex(item => item.standard.id === candidate.standard.id) ===
          index
      )
      .filter(item => item.standard.id !== quality.id)
      .slice(0, 7);
    mount({
      targets: Object.fromEntries(
        chosen.map(candidate => [
          synergyCandidateKey(candidate.standard.id, candidate.requirement.id),
          draft(candidate),
        ])
      ),
    });
    expect((includeTarget() as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    const duplicate: StandardsSynergyCandidate = {
      ...qualityCandidate,
      requirement: { ...qualityRequirement, id: "second-quality-requirement" },
    };
    mount({
      candidates: [qualityCandidate, duplicate],
      targets: { [qualityKey]: draft() },
    });
    const selectors = screen.getAllByRole("checkbox", {
      name: "Incluir ISO 9001 na mesma submissão",
    }) as HTMLButtonElement[];
    expect(selectors).toHaveLength(2);
    expect(
      selectors.find(item => item.getAttribute("aria-checked") === "false")
        ?.disabled
    ).toBe(true);
    expect(
      selectors.find(item => item.getAttribute("aria-checked") === "true")
        ?.disabled
    ).toBe(false);
  });

  it("delegates the separate batch confirmation only when the parent guard permits it", async () => {
    const ready = draft(qualityCandidate, {
      checkedEvidence: qualityRequirement.evidence.map((_, index) => index),
      notes: "Conclusão própria completa e independente.",
      humanConfirmed: true,
    });
    const result = mount({
      targets: { [qualityKey]: ready },
      canConfirmBatch: true,
    });
    expect(batchConfirm().getAttribute("aria-checked")).toBe("false");
    expect(result.onBatchConfirm).not.toHaveBeenCalled();
    await userEvent.click(batchConfirm());
    expect(result.onBatchConfirm).toHaveBeenCalledWith(true);
    expect(result.onUpdate).not.toHaveBeenCalled();
  });

  it("renders the action dictionary in English and keeps read-only selection unavailable", async () => {
    ui.language = "en";
    mount({ editable: false });
    await expand();
    expect(screen.getByText("Apply to another ISO standard too")).toBeTruthy();
    expect(destination().value).toBe(quality.id);
    expect(screen.getByText("Add for the target")).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: /Include ISO/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Use the answer above" })
    ).toBeNull();
  });
});
