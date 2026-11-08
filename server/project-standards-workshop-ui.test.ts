// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  WORKSHOP_SEED,
  workshopOrigin,
} from "../shared/project-standards-workshop";
const mocks = vi.hoisted(() => ({
  ws: null as any,
  refetch: vi.fn(),
  stage: vi.fn(),
  confirm: vi.fn(),
  save: vi.fn(),
  discard: vi.fn(),
  language: "pt",
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mocks.language }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    projectStandards: {
      workshop: {
        workspace: {
          useQuery: () => ({
            data: mocks.ws,
            isLoading: false,
            error: null,
            refetch: mocks.refetch,
          }),
        },
        history: {
          useQuery: () => ({ data: [], isFetching: false, refetch: vi.fn() }),
        },
        stage: {
          useMutation: () => ({ mutateAsync: mocks.stage, isPending: false }),
        },
        confirm: {
          useMutation: () => ({ mutateAsync: mocks.confirm, isPending: false }),
        },
        discard: {
          useMutation: () => ({ mutateAsync: mocks.discard, isPending: false }),
        },
        saveRow: {
          useMutation: () => ({ mutateAsync: mocks.save, isPending: false }),
        },
        export: {
          useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
        },
      },
    },
  },
}));
import ProjectStandardsWorkshop from "../client/src/components/standards/ProjectStandardsWorkshop";
function ui() {
  return render(
    React.createElement(ProjectStandardsWorkshop, {
      projectId: 1,
      projectCode: "SIN04",
      context: "SIN04",
    })
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.language = "pt";
  mocks.ws = {
    rows: structuredClone(WORKSHOP_SEED),
    origin: workshopOrigin("SIN04"),
    draft: null,
    canWrite: true,
    persisted: true,
    revision: 3,
    projectCode: "SIN04",
    updatedAt: null,
  };
  mocks.refetch.mockResolvedValue({});
  mocks.save.mockResolvedValue({ revision: 4 });
  mocks.confirm.mockResolvedValue({ revision: 4 });
});
afterEach(cleanup);
describe("workshop interactive UI", () => {
  it("starts compact by attribute, and full view exposes exactly 18 headers", () => {
    ui();
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
    expect(
      screen.getByRole("button", { name: "Abrir atributo EN-01" })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Visão completa · 18 colunas" })
    );
    expect(screen.getAllByRole("columnheader")).toHaveLength(18);
    expect(mocks.stage).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("filters theme, lead and source building states", () => {
    ui();
    fireEvent.change(screen.getByLabelText("Tema"), {
      target: { value: "Energy & efficiency" },
    });
    expect(
      screen.getAllByRole("button", { name: /Abrir atributo EN-/ })
    ).toHaveLength(6);
    fireEvent.change(screen.getByLabelText("Responsável"), {
      target: { value: "Power" },
    });
    expect(
      screen.queryByRole("button", { name: /Abrir atributo EN-/ })
    ).toBeNull();
  });
  it("shows source scope warning and live recorded-state summary", () => {
    ui();
    expect(
      screen.getByText(/Textos Orange são fonte exclusiva SIN04/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resumo por tema" }));
    const table = screen.getByRole("table");
    const total = within(table).getByText("Total", {
      selector: "tfoot th",
    }).parentElement!;
    expect(
      Array.from(total.querySelectorAll("td")).map(cell => cell.textContent)
    ).toEqual(["1", "12", "1", "17", "16", "47"]);
  });
  it("opens all real fields and linked references; typing does not persist until save", async () => {
    ui();
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir atributo EN-01" })
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("Norma / benchmark")).toBeTruthy();
    expect(
      within(dialog).getByLabelText("Cliente · texto fonte SIN04")
    ).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Estado de alinhamento"), {
      target: { value: "Aligned" },
    });
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Guardar revisão" })
    );
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 1,
          expectedRevision: 3,
          row: expect.objectContaining({ id: "EN-01", gapStatus: "Aligned" }),
        })
      )
    );
  });
  it("read-only user cannot seed, import or edit but retains detail view", () => {
    mocks.ws.canWrite = false;
    ui();
    expect(
      screen.queryByRole("button", { name: "Preparar seed (47 atributos)" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Importar Excel / CSV / JSON" })
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir atributo EN-01" })
    );
    expect(
      screen.queryByRole("button", { name: "Guardar revisão" })
    ).toBeNull();
  });
  it("requires review and an explicit overwrite checkbox before import confirmation", async () => {
    mocks.ws.draft = {
      id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
      rows: structuredClone(WORKSHOP_SEED),
      origin: workshopOrigin("SIN04"),
      createdBy: 7,
      createdAt: 0,
    };
    ui();
    const button = screen.getByRole("button", {
      name: "Confirmar aplicação do rascunho",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(mocks.confirm).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByLabelText(
        "Revi os dados e confirmo a aplicação como PROPOSTA."
      )
    );
    expect(button.disabled).toBe(true);
    fireEvent.click(
      screen.getByLabelText(
        "Confirmo substituir apenas o workshop guardado neste projeto; a matriz anterior fica intacta."
      )
    );
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() =>
      expect(mocks.confirm).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 1,
          expectedRevision: 3,
          confirmed: true,
          overwriteConfirmed: true,
        })
      )
    );
  });
  it("shows references and all English UI text when language is EN", () => {
    mocks.language = "en";
    ui();
    expect(screen.getByText("Standards matrix · Workshop")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "References" }));
    expect(screen.getByText("References · 21")).toBeTruthy();
    expect(screen.getByText("DCAPE (per building)")).toBeTruthy();
  });
});
