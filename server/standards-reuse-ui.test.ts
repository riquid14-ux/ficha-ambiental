// @vitest-environment jsdom
import React, { createElement } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import iso9001 from "../shared/standards-source/iso-9001.json";
import iso14001 from "../shared/standards-source/iso-14001.json";
import type {
  StandardDefinition,
  StandardAssessment,
  StandardEvidence,
} from "../shared/standards-types";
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
import { StandardsConnections } from "../client/src/components/standards/StandardsConnections";
const quality = iso9001 as StandardDefinition;
const environment = iso14001 as StandardDefinition;
const target = quality.requirements.find(r => r.familyKey === "context")!;
const source = environment.requirements.find(r => r.familyKey === "context")!;
const original: StandardEvidence = {
  id: 71,
  projectId: null,
  scopeKey: "corporate",
  title: "Registo integrado de partes interessadas",
  familyKey: "context",
  sourceUrl: "https://example.org/sharepoint/context",
  sourceSystem: "SharePoint",
  version: "5",
  owner: "ISO owner",
  validUntil: null,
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
    "Revistos limites e partes interessadas ambientais com evidência válida.",
  gap: null,
  responsible: "ISO owner",
  dueAt: null,
  justification: null,
  reviewedBy: 1,
  reviewedAt: Date.now(),
};
function mount(
  docs: StandardEvidence[] = [original],
  rows: StandardAssessment[] = [assessment],
  initial: {
    initialJointTarget?: { standardId: string; requirementId: string };
    initialReuseEvidenceIds?: number[];
    initialTab?: "review" | "connections";
  } = {}
) {
  render(
    createElement(StandardsReview, {
      projectId: null,
      standard: quality,
      requirement: target,
      evidence: docs,
      assessments: rows,
      catalog: [quality, environment],
      plans: [],
      canWrite: true,
      initialTab: "connections",
      ...initial,
      onClose: vi.fn(),
      onSaved: vi.fn().mockResolvedValue(undefined),
    })
  );
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  ui.language = "pt";
  ui.save.mockReset().mockResolvedValue({ success: true });
  ui.joint.mockReset().mockResolvedValue({ success: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("reuse saved ISO evidence", () => {
  it("shows origin and target additions and links the same ID without copying verification", async () => {
    mount();
    expect(screen.getByText("Já entregaste isto na ISO 14001")).toBeTruthy();
    const reuse = screen.getByRole("region", { name: "Reutilizar documentos" });
    expect(
      within(reuse).getByRole("link", { name: original.title })
    ).toBeTruthy();
    expect(
      within(reuse).getByText("O que acrescentar para ISO 9001")
    ).toBeTruthy();
    expect(
      within(reuse).getAllByText(/O que acrescentar para/)[0]
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Usar nesta ISO", exact: true })
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.joint).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("tab", { name: "Trabalhar neste ponto" })
        .getAttribute("aria-selected")
    ).toBe("true");
    await userEvent.click(
      screen.getByText(/3\. Confirmar as evidências antes de concluir/)
    );
    for (const item of target.evidence)
      expect(
        (
          screen.getByRole("checkbox", { name: item.pt }) as HTMLInputElement
        ).getAttribute("aria-checked")
      ).toBe("false");
    expect(
      (screen.getByLabelText(/Estado.*rascunho/) as HTMLSelectElement).value
    ).toBe("not_started");
    expect(
      (
        screen.getByLabelText(
          "Notas e conclusão da revisão"
        ) as HTMLTextAreaElement
      ).value
    ).toBe("");
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() => expect(ui.save).toHaveBeenCalled());
    expect(ui.save.mock.calls[0][0]).toMatchObject({
      projectId: null,
      standardId: quality.id,
      requirementId: target.id,
      status: "not_started",
      checkedEvidence: [],
      evidenceIds: [71],
    });
    expect(assessment.status).toBe("verified");
    expect(assessment.evidenceIdsJson).toBe("[71]");
    expect(assessment.notes).toBe(
      "Revistos limites e partes interessadas ambientais com evidência válida."
    );
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("reviewedBy");
    expect(ui.save.mock.calls[0][0]).not.toHaveProperty("reviewedAt");
  });
  it("does not reuse expired documents or project-scoped source assessments", () => {
    mount([{ ...original, validUntil: Date.now() - 1 }]);
    expect(
      screen.queryByRole("button", { name: "Usar nesta ISO", exact: true })
    ).toBeNull();
    expect(screen.queryByText("Já entregaste isto na ISO 14001")).toBeNull();
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.joint).not.toHaveBeenCalled();
    cleanup();
    mount(
      [original],
      [{ ...assessment, projectId: 2, scopeKey: "legacy-project-2" }]
    );
    expect(
      screen.queryByRole("button", { name: "Usar nesta ISO", exact: true })
    ).toBeNull();
    expect(screen.getByText("Preparação conjunta")).toBeTruthy();
    expect(screen.queryByText("Já entregaste isto na ISO 14001")).toBeNull();
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.joint).not.toHaveBeenCalled();
  });
  it("shows the existing submission in the corporate connection view and opens the target reuse tab", async () => {
    const onOpen = vi.fn();
    render(
      createElement(StandardsConnections, {
        workspace: {
          scope: "corporate",
          canRead: true,
          canWrite: true,
          catalog: [quality, environment],
          projects: [],
          assessments: [assessment],
          evidence: [original],
        },
        onOpen,
      })
    );
    expect(
      screen.getByRole("combobox", { name: "ISO de origem" })
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Reutilizar no destino" })
    );
    expect(onOpen).toHaveBeenCalledWith(quality, target, "connections");
  });
  it("localizes source and target guidance in English without changing the original data", async () => {
    ui.language = "en";
    mount();
    expect(
      screen.getByText("You already submitted this in ISO 14001")
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Use in this ISO", exact: true })
    ).toBeTruthy();
    const reuse = screen.getByRole("region", { name: "Reuse documents" });
    expect(within(reuse).getByText("What to add for ISO 9001")).toBeTruthy();
    expect(within(reuse).getAllByText(/What to add for/)[0]).toBeTruthy();
  });
});

describe("explicit match action from the ISO requirement list", () => {
  it("opens the chosen second requirement immediately without copying its approval", async () => {
    mount([original], [assessment], {
      initialTab: "review",
      initialJointTarget: {
        standardId: environment.id,
        requirementId: source.id,
      },
    });
    const route = await screen.findByLabelText("Esta submissão prepara");
    expect(within(route).getByText(/ISO 9001/)).toBeTruthy();
    expect(within(route).getByText(/ISO 14001/)).toBeTruthy();
    expect(
      screen.getByLabelText(/Conclusão própria para ISO 14001/)
    ).toHaveProperty("value", "");
    expect(
      screen
        .getByRole("checkbox", {
          name: /Revi pessoalmente todos os itens.*ISO 14001/,
        })
        .getAttribute("aria-checked")
    ).toBe("false");
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.joint).not.toHaveBeenCalled();
    expect(assessment.status).toBe("verified");
  });
  it("links only current submitted evidence IDs after the explicit list action", async () => {
    mount(
      [original, { ...original, id: 72, validUntil: Date.now() - 1 }],
      [assessment],
      {
        initialTab: "review",
        initialReuseEvidenceIds: [71, 72, 999],
      }
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.joint).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar avaliação", exact: true })
    );
    await waitFor(() => expect(ui.save).toHaveBeenCalled());
    expect(ui.save.mock.calls[0][0]).toMatchObject({
      standardId: quality.id,
      requirementId: target.id,
      evidenceIds: [71],
      checkedEvidence: [],
      notes: null,
      status: "not_started",
    });
  });
  it("does not preselect an unrelated or unauthorised joint target", () => {
    mount([original], [assessment], {
      initialTab: "review",
      initialJointTarget: {
        standardId: environment.id,
        requirementId: "not-a-real-requirement",
      },
    });
    expect(screen.queryByLabelText("Esta submissão prepara")).toBeNull();
    expect(ui.joint).not.toHaveBeenCalled();
  });
});
