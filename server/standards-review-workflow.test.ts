// @vitest-environment jsdom
import React, { createElement } from "react";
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
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
} from "../shared/standards-types";
import {
  guidelineOutline,
  reviewInitialTab,
  reviewText,
  standardsReviewText,
} from "../client/src/lib/standards-review-text";

const ui = vi.hoisted(() => ({
  language: "pt",
  save: vi.fn(),
  analyse: vi.fn(),
  extract: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      saveAssessment: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.save }),
      },
      saveJointAssessments: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
      analyse: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.analyse }),
      },
      extractPdf: {
        useMutation: () => ({ isPending: false, mutateAsync: ui.extract }),
      },
    },
  },
}));
import { StandardsReview } from "../client/src/components/standards/StandardsReview";

const standard: StandardDefinition = {
  id: "workflow-fixture",
  code: "ISO Fixture",
  edition: "Fixture edition",
  kind: "guidance",
  title: { pt: "Norma de teste", en: "Test standard" },
  domain: { pt: "Gestão", en: "Management" },
  summary: { pt: "Resumo de teste", en: "Test summary" },
  scopeNote: {
    pt: "Guia original, não é o texto normativo.",
    en: "Original guide, not normative text.",
  },
  sources: [
    { title: "Catalogue source", url: "https://example.org/catalogue" },
  ],
  requirements: [
    {
      id: "scope",
      clause: "4 — Context",
      familyKey: "context",
      title: { pt: "Rever o âmbito corporativo", en: "Review corporate scope" },
      overview: {
        pt: "Definir os limites e interfaces existentes.",
        en: "Define existing boundaries and interfaces.",
      },
      guideline: {
        pt: "Escrever em secções: finalidade; limites; interfaces; responsável e revisão.",
        en: "Write sections for purpose; boundaries; interfaces; owner and review.",
      },
      evidence: [
        { pt: "Mapa de interfaces", en: "Interface map" },
        { pt: "Declaração de âmbito", en: "Scope statement" },
      ],
      priority: "high",
      phase: "strategy",
    },
  ],
};
const document: StandardEvidence = {
  id: 10,
  projectId: null,
  familyKey: "context",
  title: "Corporate original",
  sourceUrl: "https://example.org/original",
  sourceSystem: "SharePoint",
  version: "2",
  owner: "Human reviewer",
  validUntil: null,
  createdBy: 5,
};
const saved: StandardAssessment = {
  projectId: null,
  standardId: standard.id,
  requirementId: "scope",
  status: "in_progress",
  checkedEvidenceJson: "[0,1]",
  evidenceIdsJson: "[10]",
  notes: "Saved human conclusion about source suitability.",
  gap: "Saved action to close the remaining gap.",
  responsible: "Original owner",
  dueAt: Date.UTC(2026, 11, 10),
  justification: null,
  reviewedBy: 5,
  reviewedAt: Date.UTC(2026, 10, 1),
};
function mount(
  overrides: Partial<React.ComponentProps<typeof StandardsReview>> = {}
) {
  const props = {
    projectId: null,
    standard,
    requirement: standard.requirements[0],
    assessment: undefined,
    evidence: [document],
    canWrite: true,
    onClose: vi.fn(),
    onSaved: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(createElement(StandardsReview, props));
  return props;
}
async function openTab(name: string) {
  await userEvent.click(screen.getByRole("tab", { name, exact: true }));
}
async function openChecklist() {
  const summary = screen.getByText(
    /3\. Confirmar as evidências antes de concluir/
  );
  if (!summary.closest("details")!.open) await userEvent.click(summary);
}
const statusInput = () => screen.getByLabelText(/Estado · Estado do rascunho/);
const humanCheckbox = () =>
  screen.getByRole("checkbox", { name: /Revi pessoalmente/ });

beforeEach(() => {
  vi.stubGlobal("React", React);
  ui.language = "pt";
  vi.clearAllMocks();
  ui.save.mockResolvedValue({ success: true });
  ui.analyse.mockResolvedValue({
    summary: "Assistive result",
    findings: [],
    limitation: "No certification",
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Review-only bilingual vocabulary and source guidance", () => {
  it("provides Portuguese and English for every review label", () => {
    for (const entry of Object.values(standardsReviewText)) {
      expect(entry.pt.trim()).not.toBe("");
      expect(entry.en.trim()).not.toBe("");
    }
    expect(reviewText("en")("confirmedCount", { count: 1, total: 2 })).toBe(
      "1 of 2 items confirmed"
    );
    expect(reviewInitialTab("review")).toBe("assessment");
    expect(reviewInitialTab("analysis")).toBe("analysis");
  });
  it("uses only verbatim semicolon-delimited topics, without invented headings", () => {
    const guidance = standard.requirements[0].guideline.pt;
    expect(guidelineOutline(guidance).join("; ")).toBe(guidance);
    expect(guidelineOutline("Um guia sem lista.")).toEqual([]);
    expect(guidelineOutline("Dois; tópicos")).toEqual([]);
    expect(guidelineOutline("First; ; second; third")).toEqual([
      "First",
      "second",
      "third",
    ]);
  });
});

describe("Compact corporate review workflow", () => {
  it("opens the existing review entry point on work, with three accessible tabs", async () => {
    mount();
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(
      screen
        .getByRole("tab", { name: "Trabalhar neste ponto" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen.getByRole("dialog").getAttribute("aria-labelledby")
    ).toBeTruthy();
    expect(
      screen.getByRole("dialog").getAttribute("aria-describedby")
    ).toBeTruthy();
    expect(screen.getByText(standard.requirements[0].overview.pt)).toBeTruthy();
    expect(screen.getByLabelText("Notas e conclusão da revisão")).toBeTruthy();
    expect(
      screen.getByRole("checkbox", { name: "Corporate original" })
    ).toBeTruthy();
    expect(
      screen
        .getByText(/3\. Confirmar as evidências antes de concluir/)
        .closest("details")!.open
    ).toBe(false);
    expect(
      screen.queryByRole("region", { name: "Última avaliação" })
    ).toBeNull();
    await openTab("Ajuda e histórico");
    await userEvent.click(
      screen.getByText("Âmbito e limites · Fontes oficiais")
    );
    expect(
      screen
        .getByRole("link", { name: "Catalogue source" })
        .getAttribute("href")
    ).toBe(standard.sources[0].url);
    expect(screen.getByText(/ISO Fixture · 4 — Context/)).toBeTruthy();
    expect(
      screen.getByText(standard.requirements[0].guideline.pt)
    ).toBeTruthy();
    expect(screen.queryByLabelText(/Notas e conclusão/)).toBeNull();
    await openTab("Trabalhar neste ponto");
    await openChecklist();
    expect(
      screen.getByRole("checkbox", { name: "Mapa de interfaces" })
    ).toBeTruthy();
    expect(
      screen.getByRole("checkbox", { name: "Corporate original" })
    ).toBeTruthy();
    expect(screen.getByLabelText("Notas e conclusão da revisão")).toBeTruthy();
  });
  it("supports keyboard tab navigation", async () => {
    mount();
    const selected = screen.getByRole("tab", { name: "Trabalhar neste ponto" });
    selected.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() =>
      expect(
        screen
          .getByRole("tab", { name: "Ajuda e histórico" })
          .getAttribute("aria-selected")
      ).toBe("true")
    );
  });
  it("keeps saved conclusions, actions, reviewer and date separate from edits", async () => {
    mount({ assessment: saved });
    expect(
      screen.queryByRole("region", { name: "Última avaliação" })
    ).toBeNull();
    await openTab("Ajuda e histórico");
    const summary = screen.getByRole("region", { name: "Última avaliação" });
    expect(within(summary).getByText(saved.notes!)).toBeTruthy();
    expect(within(summary).getByText(saved.gap!)).toBeTruthy();
    expect(within(summary).getByText("#5")).toBeTruthy();
    await openTab("Trabalhar neste ponto");
    fireEvent.change(screen.getByLabelText("Notas e conclusão da revisão"), {
      target: { value: "An edited conclusion not yet saved." },
    });
    await openTab("Ajuda e histórico");
    const savedSummary = screen.getByRole("region", {
      name: "Última avaliação",
    });
    expect(
      screen.getAllByRole("region", { name: "Última avaliação" })
    ).toHaveLength(1);
    expect(within(savedSummary).getByText(saved.notes!)).toBeTruthy();
    expect(
      within(savedSummary).queryByText("An edited conclusion not yet saved.")
    ).toBeNull();
    expect(ui.save).not.toHaveBeenCalled();
  });
  it.each(["not_started", "in_progress", "under_review"] as const)(
    "saves %s preparation without checklist, evidence or human approval",
    async status => {
      const props = mount();
      fireEvent.change(statusInput(), { target: { value: status } });
      await userEvent.click(
        screen.getByRole("button", { name: "Guardar avaliação", exact: true })
      );
      await waitFor(() =>
        expect(ui.save).toHaveBeenCalledWith(
          expect.objectContaining({
            projectId: null,
            standardId: standard.id,
            requirementId: "scope",
            status,
            checkedEvidence: [],
            evidenceIds: [],
            notes: null,
          })
        )
      );
      expect(props.onSaved).toHaveBeenCalledOnce();
      expect(props.onClose).toHaveBeenCalledOnce();
    }
  );
  it("retains and trims every editable field across help and work", async () => {
    mount({ assessment: saved });
    fireEvent.change(screen.getByLabelText("Responsável"), {
      target: { value: " New owner " },
    });
    fireEvent.change(screen.getByLabelText("Prazo"), {
      target: { value: "2027-01-10" },
    });
    fireEvent.change(screen.getByLabelText("Notas e conclusão da revisão"), {
      target: { value: " Updated human conclusion. " },
    });
    fireEvent.change(screen.getByLabelText("Lacuna / ação de fecho"), {
      target: { value: " Updated closure action. " },
    });
    await openTab("Ajuda e histórico");
    await openTab("Trabalhar neste ponto");
    await openChecklist();
    expect(
      screen
        .getByRole("checkbox", { name: "Mapa de interfaces" })
        .getAttribute("aria-checked")
    ).toBe("true");
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({
          responsible: "New owner",
          notes: "Updated human conclusion.",
          gap: "Updated closure action.",
          dueAt: expect.any(Number),
          checkedEvidence: [0, 1],
          evidenceIds: [10],
        })
      )
    );
  });
  it("preserves justification validation and routes a failed save back to work", async () => {
    mount();
    fireEvent.change(statusInput(), { target: { value: "not_applicable" } });
    await openTab("Ajuda e histórico");
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("tab", { name: "Trabalhar neste ponto" })
        .getAttribute("aria-selected")
    ).toBe("true");
    fireEvent.change(
      screen.getByLabelText("Justificação da não aplicabilidade"),
      { target: { value: " A documented scope-based exclusion. " } }
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "not_applicable",
          justification: "A documented scope-based exclusion.",
        })
      )
    );
  });
  it("opens the evidence checklist in work without persisting or auto-checking", async () => {
    mount();
    await userEvent.click(
      screen.getByRole("button", { name: "Verificar requisito", exact: true })
    );
    expect(
      screen
        .getByRole("tab", { name: "Trabalhar neste ponto" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect(
      screen
        .getByText(/3\. Confirmar as evidências antes de concluir/)
        .closest("details")!.open
    ).toBe(true);
    expect(
      screen
        .getByRole("checkbox", { name: "Mapa de interfaces" })
        .getAttribute("aria-checked")
    ).toBe("false");
    expect(
      screen
        .getByRole("checkbox", { name: "Corporate original" })
        .getAttribute("aria-checked")
    ).toBe("false");
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar verificação", exact: true })
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain(
      reviewText("pt")("missingChecklist")
    );
  });
  it("requires complete checklist, current sources, sufficient notes and fresh human confirmation", async () => {
    mount();
    await userEvent.click(
      screen.getByRole("button", { name: "Verificar requisito", exact: true })
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Corporate original" })
    );
    expect(
      screen
        .getByRole("checkbox", { name: "Mapa de interfaces" })
        .getAttribute("aria-checked")
    ).toBe("false");
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Mapa de interfaces" })
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Declaração de âmbito" })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar verificação", exact: true })
    );
    expect(
      screen
        .getByRole("tab", { name: "Trabalhar neste ponto" })
        .getAttribute("aria-selected")
    ).toBe("true");
    expect((humanCheckbox() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Notas e conclusão da revisão"), {
      target: {
        value:
          "Personally reviewed the linked original and confirmed its suitability.",
      },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar verificação", exact: true })
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect((humanCheckbox() as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(humanCheckbox());
    fireEvent.change(screen.getByLabelText("Responsável"), {
      target: { value: "Owner changed after confirmation" },
    });
    expect(humanCheckbox().getAttribute("aria-checked")).toBe("false");
    await userEvent.click(humanCheckbox());
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar verificação", exact: true })
    );
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: null,
          status: "verified",
          checkedEvidence: [0, 1],
          evidenceIds: [10],
        })
      )
    );
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("reviewedBy");
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("reviewedAt");
  });
  it.each([
    { validUntil: 1 },
    { sourceUrl: "http://example.org/insecure" },
    { sourceUrl: "https://user:pass@example.org/private" },
  ])(
    "does not verify expired or unsafe selected evidence: %j",
    async invalid => {
      mount({
        assessment: { ...saved, status: "verified" },
        evidence: [{ ...document, ...invalid }],
      });
      expect((humanCheckbox() as HTMLButtonElement).disabled).toBe(true);
      await userEvent.click(
        screen.getByRole("button", { name: "Guardar verificação", exact: true })
      );
      expect(
        screen
          .getByRole("tab", { name: "Trabalhar neste ponto" })
          .getAttribute("aria-selected")
      ).toBe("true");
      expect(ui.save).not.toHaveBeenCalled();
    }
  );
  it("requires a new confirmation even when opening an already verified saved record", async () => {
    mount({ assessment: { ...saved, status: "verified" } });
    expect(humanCheckbox().getAttribute("aria-checked")).toBe("false");
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar verificação", exact: true })
    );
    expect(ui.save).not.toHaveBeenCalled();
    await userEvent.click(humanCheckbox());
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar verificação", exact: true })
    );
    await waitFor(() => expect(ui.save).toHaveBeenCalledOnce());
  });
  it("shows and removes invalid historical selections without silently discarding them", async () => {
    mount({
      assessment: {
        ...saved,
        checkedEvidenceJson: "[0,1,99]",
        evidenceIdsJson: "[10,11]",
      },
      evidence: [
        document,
        {
          ...document,
          id: 11,
          projectId: 8,
          title: "Private project original",
        },
      ],
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect(screen.queryByText("Private project original")).toBeNull();
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: /A checklist guardada contém itens inválidos/,
      })
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Referência indisponível #11" })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({ checkedEvidence: [0, 1], evidenceIds: [10] })
      )
    );
  });
  it("excludes project and noncorporate references while keeping selected cross-family references editable", async () => {
    mount({
      assessment: { ...saved, evidenceIdsJson: "[10,12]" },
      evidence: [
        document,
        { ...document, id: 11, projectId: 7, title: "Project private" },
        { ...document, id: 13, scopeKey: "project:7", title: "Wrong scope" },
        {
          ...document,
          id: 12,
          familyKey: "leadership",
          title: "Cross-family original",
        },
      ],
    });
    await openChecklist();
    expect(screen.queryByText("Project private")).toBeNull();
    expect(screen.queryByText("Wrong scope")).toBeNull();
    expect(
      screen
        .getByRole("checkbox", { name: "Cross-family original" })
        .getAttribute("aria-checked")
    ).toBe("true");
    expect(screen.getByText(/Referência de outra família/)).toBeTruthy();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Cross-family original" })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() =>
      expect(ui.save).toHaveBeenCalledWith(
        expect.objectContaining({ evidenceIds: [10] })
      )
    );
  });
  it.each([{ canWrite: false }, { projectId: 7 }])(
    "prevents editing and persistence for restricted context %j",
    async restriction => {
      mount({ assessment: saved, ...restriction });
      expect((statusInput() as HTMLSelectElement).disabled).toBe(true);
      expect(
        screen.queryByRole("button", { name: "Guardar avaliação" })
      ).toBeNull();
      await openChecklist();
      expect(
        (
          screen.getByRole("checkbox", {
            name: "Mapa de interfaces",
          }) as HTMLButtonElement
        ).disabled
      ).toBe(true);
      expect(ui.save).not.toHaveBeenCalled();
    }
  );
  it("preserves the initial analysis entry point and leaves assessment unchanged after AI results", async () => {
    ui.language = "en";
    mount({ initialTab: "analysis", assessment: saved });
    expect(
      screen
        .getByRole("tab", { name: "Analyse content" })
        .getAttribute("aria-selected")
    ).toBe("true");
    await userEvent.click(
      screen.getByRole("checkbox", { name: /I am authorised/ })
    );
    fireEvent.change(screen.getByLabelText("Document text"), {
      target: {
        value:
          "A long corporate document with scope, boundaries and interfaces to review.",
      },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Analyse support and gaps" })
    );
    await waitFor(() =>
      expect(screen.getByText("Assistive result")).toBeTruthy()
    );
    expect(ui.analyse).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: null,
        standardId: standard.id,
        requirementId: "scope",
        language: "en",
      })
    );
    expect(ui.save).not.toHaveBeenCalled();
    await openTab("Work on this requirement");
    expect(
      (
        screen.getByLabelText(
          "Review notes and conclusion"
        ) as HTMLTextAreaElement
      ).value
    ).toBe(saved.notes);
    expect(
      screen.queryByRole("checkbox", { name: /personally reviewed/ })
    ).toBeNull();
  });
  it("keeps the form open and shows a server-confirmation error when saving fails", async () => {
    ui.save.mockRejectedValueOnce(new Error("Server rejected"));
    const props = mount({ assessment: saved });
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Não foi possível guardar"
      )
    );
    expect(props.onSaved).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });
});
