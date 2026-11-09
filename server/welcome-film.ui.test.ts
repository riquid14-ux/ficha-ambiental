// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  language: "pt" as "pt" | "en",
  reduced: false,
  projectCode: "TEST01",
  allProjects: false,
  navigate: vi.fn(),
}));
vi.mock("../client/src/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: state.language, t: (text: string) => text }),
}));
// Isolate the page layout from session/network/sidebar concerns; the real guard
// is covered by welcome-resilience.test.ts, not by this thin layout stub.
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) =>
    React.createElement("main", null, children),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 1, role: "admin", name: "Utilizador de teste", totpEnabled: 1, mustChangePassword: 0 } }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: { id: 1, code: state.projectCode, name: "Projeto de teste", enabledModules: null, pmAccessModules: null },
    isAllProjects: state.allProjects,
  }),
}));
vi.mock("@/hooks/useBrandImage", () => ({
  useBrandImage: () => ({ url: "/approved-poster.jpg", position: "center" }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: { partners: { myAccess: { useQuery: () => ({ data: undefined }) } } },
}));
vi.mock("wouter", () => ({ useLocation: () => ["/welcome", state.navigate] }));
import { NorthStartWelcomeFilm } from "../client/src/components/stand/NorthStartWelcomeFilm";
import Welcome from "../client/src/pages/Welcome";
import { NORTHSTART_WELCOME_FILM_URL } from "../shared/northstart-film";

beforeEach(() => {
  state.language = "pt";
  state.reduced = false;
  state.projectCode = "TEST01";
  state.allProjects = false;
  state.navigate.mockClear();
  vi.stubGlobal("React", React);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: state.reduced }))
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const mount = () =>
  render(
    React.createElement(NorthStartWelcomeFilm, {
      poster: "/approved-poster.jpg",
    })
  );

describe("North Start post-login film", () => {
  it("streams the exact film with native controls and never hides it waiting on an external provider", () => {
    const { container } = mount();
    const video = container.querySelector("video")!;
    expect(video.getAttribute("src")).toBe(NORTHSTART_WELCOME_FILM_URL);
    expect(video.controls).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(video.poster).toContain("/approved-poster.jpg");
    expect(video.preload).toBe("metadata");
    expect(container.querySelector("iframe")).toBeNull();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it("keeps native controls and the page available when a browser rejects autoplay", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new Error("Synthetic autoplay blocked"));
    const { container } = mount();
    await Promise.resolve();
    const video = container.querySelector("video")!;
    expect(video).not.toBeNull();
    expect(video.controls).toBe(true);
    expect(video.getAttribute("src")).toBe(NORTHSTART_WELCOME_FILM_URL);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Voltar à imagem" })).toBeTruthy();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("keeps a usable poster and retry action if the movie fails", () => {
    const { container } = mount();
    fireEvent.error(container.querySelector("video")!);
    expect(container.querySelector("video")).toBeNull();
    expect(container.querySelector(".northstart-film-poster img")?.getAttribute("src")).toBe("/approved-poster.jpg");
    expect(screen.getByRole("status").textContent).toContain(
      "Não foi possível"
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver filme" }));
    const retry = container.querySelector("video")!;
    expect(retry).not.toBeNull();
    fireEvent.loadedMetadata(retry);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
  });
  it("lets a user return to the image and replay without navigating away", () => {
    const { container } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à imagem" }));
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Ver filme" })[0]);
    fireEvent.ended(container.querySelector("video")!);
    fireEvent.click(screen.getByRole("button", { name: "Rever filme" }));
    expect(container.querySelector("video")!.currentTime).toBe(0);
  });
  it("respects reduced motion but manual play remains available", () => {
    state.reduced = true;
    const { container } = mount();
    expect(container.querySelector("video")!.autoplay).toBe(false);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Voltar à imagem" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Ver filme" })[0]);
    fireEvent.loadedMetadata(container.querySelector("video")!);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });
  it("renders English labels and the conceptual-scope notice", () => {
    state.language = "en";
    mount();
    expect(
      screen.getByRole("heading", { name: "North Start · a vision of Sines" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Return to image" })
    ).toBeTruthy();
    expect(
      screen.getByText(/not a measurement or an as-built record/)
    ).toBeTruthy();
  });
});

describe("Welcome original video slot", () => {
  it.each([
    ["pt", "light"],
    ["pt", "dark"],
    ["en", "light"],
    ["en", "dark"],
  ] as const)(
    "keeps hero and commands before the film, beside the rack (%s / %s)",
    (language, theme) => {
      state.language = language;
      document.documentElement.classList.toggle("dark", theme === "dark");
      const { container } = render(React.createElement(Welcome));
      const shell = container.querySelector(".northstart-welcome")!;
      const hero = container.querySelector(".stand-os-hero")!;
      const commands = container.querySelector(".stand-os-command-grid")!;
      const film = container.querySelector(".northstart-film")!;
      const rack = container.querySelector(".stand-access-rack")!;
      const slot = film.parentElement!;

      expect(shell.firstElementChild).toBe(hero);
      expect(hero.nextElementSibling).toBe(commands);
      expect(commands.nextElementSibling).toBe(slot);
      expect(slot.firstElementChild).toBe(film);
      expect(film.nextElementSibling).toBe(rack);
      expect(Array.from(slot.children)).toEqual([film, rack]);
      expect(slot.classList.contains("grid-cols-1")).toBe(true);
      expect(slot.classList.contains("lg:grid-cols-5")).toBe(true);
      expect(film.classList.contains("lg:col-span-3")).toBe(true);
      expect(rack.classList.contains("lg:col-span-2")).toBe(true);
      expect(slot.nextElementSibling).toBe(
        container.querySelector(".stand-flow-console")
      );
      expect(shell.lastElementChild?.textContent).toContain("Menu lateral");
      expect(hero.textContent).toContain("Utilizador de teste");
      expect(hero.querySelector("video")).toBeNull();
      expect(container.querySelectorAll("video")).toHaveLength(1);
      expect(film.firstElementChild).toBe(
        film.querySelector(".northstart-film-screen")
      );
      expect(film.querySelector(".northstart-film-heading")).toBeNull();
      expect(film.querySelector("footer h2")?.textContent).toBe(
        language === "pt"
          ? "North Start · uma visão de Sines"
          : "North Start · a vision of Sines"
      );

      // The move must not replace the rack's existing selection/open behaviour.
      fireEvent.click(screen.getByRole("button", { name: /Ficha Semanal/ }));
      fireEvent.click(screen.getByRole("button", { name: "Abrir módulo" }));
      expect(state.navigate).toHaveBeenCalledWith("/ficha");
    }
  );

  it.each(["SIN01", "portfolio"])(
    "keeps the film in the same slot when the submission flow is absent (%s)",
    scope => {
      state.projectCode = scope;
      state.allProjects = scope === "portfolio";
      const { container } = render(React.createElement(Welcome));
      const film = container.querySelector(".northstart-film")!;
      const slot = film.parentElement!;
      expect(
        container.querySelector(".stand-os-command-grid")?.nextElementSibling
      ).toBe(slot);
      expect(film.nextElementSibling).toBe(
        container.querySelector(".stand-access-rack")
      );
      expect(container.querySelector(".stand-flow-console")).toBeNull();
      expect(slot.nextElementSibling?.textContent).toContain("Menu lateral");
    }
  );
});
