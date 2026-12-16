import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { emptyPageDocument, type PageDocument } from "@shared/page-studio";
import {
  LanguageProvider,
  translateOriginal,
  translations,
  useLanguage,
} from "@/contexts/LanguageContext";
import { uiLiteralTranslations } from "@/lib/ui-literal-translations";
import {
  StudioLanguageBoundary,
  useStudioBaseLanguage,
  useStudioPageTexts,
  useStudioTranslationPreview,
} from "./StudioLanguageBoundary";

const mock = vi.hoisted(() => ({
  user: { id: 1, role: "admin", mustChangePassword: false } as {
    id: number;
    role: string;
    mustChangePassword: boolean;
  } | null,
  projectId: 11,
  allProjects: false,
  keys: ["Dashboard", "Documentação"],
  response: {
    data: undefined as { document: PageDocument } | undefined,
    isFetchedAfterMount: true,
    error: null as Error | null,
  },
  query: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: mock.user }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: { id: mock.projectId },
    isAllProjects: mock.allProjects,
  }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    pageStudio: {
      getPage: {
        useQuery: (...args: unknown[]) => {
          mock.query(...args);
          return mock.response;
        },
      },
    },
  },
}));

let captured: {
  preview: ReturnType<typeof useStudioTranslationPreview>;
  getTexts: ReturnType<typeof useStudioPageTexts>["getTexts"];
  base: ReturnType<typeof useStudioBaseLanguage>;
};
function Probe() {
  const { t, language } = useLanguage();
  captured = {
    preview: useStudioTranslationPreview(),
    getTexts: useStudioPageTexts().getTexts,
    base: useStudioBaseLanguage(),
  };
  return React.createElement(
    "main",
    { "data-testid": "page", "data-language": language },
    ...mock.keys.map((key, index) =>
      React.createElement(
        "p",
        { key: index, "data-testid": `copy-${index}` },
        t(key)
      )
    )
  );
}
function harness(
  location: Pick<ReturnType<typeof memoryLocation>, "hook">,
  boundary = true
) {
  const children = boundary
    ? React.createElement(StudioLanguageBoundary, {
        children: React.createElement(Probe),
      })
    : React.createElement(Probe);
  return React.createElement(LanguageProvider, {
    children: React.createElement(Router, { hook: location.hook, children }),
  });
}
function overrideDocument() {
  return {
    ...emptyPageDocument(),
    translations: [
      { key: "Dashboard", pt: "Painel privado", en: "Private panel" },
    ],
  };
}
const copy = (index = 0) => screen.getByTestId(`copy-${index}`).textContent;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("React", React);
  localStorage.clear();
  mock.user = { id: 1, role: "admin", mustChangePassword: false };
  mock.projectId = 11;
  mock.allProjects = false;
  mock.keys = ["Dashboard", "Documentação"];
  mock.response = {
    data: {
      document: {
        ...emptyPageDocument(),
        translations: [
          { key: "Dashboard", pt: "Painel guardado", en: "Saved panel" },
        ],
      },
    },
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

describe("original UI translations", () => {
  it("preserves literal EN precedence and original PT, including literal-only keys and unknown fallback", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const key = Object.keys(uiLiteralTranslations).find(
      key =>
        translations[key] && translations[key].en !== uiLiteralTranslations[key]
    );
    expect(key).toBeTruthy();
    expect(translateOriginal(key!, "en")).toBe(uiLiteralTranslations[key!]);
    expect(translateOriginal(key!, "pt")).toBe(translations[key!].pt);
    const literalOnly = Object.keys(uiLiteralTranslations).find(
      key => !Object.prototype.hasOwnProperty.call(translations, key)
    );
    expect(literalOnly).toBeTruthy();
    expect(translateOriginal(literalOnly!, "en")).toBe(
      uiLiteralTranslations[literalOnly!]
    );
    expect(translateOriginal(literalOnly!, "pt")).toBe(literalOnly);
    expect(translateOriginal("synthetic-unmapped-ui-key", "en")).toBe(
      "synthetic-unmapped-ui-key"
    );
    warning.mockRestore();
  });
});

describe("StudioLanguageBoundary page texts and local language", () => {
  it("catalogues only exact dictionary keys actually used, deduplicates them and returns originals, not overrides", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const literalOnly = Object.keys(uiLiteralTranslations).find(
      key => !Object.prototype.hasOwnProperty.call(translations, key)
    )!;
    mock.keys = [
      "Dashboard",
      "Dashboard",
      "Documentação",
      literalOnly,
      "synthetic-user-content",
      "constructor",
      "__proto__",
    ];
    render(harness(memoryLocation({ path: "/dashboard" })));
    expect(copy()).toBe("Painel guardado");
    expect(captured.getTexts()).toEqual([
      {
        key: "Dashboard",
        pt: translateOriginal("Dashboard", "pt"),
        en: translateOriginal("Dashboard", "en"),
      },
      { key: "Documentação", pt: "Documentação", en: "Documentation" },
      {
        key: literalOnly,
        pt: literalOnly,
        en: uiLiteralTranslations[literalOnly],
      },
    ]);
    const snapshot = captured.getTexts();
    snapshot.pop();
    expect(captured.getTexts()).toHaveLength(3);
    expect(
      warning.mock.calls.some(args =>
        String(args[0]).includes("Cannot update a component")
      )
    ).toBe(false);
  });

  it("changes page language and fallback copy locally without changing the real preference, HTML language or storage", () => {
    render(harness(memoryLocation({ path: "/dashboard" })));
    const write = vi.spyOn(Storage.prototype, "setItem");
    const setter = captured.preview;
    const getTexts = captured.getTexts;
    const draft = overrideDocument();
    act(() => setter(draft, "en"));
    expect(screen.getByTestId("page").getAttribute("data-language")).toBe("en");
    expect(copy()).toBe("Private panel");
    expect(copy(1)).toBe("Documentation");
    expect(captured.base.language).toBe("pt");
    expect(captured.base.t("Documentação")).toBe("Documentação");
    expect(document.documentElement.lang).toBe("pt-PT");
    expect(localStorage.getItem("app_lang")).toBeNull();
    expect(write).not.toHaveBeenCalled();
    expect(captured.preview).toBe(setter);
    expect(captured.getTexts).toBe(getTexts);
    act(() => setter(draft, "pt"));
    expect(copy()).toBe("Painel privado");
    expect(copy(1)).toBe("Documentação");
    act(() => setter(null, "en"));
    expect(copy()).toBe("Painel guardado");
    expect(screen.getByTestId("page").getAttribute("data-language")).toBe("pt");
    expect(write).not.toHaveBeenCalled();
    expect(mock.response.data!.document.translations[0].pt).toBe(
      "Painel guardado"
    );
  });

  it("keeps the setter stable across real preference changes and supports document-only callers", () => {
    render(harness(memoryLocation({ path: "/dashboard" })));
    const setter = captured.preview;
    act(() => setter(overrideDocument()));
    expect(copy()).toBe("Painel privado");
    act(() => captured.base.setLanguage("en"));
    expect(captured.preview).toBe(setter);
    expect(copy()).toBe("Private panel");
    expect(copy(1)).toBe("Documentation");
    expect(captured.base.language).toBe("en");
    expect(localStorage.getItem("app_lang")).toBe("en");
    act(() => setter(null));
    expect(copy()).toBe("Saved panel");
  });

  it.each(["project", "route", "user", "role", "all-projects"] as const)(
    "resets preview language, overrides and collected keys on a %s scope change",
    scope => {
      const location = memoryLocation({ path: "/dashboard" });
      const view = render(harness(location));
      act(() => captured.preview(overrideDocument(), "en"));
      expect(copy()).toBe("Private panel");
      expect(captured.getTexts().map(text => text.key)).toContain("Dashboard");
      mock.keys = ["Calendário"];
      if (scope === "project") mock.projectId = 22;
      if (scope === "user") mock.user = { ...mock.user!, id: 2 };
      if (scope === "role") mock.user = { ...mock.user!, role: "op" };
      if (scope === "all-projects") mock.allProjects = true;
      if (scope === "route") act(() => location.navigate("/welcome"));
      view.rerender(harness(location));
      expect(copy()).toBe("Calendário");
      expect(screen.getByTestId("page").getAttribute("data-language")).toBe(
        "pt"
      );
      expect(captured.getTexts()).toEqual([
        { key: "Calendário", pt: "Calendário", en: "Calendar" },
      ]);
      expect(mock.query).toHaveBeenLastCalledWith(
        {
          projectId:
            scope === "all-projects" ? null : scope === "project" ? 22 : 11,
          route: scope === "route" ? "/welcome" : "/dashboard",
        },
        expect.objectContaining({
          retry: false,
          staleTime: 0,
          refetchOnMount: "always",
        })
      );
    }
  );

  it.each(["op", "pm", "must-change-password"])(
    "does not accept direct document/language preview for %s",
    role => {
      if (role === "must-change-password") mock.user!.mustChangePassword = true;
      else mock.user!.role = role;
      render(harness(memoryLocation({ path: "/dashboard" })));
      act(() => captured.preview(overrideDocument(), "en"));
      expect(copy()).toBe(
        role === "must-change-password" ? "Dashboard" : "Painel guardado"
      );
      expect(copy(1)).toBe("Documentação");
      expect(screen.getByTestId("page").getAttribute("data-language")).toBe(
        "pt"
      );
      expect(mock.query).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ enabled: role !== "must-change-password" })
      );
    }
  );

  it.each(["stale", "error"] as const)(
    "refuses retained cached documents on a %s fresh-read state",
    state => {
      const location = memoryLocation({ path: "/dashboard" });
      const view = render(harness(location));
      expect(copy()).toBe("Painel guardado");
      mock.user = { ...mock.user!, id: 2 };
      mock.response.isFetchedAfterMount = state !== "stale";
      mock.response.error =
        state === "error" ? new Error("Synthetic access rejection") : null;
      view.rerender(harness(location));
      expect(copy()).toBe("Dashboard");
      mock.response = {
        data: { document: overrideDocument() },
        isFetchedAfterMount: true,
        error: null,
      };
      view.rerender(harness(location));
      expect(copy()).toBe("Painel privado");
    }
  );

  it.each(["logout", "unsupported-route"] as const)(
    "drops preview and catalogue on %s, without querying",
    scope => {
      const location = memoryLocation({ path: "/dashboard" });
      const view = render(harness(location));
      act(() => captured.preview(overrideDocument(), "en"));
      expect(copy()).toBe("Private panel");
      mock.query.mockClear();
      if (scope === "logout") mock.user = null;
      else act(() => location.navigate("/not-a-studio-route"));
      view.rerender(harness(location));
      expect(copy()).toBe("Dashboard");
      expect(captured.getTexts()).toEqual([]);
      expect(captured.base.language).toBe("pt");
      expect(mock.query).not.toHaveBeenCalled();
    }
  );

  it("provides the real LanguageContext as the base hook fallback when used outside Boundary", () => {
    render(harness(memoryLocation({ path: "/dashboard" }), false));
    expect(captured.base.language).toBe("pt");
    act(() => captured.base.setLanguage("en"));
    expect(copy(1)).toBe("Documentation");
    expect(captured.base.language).toBe("en");
    expect(captured.getTexts()).toEqual([]);
  });
});
