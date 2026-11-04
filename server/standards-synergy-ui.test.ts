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
import { standardsSynergyText } from "../client/src/lib/standards-synergy-text";
const ui = vi.hoisted(() => ({
  language: "pt",
  save: vi.fn(),
  joint: vi.fn(),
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
        useMutation: () => ({ isPending: false, mutateAsync: ui.joint }),
      },
      analyse: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
      extractPdf: {
        useMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
      },
    },
  },
}));
import { StandardsReview } from "../client/src/components/standards/StandardsReview";
const source: StandardDefinition = {
  id: "source",
  code: "ISO Source",
  edition: "2026",
  kind: "guidance",
  sources: [],
  title: { pt: "Principal", en: "Primary" },
  domain: { pt: "Contexto", en: "Context" },
  summary: { pt: "Resumo", en: "Summary" },
  scopeNote: { pt: "Guia", en: "Guide" },
  requirements: [
    {
      id: "scope",
      clause: "4.1",
      familyKey: "context",
      title: { pt: "Âmbito", en: "Scope" },
      overview: { pt: "Definir limites", en: "Define boundaries" },
      guideline: { pt: "Guia da principal", en: "Primary guide" },
      priority: "high",
      phase: "strategy",
      evidence: [{ pt: "Mapa de interfaces", en: "Interface map" }],
    },
  ],
};
const target: StandardDefinition = {
  ...source,
  id: "target",
  code: "ISO Target",
  requirements: [
    {
      ...source.requirements[0],
      id: "context",
      clause: "4.2",
      title: { pt: "Contexto adicional", en: "Additional context" },
      guideline: {
        pt: "Orientação integral do destino real",
        en: "Complete guidance for the actual target",
      },
      evidence: [
        { pt: " mapa de interfaces ", en: "interface map" },
        {
          pt: "Registo de partes interessadas",
          en: "Interested parties register",
        },
      ],
    },
  ],
};
const second: StandardDefinition = {
  ...target,
  id: "second",
  code: "ISO Second",
};
const evidence: StandardEvidence = {
  id: 10,
  projectId: null,
  scopeKey: "corporate",
  familyKey: "context",
  title: "Shared original",
  sourceUrl: "https://example.org/original",
  sourceSystem: "SharePoint",
  version: "1",
  owner: "Reviewer",
  validUntil: null,
  createdBy: 7,
};
const saved: StandardAssessment = {
  projectId: null,
  scopeKey: "corporate",
  standardId: source.id,
  requirementId: "scope",
  status: "verified",
  checkedEvidenceJson: "[0]",
  evidenceIdsJson: "[10]",
  notes: "Own review conclusion for the primary checkpoint.",
  gap: null,
  responsible: null,
  dueAt: null,
  justification: null,
  reviewedBy: 7,
  reviewedAt: Date.now(),
};
function mount(
  overrides: Partial<React.ComponentProps<typeof StandardsReview>> = {}
) {
  const props = {
    projectId: null,
    standard: source,
    requirement: source.requirements[0],
    assessment: saved,
    evidence: [evidence],
    canWrite: true,
    catalog: [source, target],
    assessments: [saved],
    plans: [],
    onClose: vi.fn(),
    onSaved: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(createElement(StandardsReview, props));
  return props;
}
const selection = (code = "ISO Target") =>
  screen.getByRole("checkbox", { name: new RegExp(`Incluir ${code}`) });
const targetRegion = (code = "ISO Target") =>
  screen.getByRole("region", {
    name: new RegExp(`Revisão independente · ${code}`),
  });
const targetArticle = (code = "ISO Target") =>
  screen.getByRole("article", { name: new RegExp(`^${code} ·`) });
const ownConfirm = (code = "ISO Target") =>
  within(targetArticle(code)).getByRole("checkbox", {
    name: new RegExp(
      `Revi pessoalmente todos os itens, a orientação e as fontes para ${code}`
    ),
  });
const batchConfirm = () =>
  screen.getByRole("checkbox", { name: /Confirmo a submissão conjunta/ });
async function openJointActions() {
  const summary = screen.getByRole("heading", {
    name: "Aplicar também noutra ISO",
  });
  if (!summary.closest("details")!.open) await userEvent.click(summary);
  await waitFor(() =>
    expect(
      screen.getByRole("combobox", { name: "Norma de destino" })
    ).toBeTruthy()
  );
}
async function completeTarget(code = "ISO Target") {
  const article = targetArticle(code);
  await userEvent.click(
    within(article).getByRole("checkbox", { name: "mapa de interfaces" })
  );
  await userEvent.click(
    within(article).getByRole("checkbox", {
      name: "Registo de partes interessadas",
    })
  );
  fireEvent.change(
    within(targetRegion(code)).getByLabelText(
      new RegExp(`Conclusão própria para ${code}`)
    ),
    {
      target: {
        value: `Independent conclusion for ${code}: reviewed both expected items.`,
      },
    }
  );
  await userEvent.click(
    within(article).getByText(`Orientação completa para ${code}`, {
      selector: "summary",
    })
  );
  await userEvent.click(ownConfirm(code));
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.save.mockResolvedValue({ success: true });
  ui.joint.mockResolvedValue({ success: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Independent green cross-standard review", () => {
  it("has bilingual local vocabulary", () => {
    for (const entry of Object.values(standardsSynergyText)) {
      expect(entry.pt.trim()).not.toBe("");
      expect(entry.en.trim()).not.toBe("");
    }
  });
  it("shows actual clause, all expected items, exact wording tags and complete guidance", async () => {
    mount();
    expect(screen.queryByRole("article", { name: /^ISO Target ·/ })).toBeNull();
    await openJointActions();
    expect(
      screen.getByText("ISO Source · 4.1 → ISO Target · 4.2")
    ).toBeTruthy();
    await userEvent.click(selection());
    const article = targetArticle();
    expect(
      within(article).getByRole("checkbox", {
        name: "Registo de partes interessadas",
      })
    ).toBeTruthy();
    expect(within(article).getByText("Extra do destino")).toBeTruthy();
    expect(within(article).getByText("Texto igual à principal")).toBeTruthy();
    await userEvent.click(
      within(article).getByText("Orientação completa para ISO Target", {
        selector: "summary",
      })
    );
    expect(
      within(article).getByText(target.requirements[0].guideline.pt)
    ).toBeTruthy();
    expect(screen.queryByRole("article", { name: /^ISO Source ·/ })).toBeNull();
    expect(ui.joint).not.toHaveBeenCalled();
  });
  it("copies document IDs only, never checks, notes or human confirmation", async () => {
    mount();
    await openJointActions();
    await userEvent.click(selection());
    const article = targetArticle();
    expect(
      within(article)
        .getByRole("checkbox", { name: "mapa de interfaces" })
        .getAttribute("aria-checked")
    ).toBe("false");
    expect(
      (
        within(targetRegion()).getByLabelText(
          /Conclusão própria/
        ) as HTMLTextAreaElement
      ).value
    ).toBe("");
    await userEvent.click(
      within(targetRegion()).getByText("Fontes partilhadas (1)")
    );
    expect(
      within(targetRegion())
        .getByRole("link", { name: "Shared original" })
        .getAttribute("href")
    ).toBe(evidence.sourceUrl);
    expect((ownConfirm() as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(
      screen.getByRole("button", { name: "Submeter e verificar 2 requisitos" })
    );
    expect(ui.joint).not.toHaveBeenCalled();
    expect(ui.save).not.toHaveBeenCalled();
  });
  it("requires separate primary, target and batch confirmations before verifying both", async () => {
    const props = mount();
    await openJointActions();
    await userEvent.click(selection());
    await completeTarget();
    expect((batchConfirm() as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: /Revi pessoalmente todos os itens da checklist/,
      })
    );
    expect((batchConfirm() as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(
      screen.getByRole("button", { name: "Submeter e verificar 2 requisitos" })
    );
    expect(ui.joint).not.toHaveBeenCalled();
    await userEvent.click(batchConfirm());
    await userEvent.click(
      screen.getByRole("button", { name: "Submeter e verificar 2 requisitos" })
    );
    await waitFor(() => expect(ui.joint).toHaveBeenCalledOnce());
    const payload = ui.joint.mock.calls[0][0];
    expect(payload.projectId).toBeNull();
    expect(payload.humanConfirmed).toBe(true);
    expect(payload.assessments.map((item: any) => item.standardId)).toEqual([
      "source",
      "target",
    ]);
    expect(
      payload.assessments.every(
        (item: any) =>
          item.projectId === null &&
          item.status === "verified" &&
          item.humanConfirmed &&
          JSON.stringify(item.evidenceIds) === "[10]"
      )
    ).toBe(true);
    expect(payload.assessments[1].checkedEvidence).toEqual([0, 1]);
    expect(payload.assessments[1].notes).not.toBe(payload.assessments[0].notes);
    expect(ui.save).not.toHaveBeenCalled();
    expect(props.onSaved).toHaveBeenCalledOnce();
  });
  it("can save only the primary while target review is incomplete", async () => {
    mount({ assessment: { ...saved, status: "under_review" } });
    await openJointActions();
    await userEvent.click(selection());
    await userEvent.click(
      screen.getByRole("button", {
        name: "Guardar apenas o requisito principal",
      })
    );
    await waitFor(() => expect(ui.save).toHaveBeenCalledOnce());
    expect(ui.joint).not.toHaveBeenCalled();
    expect(ui.save.mock.calls[0][0]).toMatchObject({
      projectId: null,
      standardId: source.id,
      requirementId: saved.requirementId,
      status: "under_review",
    });
  });
  it("keeps target drafts independent and invalidates all confirmations when shared docs change", async () => {
    mount({ catalog: [source, target, second] });
    await openJointActions();
    await userEvent.click(selection());
    fireEvent.change(
      screen.getByRole("combobox", { name: "Norma de destino" }),
      { target: { value: second.id } }
    );
    await userEvent.click(selection("ISO Second"));
    expect(ownConfirm("ISO Second").getAttribute("aria-checked")).toBe("false");
    fireEvent.change(
      screen.getByRole("combobox", { name: "Norma de destino" }),
      { target: { value: target.id } }
    );
    await completeTarget();
    expect(ownConfirm().getAttribute("aria-checked")).toBe("true");
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Shared original" })
    );
    expect(ownConfirm().getAttribute("aria-checked")).toBe("false");
    expect((ownConfirm() as HTMLButtonElement).disabled).toBe(true);
    expect(
      (
        within(targetRegion()).getByLabelText(
          /Conclusão própria/
        ) as HTMLTextAreaElement
      ).value
    ).toContain("Independent conclusion for ISO Target");
    fireEvent.change(
      screen.getByRole("combobox", { name: "Norma de destino" }),
      { target: { value: second.id } }
    );
    expect(ownConfirm("ISO Second").getAttribute("aria-checked")).toBe("false");
    expect(
      (
        within(targetRegion("ISO Second")).getByLabelText(
          /Conclusão própria/
        ) as HTMLTextAreaElement
      ).value
    ).toBe("");
  });
  it("blocks expired corporate sources and does not offer editing in read-only mode", async () => {
    mount({ evidence: [{ ...evidence, validUntil: 1 }] });
    await openJointActions();
    await userEvent.click(selection());
    const article = targetArticle();
    await userEvent.click(
      within(article).getByRole("checkbox", { name: "mapa de interfaces" })
    );
    await userEvent.click(
      within(article).getByRole("checkbox", {
        name: "Registo de partes interessadas",
      })
    );
    fireEvent.change(
      within(targetRegion()).getByLabelText(/Conclusão própria/),
      { target: { value: "Reviewed original independently but expired." } }
    );
    expect((ownConfirm() as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    mount({ canWrite: false });
    await openJointActions();
    expect(
      screen.queryByRole("checkbox", { name: /Incluir ISO Target/ })
    ).toBeNull();
  });
  it("uses safe empty defaults for callers without catalogue props", () => {
    mount({ catalog: undefined, assessments: undefined, plans: undefined });
    expect(
      screen.queryByRole("region", { name: "Aplicar também noutra ISO" })
    ).toBeNull();
  });
});
