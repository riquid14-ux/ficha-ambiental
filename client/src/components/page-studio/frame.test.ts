import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { emptyPageDocument } from "@shared/page-studio";
import { PageStudioFrame } from "./PageStudioFrame";
import { useLanguage } from "@/contexts/LanguageContext";

const mock = vi.hoisted(() => ({
  role: "admin",
  query: vi.fn(),
  mutate: vi.fn(),
  refetch: vi.fn(),
  setData: vi.fn(),
  document: {
    title: { pt: "Guardado", en: "Saved" },
    description: { pt: "", en: "" },
    widgets: [],
    translations: [{ key: "Dashboard", pt: "Painel local", en: "Local panel" }],
  },
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: 1, role: mock.role, mustChangePassword: false },
    loading: false,
  }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({ activeProject: null, loading: false }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    pageStudio: {
      getPage: {
        useQuery: (...args: unknown[]) => {
          mock.query(...args);
          return {
            data: {
              document: mock.document,
              revision: 7,
              updatedAt: null,
              updatedBy: null,
            },
            isFetchedAfterMount: true,
            error: null,
            refetch: mock.refetch,
          };
        },
      },
      listOperationPages: {
        useQuery: () => ({
          data: undefined,
          isFetchedAfterMount: true,
          error: null,
        }),
      },
      savePage: {
        useMutation: () => ({ mutateAsync: mock.mutate, isPending: false }),
      },
    },
    useUtils: () => ({ pageStudio: { getPage: { setData: mock.setData } } }),
  },
}));
function Core() {
  const { t } = useLanguage();
  return React.createElement(
    "div",
    { "data-testid": "core" },
    `Core: ${t("Dashboard")}`
  );
}
function frame(route = "/dashboard") {
  return React.createElement(PageStudioFrame, {
    projectId: null,
    route,
    children: React.createElement(Core),
  });
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
beforeEach(() => {
  mock.role = "admin";
  mock.query.mockClear();
  mock.mutate.mockReset();
  mock.refetch.mockReset();
  mock.document = {
    ...emptyPageDocument(),
    title: { pt: "Guardado", en: "Saved" },
    translations: [{ key: "Dashboard", pt: "Painel local", en: "Local panel" }],
  };
});
describe("PageStudioFrame integration", () => {
  it("wraps the untouched core with exact page translations and hides editing for non-admins", () => {
    mock.role = "op";
    render(frame());
    expect(screen.getByTestId("core").textContent).toBe("Core: Painel local");
    expect(
      screen.queryByRole("button", { name: "Abrir Studio da página" })
    ).toBeNull();
  });
  it("keeps the draft after a revision conflict and reloads only after explicit confirmation", async () => {
    mock.mutate.mockRejectedValue(
      Object.assign(new Error("Revisão em conflito"), {
        data: { code: "CONFLICT" },
      })
    );
    mock.refetch.mockResolvedValue({
      data: {
        document: {
          ...emptyPageDocument(),
          title: { pt: "Versão remota", en: "Remote version" },
        },
        revision: 8,
      },
      error: null,
    });
    render(frame());
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Studio da página" })
    );
    const input = await screen.findByLabelText("Título adicional da página");
    fireEvent.change(input, { target: { value: "Meu rascunho" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar conteúdo" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "rascunho foi preservado"
      )
    );
    expect((input as HTMLInputElement).value).toBe("Meu rascunho");
    expect(mock.mutate.mock.calls[0][0].expectedRevision).toBe(7);
    expect(mock.refetch).not.toHaveBeenCalled();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Recarregar versão guardada" })
    );
    expect(mock.refetch).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Recarregar versão guardada" })
    );
    await waitFor(() =>
      expect((input as HTMLInputElement).value).toBe("Versão remota")
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("resets draft and closes editor immediately when route changes", async () => {
    const view = render(frame());
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Studio da página" })
    );
    fireEvent.change(
      await screen.findByLabelText("Título adicional da página"),
      { target: { value: "Não transportar" } }
    );
    view.rerender(frame("/welcome"));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Studio da página" })
    );
    expect(
      (
        (await screen.findByLabelText(
          "Título adicional da página"
        )) as HTMLInputElement
      ).value
    ).toBe("Guardado");
  });
  it("previews unsaved content privately without saving or duplicating core content", async () => {
    render(frame());
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Studio da página" })
    );
    fireEvent.change(
      await screen.findByLabelText("Título adicional da página"),
      {
        target: { value: "Preview privado" },
      }
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver na página" }));
    expect(
      screen.getByRole("heading", { name: "Preview privado" })
    ).toBeTruthy();
    expect(screen.getAllByTestId("core")).toHaveLength(1);
    expect(mock.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Terminar preview" }));
    expect(screen.getByRole("heading", { name: "Guardado" })).toBeTruthy();
  });
  it("never queries page documents for unknown routes", () => {
    render(frame("/unrecognized"));
    expect(mock.query).not.toHaveBeenCalled();
    expect(screen.getByTestId("core")).toBeTruthy();
  });
});
