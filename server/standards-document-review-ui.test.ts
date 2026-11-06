// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { STANDARD_CATALOG } from "../shared/standards-catalog";
import {
  DOCUMENT_SCORE_RUBRIC,
  scoreDocumentFindings,
} from "../shared/standards-document-score";
import type { StandardWorkspace } from "../shared/standards-types";
const ui = vi.hoisted(() => ({
  language: "pt",
  analyse: vi.fn(),
  extract: vi.fn(),
  resetAnalyse: vi.fn(),
  resetExtract: vi.fn(),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standards: {
      analyseJoint: {
        useMutation: () => ({
          mutateAsync: ui.analyse,
          reset: ui.resetAnalyse,
        }),
      },
      extractPdf: {
        useMutation: () => ({
          mutateAsync: ui.extract,
          reset: ui.resetExtract,
        }),
      },
    },
  },
}));
import { StandardsDocumentReview } from "../client/src/components/standards/StandardsDocumentReview";
import { getDocumentReviewCopy } from "../client/src/components/standards/standards-document-review-text";
const standard = STANDARD_CATALOG[0];
const text =
  "EXPLICIT SYNTHETIC TEST. Fictional review content with policy responsibilities and gaps.";
const workspace: StandardWorkspace = {
  scope: "corporate",
  canRead: true,
  canWrite: true,
  catalog: STANDARD_CATALOG,
  assessments: [],
  projects: [],
  evidence: [
    {
      id: 2,
      projectId: null,
      scopeKey: "corporate",
      title: "Synthetic original reference",
      familyKey: "context",
      sourceUrl: "https://tenant.sharepoint.com/synthetic",
      sourceSystem: "SharePoint",
      version: "1",
      owner: "IT fixture",
      validUntil: null,
      createdBy: 1,
    },
    {
      id: 3,
      projectId: 12,
      scopeKey: "project-12",
      title: "Legacy must stay hidden",
      familyKey: "context",
      sourceUrl: "https://example.com",
      sourceSystem: "ACC",
      version: null,
      owner: null,
      validUntil: null,
      createdBy: 1,
    },
  ],
};
function output() {
  const findings = standard.requirements[0].evidence.map((item, i) => ({
    item: item.pt,
    outcome: i === 0 ? ("supported" as const) : ("missing" as const),
    quote: i === 0 ? "Fictional review content" : "",
    action: "Synthetic human-review action",
  }));
  const score = scoreDocumentFindings(findings);
  return {
    targets: [
      {
        standardId: standard.id,
        requirementId: standard.requirements[0].id,
        code: standard.code,
        clause: standard.requirements[0].clause,
        title: standard.requirements[0].title.pt,
        summary: "SYNTHETIC RESULT",
        findings,
        score,
        limitation: "No certification",
      },
    ],
    commonNeeds: [],
    extras: [
      {
        standardId: standard.id,
        requirementId: standard.requirements[0].id,
        evidenceIndices: findings.map((_, i) => i),
      },
    ],
    commonScore: null,
    jointScore: score.value,
    maximum: 20,
    rubric: DOCUMENT_SCORE_RUBRIC,
    limitation: "No certification",
  };
}
function mount(canWrite = true) {
  return render(
    React.createElement(StandardsDocumentReview, { workspace, canWrite })
  );
}
function choosePrimary() {
  fireEvent.change(document.getElementById("document-review-first-iso")!, {
    target: { value: standard.id },
  });
  fireEvent.change(
    document.getElementById("document-review-first-requirement")!,
    { target: { value: standard.requirements[0].id } }
  );
}
function consent() {
  fireEvent.click(screen.getByRole("checkbox"));
}
function enterText(value = text) {
  fireEvent.change(
    screen.getByLabelText(getDocumentReviewCopy(ui.language).paste),
    { target: { value } }
  );
}
function start() {
  fireEvent.click(
    screen.getByRole("button", { name: getDocumentReviewCopy(ui.language).run })
  );
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.clearAllMocks();
  ui.language = "pt";
  ui.analyse.mockResolvedValue(output());
});
afterEach(cleanup);
describe("Document review UI", () => {
  it("requires explicit provider consent and readable text before evaluation", async () => {
    mount();
    choosePrimary();
    enterText();
    expect(
      (
        screen.getByRole("button", {
          name: getDocumentReviewCopy("pt").run,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    consent();
    enterText("... ".repeat(100));
    expect(
      (
        screen.getByRole("button", {
          name: getDocumentReviewCopy("pt").run,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    enterText();
    start();
    await waitFor(() => expect(ui.analyse).toHaveBeenCalledOnce());
    expect(ui.analyse.mock.calls[0][0]).toEqual({
      projectId: null,
      targets: [
        { standardId: standard.id, requirementId: standard.requirements[0].id },
      ],
      text,
      language: "pt",
    });
    expect(screen.getByText("SYNTHETIC RESULT")).toBeTruthy();
    expect(screen.getByRole("meter").getAttribute("aria-valuemax")).toBe("20");
    expect(
      screen.getAllByText("Synthetic human-review action").length
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: getDocumentReviewCopy("pt").download })
    ).toBeTruthy();
  });
  it("selects optional metadata without fetching the source, hides legacy records", () => {
    mount();
    expect(screen.queryByText("Legacy must stay hidden")).toBeNull();
    fireEvent.change(
      screen.getByLabelText(getDocumentReviewCopy("pt").evidence),
      { target: { value: "2" } }
    );
    expect(
      screen.getByText("https://tenant.sharepoint.com/synthetic")
    ).toBeTruthy();
    expect(ui.extract).not.toHaveBeenCalled();
    expect(ui.analyse).not.toHaveBeenCalled();
  });
  it("selects two distinct standards and sends both exact targets in one request", async () => {
    mount();
    choosePrimary();
    const second = STANDARD_CATALOG[1];
    fireEvent.change(document.getElementById("document-review-second-iso")!, {
      target: { value: second.id },
    });
    fireEvent.change(
      document.getElementById("document-review-second-requirement")!,
      { target: { value: second.requirements[0].id } }
    );
    enterText();
    consent();
    start();
    await waitFor(() => expect(ui.analyse).toHaveBeenCalledOnce());
    expect(ui.analyse.mock.calls[0][0].targets).toHaveLength(2);
    expect(ui.analyse.mock.calls[0][0].targets[1]).toEqual({
      standardId: second.id,
      requirementId: second.requirements[0].id,
    });
  });
  it("invalidates pending responses after text changes", async () => {
    let resolve!: (value: any) => void;
    ui.analyse.mockImplementation(
      () =>
        new Promise(done => {
          resolve = done;
        })
    );
    mount();
    choosePrimary();
    enterText();
    consent();
    start();
    enterText(`${text} New document.`);
    resolve(output());
    await waitFor(() => expect(ui.resetAnalyse).toHaveBeenCalled());
    expect(screen.queryByText("SYNTHETIC RESULT")).toBeNull();
    expect(screen.queryByRole("meter")).toBeNull();
  });
  it("language changes invalidate pending responses and reset consent", async () => {
    let resolve!: (value: any) => void;
    ui.analyse.mockImplementation(
      () =>
        new Promise(done => {
          resolve = done;
        })
    );
    const view = mount();
    choosePrimary();
    enterText();
    consent();
    start();
    ui.language = "en";
    view.rerender(
      React.createElement(StandardsDocumentReview, {
        workspace,
        canWrite: true,
      })
    );
    resolve(output());
    await waitFor(() => expect(ui.resetAnalyse).toHaveBeenCalled());
    expect(screen.queryByText("SYNTHETIC RESULT")).toBeNull();
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe(
      "false"
    );
  });
  it("clearing the session during processing never resurrects an old result", async () => {
    let resolve!: (value: any) => void;
    ui.analyse.mockImplementation(
      () =>
        new Promise(done => {
          resolve = done;
        })
    );
    mount();
    choosePrimary();
    enterText();
    consent();
    start();
    fireEvent.click(
      screen.getByRole("button", { name: getDocumentReviewCopy("pt").clear })
    );
    resolve(output());
    await waitFor(() => expect(ui.resetAnalyse).toHaveBeenCalled());
    expect(
      (
        screen.getByLabelText(
          getDocumentReviewCopy("pt").paste
        ) as HTMLTextAreaElement
      ).value
    ).toBe("");
    expect(screen.queryByText("SYNTHETIC RESULT")).toBeNull();
  });
  it("target changes remove scores and require renewed consent", async () => {
    mount();
    choosePrimary();
    enterText();
    consent();
    start();
    await screen.findByText("SYNTHETIC RESULT");
    fireEvent.change(
      document.getElementById("document-review-first-requirement")!,
      { target: { value: standard.requirements[1].id } }
    );
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe(
      "false"
    );
  });
  it("shows budget errors without leaking provider data", async () => {
    ui.analyse.mockRejectedValue({
      message: "SECRET PROVIDER PAYLOAD",
      data: { code: "TOO_MANY_REQUESTS" },
    });
    mount();
    choosePrimary();
    enterText();
    consent();
    start();
    expect((await screen.findByRole("alert")).textContent).toBe(
      getDocumentReviewCopy("pt").rateLimit
    );
    expect(screen.queryByText("SECRET PROVIDER PAYLOAD")).toBeNull();
    expect(screen.queryByRole("meter")).toBeNull();
  });
  it("read-only roles cannot send document bodies", () => {
    mount(false);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.queryByLabelText(getDocumentReviewCopy("pt").paste)
    ).toBeNull();
    expect(ui.analyse).not.toHaveBeenCalled();
    expect(ui.extract).not.toHaveBeenCalled();
  });
  it("scanned PDFs with no extracted text receive no score", async () => {
    ui.extract.mockRejectedValue(new Error("No readable text: OCR in source"));
    mount();
    choosePrimary();
    consent();
    fireEvent.change(
      screen.getByLabelText(getDocumentReviewCopy("pt").upload, {
        selector: "input",
      }),
      {
        target: {
          files: [
            new File(["%PDF-1.7 synthetic"], "synthetic.pdf", {
              type: "application/pdf",
            }),
          ],
        },
      }
    );
    await screen.findByRole("alert");
    expect(ui.analyse).not.toHaveBeenCalled();
    expect(screen.queryByRole("meter")).toBeNull();
    expect(ui.resetExtract).toHaveBeenCalled();
  });
});

describe("Joint document result details", () => {
  it("shows separate and common scores, reasons, extras and every gap", async () => {
    const primary = output();
    const second = STANDARD_CATALOG[1];
    const secondFindings = second.requirements[0].evidence.map((item, i) => ({
      item: item.pt,
      outcome: i === 0 ? ("unclear" as const) : ("missing" as const),
      quote: i === 0 ? "Fictional review content" : "",
      action: "Synthetic second-standard action",
    }));
    const result = {
      ...primary,
      targets: [
        ...primary.targets,
        {
          standardId: second.id,
          requirementId: second.requirements[0].id,
          code: second.code,
          clause: second.requirements[0].clause,
          title: second.requirements[0].title.pt,
          summary: "SYNTHETIC SECOND RESULT",
          findings: secondFindings,
          score: scoreDocumentFindings(secondFindings),
          limitation: "No certification",
        },
      ],
      commonNeeds: [
        {
          firstEvidenceIndex: 0,
          secondEvidenceIndex: 0,
          reason: "SYNTHETIC SUBSTANTIVE OVERLAP",
          outcome: "unclear" as const,
          credit: 0.5,
        },
      ],
      commonScore: 10,
      jointScore: 3.3,
      extras: [
        { ...primary.extras[0], evidenceIndices: [1, 2] },
        {
          standardId: second.id,
          requirementId: second.requirements[0].id,
          evidenceIndices: [1, 2],
        },
      ],
    };
    ui.analyse.mockResolvedValue(result);
    mount();
    choosePrimary();
    enterText();
    consent();
    start();
    await screen.findByText("SYNTHETIC SECOND RESULT");
    expect(screen.getAllByRole("meter")).toHaveLength(4);
    expect(
      screen
        .getByRole("meter", { name: getDocumentReviewCopy("pt").jointScore })
        .getAttribute("aria-valuenow")
    ).toBe("3.3");
    expect(screen.getByText("SYNTHETIC SUBSTANTIVE OVERLAP")).toBeTruthy();
    expect(screen.getByText(getDocumentReviewCopy("pt").extras)).toBeTruthy();
    expect(
      screen.getAllByText("Synthetic second-standard action").length
    ).toBeGreaterThan(0);
  });
  it("changing the target during analysis ignores the old response", async () => {
    let resolve!: (value: any) => void;
    ui.analyse.mockImplementation(
      () =>
        new Promise(done => {
          resolve = done;
        })
    );
    mount();
    choosePrimary();
    enterText();
    consent();
    start();
    fireEvent.change(
      document.getElementById("document-review-first-requirement")!,
      { target: { value: standard.requirements[1].id } }
    );
    resolve(output());
    await waitFor(() => expect(ui.resetAnalyse).toHaveBeenCalled());
    expect(screen.queryByText("SYNTHETIC RESULT")).toBeNull();
    expect(screen.queryByRole("meter")).toBeNull();
  });
});
