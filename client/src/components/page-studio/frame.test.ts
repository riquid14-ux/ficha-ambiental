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
  preview: vi.fn(),
  native: vi.fn(),
  mounts: vi.fn(),
  document: {
    title: { pt: "Guardado", en: "Saved" },
    description: { pt: "", en: "" },
    widgets: [],
    translations: [{ key: "Dashboard", pt: "Painel local", en: "Local panel" }],
  } as ReturnType<typeof emptyPageDocument>,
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
vi.mock("./StudioLanguageBoundary", () => ({
  useStudioBaseLanguage: () => ({ language: "pt" }),
  useStudioTranslationPreview: () => mock.preview,
  useStudioPageTexts: () => ({
    getTexts: () => [{ key: "Dashboard", pt: "Dashboard", en: "Dashboard" }],
  }),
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
  const { t, language } = useLanguage();
  React.useEffect(() => {
    mock.mounts();
  }, []);
  return React.createElement(
    "div",
    { "data-testid": "core" },
    React.createElement("p", null, `Core: ${t("Dashboard")} (${language})`),
    React.createElement(
      "button",
      { "data-studio-action": "native", onClick: mock.native },
      "Editar dados reais"
    )
  );
}
function frame(route = "/dashboard") {
  return React.createElement(PageStudioFrame, {
    projectId: null,
    route,
    children: React.createElement(Core),
  });
}
function open() {
  fireEvent.click(
    screen.getByRole("button", { name: "Abrir Studio da página" })
  );
}
function tab(name: string) {
  const el = screen.getByRole("tab", { name });
  fireEvent.mouseDown(el, { button: 0, ctrlKey: false });
  fireEvent.click(el);
}
function content() {
  tab("Adicionar conteúdo");
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  mock.role = "admin";
  mock.query.mockClear();
  mock.mutate.mockReset();
  mock.refetch.mockReset();
  mock.preview.mockClear();
  mock.native.mockClear();
  mock.mounts.mockClear();
  mock.document = {
    ...emptyPageDocument(),
    title: { pt: "Guardado", en: "Saved" },
    translations: [{ key: "Dashboard", pt: "Painel local", en: "Local panel" }],
  };
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    fn(0);
    return 1;
  });
});

describe("PageStudioFrame contextual workspace", () => {
  it("shows saved translations but never editing tools for a non-admin", () => {
    mock.role = "op";
    render(frame());
    expect(screen.getByTestId("core").textContent).toContain("Painel local");
    expect(
      screen.queryByRole("button", { name: "Abrir Studio da página" })
    ).toBeNull();
  });
  it("opens with the same existing page mounted once instead of an empty preview", () => {
    render(frame());
    expect(mock.mounts).toHaveBeenCalledTimes(1);
    open();
    expect(
      screen.getByRole("complementary", { name: "Editor da página" })
    ).toBeTruthy();
    expect(screen.getAllByTestId("core")).toHaveLength(1);
    expect(mock.mounts).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("core").closest("[inert]")).toBeTruthy();
    expect(mock.mutate).not.toHaveBeenCalled();
  });
  it("keeps draft after conflict and reloads only on explicit confirmation", async () => {
    mock.mutate.mockRejectedValue(
      Object.assign(new Error("Conflito"), { data: { code: "CONFLICT" } })
    );
    mock.refetch.mockResolvedValue({
      data: {
        document: {
          ...emptyPageDocument(),
          title: { pt: "Versão remota", en: "Remote" },
        },
        revision: 8,
      },
      error: null,
    });
    render(frame());
    open();
    content();
    const input = await screen.findByLabelText("Título adicional da página");
    fireEvent.change(input, { target: { value: "Meu rascunho" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "rascunho foi preservado"
      )
    );
    expect((input as HTMLInputElement).value).toBe("Meu rascunho");
    expect(mock.mutate.mock.calls[0][0].expectedRevision).toBe(7);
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
  });
  it("clears draft and closes workspace on route change", async () => {
    const view = render(frame());
    open();
    content();
    fireEvent.change(
      await screen.findByLabelText("Título adicional da página"),
      { target: { value: "Não transportar" } }
    );
    view.rerender(frame("/welcome"));
    expect(screen.queryByRole("complementary")).toBeNull();
    open();
    content();
    expect(
      (
        (await screen.findByLabelText(
          "Título adicional da página"
        )) as HTMLInputElement
      ).value
    ).toBe("Guardado");
  });
  it("shows an unsaved heading on the real page immediately, then reverts and retains draft on closing", async () => {
    render(frame());
    open();
    content();
    fireEvent.change(
      await screen.findByLabelText("Título adicional da página"),
      { target: { value: "Preview privado" } }
    );
    expect(
      screen.getByText("Preview privado", { selector: "h1" })
    ).toBeTruthy();
    expect(mock.mutate).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Fechar editor e voltar à página" })
    );
    expect(screen.getByText("Guardado", { selector: "h1" })).toBeTruthy();
    open();
    content();
    expect(
      (
        (await screen.findByLabelText(
          "Título adicional da página"
        )) as HTMLInputElement
      ).value
    ).toBe("Preview privado");
  });
  it("previews EN without changing persistent language or duplicating core", () => {
    render(frame());
    open();
    fireEvent.click(
      screen.getByRole("button", { name: "Pré-visualizar em EN" })
    );
    expect(screen.getByTestId("core").textContent).toContain(
      "Local panel (en)"
    );
    expect(screen.getByText("Saved", { selector: "h1" })).toBeTruthy();
    expect(mock.preview).toHaveBeenLastCalledWith(expect.anything(), "en");
    expect(screen.getAllByTestId("core")).toHaveLength(1);
  });
  it("opens an annotated native editor rather than creating a second manual source", async () => {
    render(frame());
    open();
    tab("Dados e gráficos");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Editar dados reais" })[0]
    );
    await waitFor(() => expect(mock.native).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(mock.mutate).not.toHaveBeenCalled();
  });
  it("disables save before changes and discards only after confirmation", async () => {
    render(frame());
    open();
    expect(
      (
        screen.getByRole("button", {
          name: "Guardar alterações",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    content();
    fireEvent.change(
      await screen.findByLabelText("Título adicional da página"),
      { target: { value: "Descartar" } }
    );
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Descartar alterações editoriais" })
    );
    expect(screen.getByText("Descartar", { selector: "h1" })).toBeTruthy();
    confirm.mockReturnValue(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Descartar alterações editoriais" })
    );
    expect(screen.getByText("Guardado", { selector: "h1" })).toBeTruthy();
  });
  it("retains changes when pressing Escape and restores the published page", async () => {
    render(frame());
    open();
    content();
    fireEvent.change(
      await screen.findByLabelText("Título adicional da página"),
      { target: { value: "Rascunho escape" } }
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByText("Guardado", { selector: "h1" })).toBeTruthy();
    open();
    content();
    expect(
      (
        (await screen.findByLabelText(
          "Título adicional da página"
        )) as HTMLInputElement
      ).value
    ).toBe("Rascunho escape");
  });
  it("does not query unknown routes", () => {
    render(frame("/unrecognized"));
    expect(mock.query).not.toHaveBeenCalled();
    expect(screen.getByTestId("core")).toBeTruthy();
  });
});
