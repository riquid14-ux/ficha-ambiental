// @vitest-environment jsdom
import React, { createElement } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  within,
  fireEvent,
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
  rows: StandardAssessment[] = [assessment]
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
    expect(screen.getByText("Fonte verificada")).toBeTruthy();
    expect(screen.getByRole("link", { name: original.title })).toBeTruthy();
    expect(screen.getAllByText(/O que acrescentar para/)[0]).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Utilizar documentos da ISO 14001" })
    );
    expect(ui.save).not.toHaveBeenCalled();
    expect(ui.joint).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("tab", { name: "Evidências" })
        .getAttribute("aria-selected")
    ).toBe("true");
    for (const item of target.evidence)
      expect(
        (
          screen.getByRole("checkbox", { name: item.pt }) as HTMLInputElement
        ).getAttribute("aria-checked")
      ).toBe("false");
    fireEvent.mouseDown(
      screen.getByRole("tab", { name: "Avaliação e ações" }),
      { button: 0 }
    );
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
      standardId: quality.id,
      requirementId: target.id,
      status: "not_started",
      checkedEvidence: [],
      evidenceIds: [71],
    });
    expect(assessment.status).toBe("verified");
    expect(assessment.evidenceIdsJson).toBe("[71]");
  });
  it("does not reuse expired documents or project-scoped source assessments", () => {
    mount([{ ...original, validUntil: Date.now() - 1 }]);
    expect(
      (
        screen.getByRole("button", {
          name: "Utilizar documentos da ISO 14001",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    cleanup();
    mount(
      [original],
      [{ ...assessment, projectId: 2, scopeKey: "legacy-project-2" }]
    );
    expect(
      screen.queryByRole("button", { name: "Utilizar documentos da ISO 14001" })
    ).toBeNull();
    expect(
      screen.getByText(/Ainda não há uma submissão relacionada/)
    ).toBeTruthy();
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
  it("localizes source and target guidance in English without changing the original data", () => {
    ui.language = "en";
    mount();
    expect(screen.getByText("Source verified")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Use documents from ISO 14001" })
    ).toBeTruthy();
    expect(screen.getAllByText(/What to add for/)[0]).toBeTruthy();
  });
});
