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
import {
  TRAINING_ACKNOWLEDGEMENTS,
  buildTrainingTopics,
} from "../shared/standards-training";
const ui = vi.hoisted(() => ({
  language: "pt",
  admin: false,
  courses: [] as any[],
  reader: undefined as any,
  read: vi.fn(),
  next: vi.fn(),
  complete: vi.fn(),
  refetch: vi.fn(),
  accessError: null as any,
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: ui.language }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    standardsTraining: {
      access: {
        useQuery: () => ({
          data: ui.accessError ? undefined : { canManage: ui.admin },
          error: ui.accessError,
          isLoading: false,
          refetch: ui.refetch,
        }),
      },
      list: {
        useQuery: () => ({
          data: { items: ui.courses, nextCursor: null },
          isLoading: false,
          refetch: ui.refetch,
        }),
      },
      adminList: {
        useQuery: () => ({
          data: { items: ui.courses, nextCursor: null },
          isLoading: false,
          refetch: ui.refetch,
        }),
      },
      read: {
        useQuery: (input: unknown) => {
          ui.read(input);
          return { data: ui.reader, isLoading: false, refetch: ui.refetch };
        },
      },
      next: { useMutation: () => ({ mutateAsync: ui.next }) },
      complete: { useMutation: () => ({ mutateAsync: ui.complete }) },
      save: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      extract: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      publish: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      myCompletions: {
        useQuery: () => ({
          data: { items: [], nextCursor: null },
          isLoading: false,
        }),
      },
      report: {
        useQuery: () => ({
          data: { items: [], nextCursor: null },
          isLoading: false,
        }),
      },
      exportCsv: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
  },
}));
import { StandardsTraining } from "../client/src/components/standards/StandardsTraining";
const course = () => ({
  id: 18,
  title: "Synthetic course",
  description: "Source text only",
  standardIds: [],
  requirementRefs: [],
  requiredTopics: ["Required info"],
  extractedTopics: [{ text: "Slide info", source: "slide", position: 2 }],
  topics: buildTrainingTopics(
    ["Required info"],
    [{ text: "Slide info", source: "slide", position: 2 }]
  ),
  fileName: "synthetic.pdf",
  mimeType: "application/pdf",
  version: 3,
  digest: "abc",
  published: true,
  updatedAt: new Date(),
});
beforeEach(() => {
  Object.assign(globalThis, { React });
  vi.clearAllMocks();
  ui.language = "pt";
  ui.admin = false;
  ui.courses = [];
  ui.reader = undefined;
  ui.accessError = null;
  ui.refetch.mockResolvedValue({});
  ui.next.mockResolvedValue({});
  ui.complete.mockResolvedValue({});
});
afterEach(cleanup);
describe("standalone training UI", () => {
  it("renders an honest empty state without workspace or seeded courses", () => {
    render(React.createElement(StandardsTraining));
    expect(
      screen.getByText("Nenhuma formação publicada disponível.")
    ).toBeTruthy();
    expect(screen.queryByText("Gerir formações")).toBeNull();
    expect(screen.getByText(/Não prova compreensão/)).toBeTruthy();
  });
  it("renders bilingual controls and admin-only management/report tabs", () => {
    ui.language = "en";
    ui.admin = true;
    render(React.createElement(StandardsTraining));
    expect(
      screen.getByRole("button", { name: "Manage training" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Completion register" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Manage training" }));
    fireEvent.click(screen.getByRole("button", { name: "New training" }));
    expect(screen.getByText("Linked standards")).toBeTruthy();
    expect(
      screen.getByText(/Changing content creates a new draft version/)
    ).toBeTruthy();
  });
  it("opens current topic without writing completion and sends only server stage on NEXT", async () => {
    ui.courses = [course()];
    ui.reader = {
      course: course(),
      progress: { topicsRead: [], acknowledgedAt: null },
      stageToken: "server-stage",
      downloadUrl: "/api/storage/object/standards-training/synthetic.pdf",
    };
    render(React.createElement(StandardsTraining));
    fireEvent.click(
      screen.getByRole("button", { name: "Iniciar / continuar" })
    );
    expect(ui.complete).not.toHaveBeenCalled();
    expect(
      screen.getByText("Slide info", { selector: ".std-training-topic p" })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Li este tópico — seguinte" })
    );
    await waitFor(() =>
      expect(ui.next).toHaveBeenCalledWith({
        courseId: 18,
        version: 3,
        topicId: "source:0",
        stageToken: "server-stage",
      })
    );
    expect(ui.complete).not.toHaveBeenCalled();
  });
  it("requires final explicit checkbox after all topics and sends exact acknowledgement", async () => {
    ui.courses = [course()];
    ui.reader = {
      course: course(),
      progress: {
        topicsRead: ["source:0", "required:0"],
        acknowledgedAt: null,
      },
      stageToken: null,
      downloadUrl: "/api/storage/object/standards-training/synthetic.pdf",
    };
    render(React.createElement(StandardsTraining));
    fireEvent.click(
      screen.getByRole("button", { name: "Iniciar / continuar" })
    );
    const finish = screen.getByRole("button", {
      name: "Confirmar receção de toda a informação",
    }) as HTMLButtonElement;
    expect(finish.disabled).toBe(true);
    expect(ui.complete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(finish.disabled).toBe(false);
    fireEvent.click(finish);
    await waitFor(() =>
      expect(ui.complete).toHaveBeenCalledWith({
        courseId: 18,
        version: 3,
        language: "pt",
        acknowledgement: TRAINING_ACKNOWLEDGEMENTS.pt,
      })
    );
  });
  it("shows access failures rather than exposing courses", () => {
    ui.courses = [course()];
    ui.accessError = new Error("Forbidden");
    render(React.createElement(StandardsTraining));
    expect(screen.getByRole("alert").textContent).toBe("Forbidden");
    expect(screen.queryByText("Synthetic course")).toBeNull();
  });
});
