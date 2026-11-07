// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ language: "pt" as "pt" | "en", reduced: false }));
vi.mock("../client/src/contexts/LanguageContext", () => ({ useLanguage: () => ({ language: state.language }) }));
import { NorthStartWelcomeFilm } from "../client/src/components/stand/NorthStartWelcomeFilm";
import { NORTHSTART_WELCOME_FILM_URL } from "../shared/northstart-film";

beforeEach(() => {
  state.language = "pt";
  state.reduced = false;
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: state.reduced })));
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const mount = () => render(React.createElement(NorthStartWelcomeFilm, { poster: "/approved-poster.jpg" }));

describe("NorthStart post-login film", () => {
  it("streams the exact film with native controls and never hides it waiting on an external provider", () => {
    const { container } = mount();
    const video = container.querySelector("video")!;
    expect(video.getAttribute("src")).toBe(NORTHSTART_WELCOME_FILM_URL);
    expect(video.controls).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(video.muted).toBe(true);
    expect(video.preload).toBe("metadata");
    expect(container.querySelector("iframe")).toBeNull();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });
  it("keeps a usable poster and retry action if the movie fails", () => {
    const { container } = mount();
    fireEvent.error(container.querySelector("video")!);
    expect(container.querySelector("video")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Não foi possível");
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
    expect(screen.getByRole("heading", { name: "NorthStart · a vision of Sines" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Return to image" })).toBeTruthy();
    expect(screen.getByText(/not a measurement or an as-built record/)).toBeTruthy();
  });
});
