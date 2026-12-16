import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Router, Switch, useLocation } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { emptyPageDocument, type PageDocument } from "@shared/page-studio";
import { LanguageProvider, useLanguage } from "@/contexts/LanguageContext";
import { useProject } from "@/contexts/ProjectContext";
import { PageStudioFrame } from "./PageStudioFrame";
import {
  StudioLanguageBoundary,
  useStudioTranslationPreview,
} from "./StudioLanguageBoundary";

type Envelope = {
  document: PageDocument;
  revision: number;
  updatedAt: null;
  updatedBy: null;
};

const mock = vi.hoisted(() => ({
  user: { id: 1, role: "admin", mustChangePassword: false } as {
    id: number;
    role: string;
    mustChangePassword: boolean;
  } | null,
  activeProject: {
    id: 11,
    code: "SIN01",
    enabledModules: '["operacao"]',
  },
  isAllProjects: false,
  response: {
    data: undefined as Envelope | undefined,
    isFetchedAfterMount: true,
    error: null as Error | null,
  },
  query: vi.fn(),
  mutate: vi.fn(),
  refetch: vi.fn(),
  setData: vi.fn(),
}));

vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: mock.user, loading: false }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: mock.activeProject,
    isAllProjects: mock.isAllProjects,
    loading: false,
  }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    pageStudio: {
      getPage: {
        useQuery: (...args: unknown[]) => {
          mock.query(...args);
          // Deliberately retain data even during a stale read or an error:
          // consumers, rather than this mock, must reject that cache.
          return { ...mock.response, refetch: mock.refetch };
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

function pageDocument(
  pt = "Painel guardado",
  en = "Saved panel"
): PageDocument {
  return {
    ...emptyPageDocument(),
    title: { pt: "Título guardado", en: "Saved title" },
    translations: [{ key: "Dashboard", pt, en }],
  };
}

function envelope(document = pageDocument()): Envelope {
  return { document, revision: 7, updatedAt: null, updatedBy: null };
}

// This deliberately calls the hook in the PAGE, before returning its Frame.
// Wrapping only Frame's children in a provider cannot translate these values.
function Page() {
  const { t, language, setLanguage } = useLanguage();
  const { activeProject, isAllProjects } = useProject();
  const [route] = useLocation();
  return React.createElement(PageStudioFrame, {
    route,
    projectId: isAllProjects ? null : (activeProject?.id ?? null),
    children: React.createElement(
      "main",
      { "data-testid": "page", "data-language": language },
      React.createElement("p", { "data-testid": "page-label" }, t("Dashboard")),
      React.createElement(
        "p",
        { "data-testid": "fallback" },
        t("Documentação")
      ),
      React.createElement(
        "button",
        { onClick: () => setLanguage("pt") },
        "Idioma PT"
      ),
      React.createElement(
        "button",
        { onClick: () => setLanguage("en") },
        "Idioma EN"
      ),
      React.createElement(PreviewRequest)
    ),
  });
}

// Exercise the real preview context even if a non-admin attempts to set it.
// This does not mock either LanguageProvider or StudioLanguageBoundary.
function PreviewRequest() {
  const setPreview = useStudioTranslationPreview();
  return React.createElement(
    "button",
    {
      onClick: () =>
        setPreview(pageDocument("Preview proibido", "Forbidden preview")),
    },
    "Pedir preview"
  );
}

function harness(location: Pick<ReturnType<typeof memoryLocation>, "hook">) {
  return React.createElement(LanguageProvider, {
    children: React.createElement(Router, {
      hook: location.hook,
      children: React.createElement(StudioLanguageBoundary, {
        children: React.createElement(
          Switch,
          null,
          React.createElement(Route, { path: "/dashboard", component: Page }),
          React.createElement(Route, { path: "/welcome", component: Page }),
          React.createElement(Route, { path: "/ficha/:id", component: Page }),
          React.createElement(Route, { component: Page })
        ),
      }),
    }),
  });
}

function expectPage(text: string) {
  expect(screen.getByTestId("page-label").textContent).toBe(text);
  expect(screen.getAllByTestId("page")).toHaveLength(1);
}

async function previewDraft() {
  fireEvent.click(
    screen.getByRole("button", { name: "Abrir Studio da página" })
  );
  expect(
    screen.getByRole("complementary", { name: "Editor da página" })
  ).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    screen
      .getByRole("tab", { name: "Textos existentes" })
      .getAttribute("aria-selected")
  ).toBe("true");
  expect(screen.queryByLabelText("Título adicional da página")).toBeNull();
  expect(screen.getByTestId("page").closest("[inert]")).toBeTruthy();
  await userEvent.click(
    screen.getByRole("tab", { name: "Adicionar conteúdo" })
  );
  fireEvent.change(await screen.findByLabelText("Título adicional da página"), {
    target: { value: "Título privado" },
  });
  expect(screen.getByText("Título privado", { selector: "h1" })).toBeTruthy();
  await userEvent.click(screen.getByRole("tab", { name: "Textos existentes" }));
  fireEvent.change(await screen.findByLabelText("Português (PT)"), {
    target: { value: "Painel privado" },
  });
  // The open workspace previews the draft at the PAGE hook immediately,
  // without publishing it or requiring a separate preview action.
  await waitFor(() => expectPage("Painel privado"));
  fireEvent.change(screen.getByLabelText("English (EN)"), {
    target: { value: "Private panel" },
  });
  expectPage("Painel privado");
  expect(mock.mutate).not.toHaveBeenCalled();
  expect(mock.setData).not.toHaveBeenCalled();
  expect(mock.response.data!.document).toEqual(pageDocument());
}

beforeEach(() => {
  vi.clearAllMocks();
  // This focused config uses classic JSX; LanguageProvider intentionally
  // remains the real application implementation, without a provider mock.
  vi.stubGlobal("React", React);
  localStorage.clear();
  mock.user = { id: 1, role: "admin", mustChangePassword: false };
  mock.activeProject = {
    id: 11,
    code: "SIN01",
    enabledModules: '["operacao"]',
  };
  mock.isAllProjects = false;
  mock.response = {
    data: envelope(),
    isFetchedAfterMount: true,
    error: null,
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("StudioLanguageBoundary page-level integration", () => {
  it("translates a page hook called before Frame and follows real PT/EN language changes", () => {
    mock.response.data!.document.translations.push({
      key: "Documentação",
      pt: "",
      en: "",
    });
    render(harness(memoryLocation({ path: "/dashboard" })));
    expectPage("Painel guardado");
    expect(screen.getByTestId("fallback").textContent).toBe("Documentação");
    expect(mock.query).toHaveBeenCalledWith(
      { projectId: 11, route: "/dashboard" },
      expect.objectContaining({
        enabled: true,
        retry: false,
        staleTime: 0,
        refetchOnMount: "always",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Idioma EN" }));
    expectPage("Saved panel");
    expect(screen.getByTestId("fallback").textContent).toBe("Documentation");
    expect(document.documentElement.lang).toBe("en");
    expect(localStorage.getItem("app_lang")).toBe("en");
    fireEvent.click(screen.getByRole("button", { name: "Idioma PT" }));
    expectPage("Painel guardado");
    expect(document.documentElement.lang).toBe("pt-PT");
  });

  it("previews unsaved translations at the page hook in both languages, then restores saved text", async () => {
    render(harness(memoryLocation({ path: "/dashboard" })));
    await previewDraft();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Pré-visualizar em EN" })
    );
    expectPage("Private panel");
    expect(screen.getByTestId("fallback").textContent).toBe("Documentation");
    expect(screen.getByTestId("page").getAttribute("data-language")).toBe("en");
    expect(document.documentElement.lang).toBe("pt-PT");
    expect(localStorage.getItem("app_lang")).toBeNull();
    expect(
      screen.getByRole("complementary", { name: "Editor da página" })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Pré-visualizar em PT" })
    );
    expectPage("Painel privado");
    expect(screen.getByTestId("fallback").textContent).toBe("Documentação");
    fireEvent.click(
      screen.getByRole("button", { name: "Fechar editor e voltar à página" })
    );
    await waitFor(() => expectPage("Painel guardado"));
    expect(
      screen.queryByRole("complementary", { name: "Editor da página" })
    ).toBeNull();
    expect(screen.getByTestId("page").closest("[inert]")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Título guardado" })
    ).toBeTruthy();
    expect(screen.queryByText("Título privado")).toBeNull();
    expect(mock.mutate).not.toHaveBeenCalled();
    expect(mock.setData).not.toHaveBeenCalled();
    expect(mock.response.data!.document.translations[0].pt).toBe(
      "Painel guardado"
    );
  });

  it("keeps OP on saved translations and rejects even a direct preview-context request", () => {
    mock.user!.role = "op";
    render(harness(memoryLocation({ path: "/dashboard" })));
    expectPage("Painel guardado");
    expect(
      screen.queryByRole("button", { name: "Abrir Studio da página" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pedir preview" }));
    expectPage("Painel guardado");
    fireEvent.click(screen.getByRole("button", { name: "Idioma EN" }));
    expectPage("Saved panel");
    expect(screen.queryByText("Preview proibido")).toBeNull();
    expect(screen.queryByText("Forbidden preview")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.queryByRole("complementary", { name: "Editor da página" })
    ).toBeNull();
    expect(mock.mutate).not.toHaveBeenCalled();
  });

  it.each(["project", "route", "user", "role", "all-projects"] as const)(
    "resets private preview, draft and editor when %s changes",
    async scope => {
      const location = memoryLocation({ path: "/dashboard" });
      const view = render(harness(location));
      await previewDraft();
      fireEvent.click(
        screen.getByRole("button", { name: "Pré-visualizar em EN" })
      );
      expectPage("Private panel");
      expect(
        screen.getByRole("complementary", { name: "Editor da página" })
      ).toBeTruthy();
      mock.response.data = envelope(
        pageDocument("Outro âmbito", "Other scope")
      );
      if (scope === "project")
        mock.activeProject = { ...mock.activeProject, id: 22 };
      if (scope === "user") mock.user = { ...mock.user!, id: 2 };
      if (scope === "role") mock.user = { ...mock.user!, role: "op" };
      if (scope === "all-projects") mock.isAllProjects = true;
      if (scope === "route") act(() => location.navigate("/welcome"));
      view.rerender(harness(location));
      expectPage("Outro âmbito");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(
        screen.queryByRole("complementary", { name: "Editor da página" })
      ).toBeNull();
      expect(screen.getByTestId("page").getAttribute("data-language")).toBe(
        "pt"
      );
      expect(screen.getByTestId("page").closest("[inert]")).toBeNull();
      expect(screen.queryByText("Private panel")).toBeNull();
      expect(screen.queryByText("Título privado")).toBeNull();
      expect(mock.query).toHaveBeenLastCalledWith(
        {
          projectId:
            scope === "all-projects" ? null : scope === "project" ? 22 : 11,
          route: scope === "route" ? "/welcome" : "/dashboard",
        },
        expect.any(Object)
      );
      if (scope !== "role") {
        fireEvent.click(
          screen.getByRole("button", { name: "Abrir Studio da página" })
        );
        expect(
          screen
            .getByRole("tab", { name: "Textos existentes" })
            .getAttribute("aria-selected")
        ).toBe("true");
        expect(
          (await screen.findByLabelText(
            "Português (PT)"
          )) as HTMLTextAreaElement
        ).toHaveProperty("value", "Outro âmbito");
        expect(screen.getByLabelText("English (EN)")).toHaveProperty(
          "value",
          "Other scope"
        );
        await userEvent.click(
          screen.getByRole("tab", { name: "Adicionar conteúdo" })
        );
        expect(
          await screen.findByLabelText("Título adicional da página")
        ).toHaveProperty("value", "Título guardado");
      } else {
        expect(
          screen.queryByRole("button", { name: "Abrir Studio da página" })
        ).toBeNull();
      }
      expect(mock.mutate).not.toHaveBeenCalled();
      expect(mock.setData).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["project", "stale"],
    ["project", "error"],
    ["route", "stale"],
    ["route", "error"],
    ["user", "stale"],
    ["user", "error"],
  ] as const)(
    "does not reveal retained cached data after a %s change with a %s query",
    (scope, queryState) => {
      const location = memoryLocation({ path: "/dashboard" });
      const view = render(harness(location));
      expectPage("Painel guardado");
      // Keep the previous envelope in data, as React Query can do, but mark
      // the new scope as not freshly fetched or as a failed read.
      mock.response.isFetchedAfterMount = queryState !== "stale";
      mock.response.error =
        queryState === "error" ? new Error("Access denied") : null;
      if (scope === "project")
        mock.activeProject = { ...mock.activeProject, id: 22 };
      if (scope === "user") mock.user = { ...mock.user!, id: 2 };
      if (scope === "route") act(() => location.navigate("/welcome"));
      view.rerender(harness(location));
      expectPage("Dashboard");
      expect(screen.queryByText("Painel guardado")).toBeNull();
      expect(screen.queryByText("Título guardado")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Idioma EN" }));
      expectPage("Dashboard");
      expect(screen.queryByText("Saved panel")).toBeNull();
      expect(screen.queryByText("Saved title")).toBeNull();
      mock.response = {
        data: envelope(pageDocument("Leitura nova", "Fresh read")),
        isFetchedAfterMount: true,
        error: null,
      };
      view.rerender(harness(location));
      expectPage("Fresh read");
      expect(mock.mutate).not.toHaveBeenCalled();
    }
  );

  it("drops translations and private preview on logout, without querying as an anonymous user", async () => {
    const location = memoryLocation({ path: "/dashboard" });
    const view = render(harness(location));
    await previewDraft();
    mock.user = null;
    mock.query.mockClear();
    view.rerender(harness(location));
    expectPage("Dashboard");
    expect(screen.queryByText("Título privado")).toBeNull();
    expect(screen.queryByText("Título guardado")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Abrir Studio da página" })
    ).toBeNull();
    expect(
      screen.queryByRole("complementary", { name: "Editor da página" })
    ).toBeNull();
    expect(mock.query).not.toHaveBeenCalled();
    expect(mock.mutate).not.toHaveBeenCalled();
    expect(mock.setData).not.toHaveBeenCalled();
  });

  it("normalizes a record route and never queries an unsupported route", () => {
    const location = memoryLocation({ path: "/ficha/123" });
    render(harness(location));
    expectPage("Painel guardado");
    expect(mock.query).toHaveBeenCalledWith(
      { projectId: 11, route: "/ficha" },
      expect.any(Object)
    );
    mock.query.mockClear();
    act(() => location.navigate("/unknown"));
    expectPage("Dashboard");
    expect(mock.query).not.toHaveBeenCalled();
  });
});
