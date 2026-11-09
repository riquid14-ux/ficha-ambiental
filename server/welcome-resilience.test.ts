import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(resolve(process.cwd(), "client/src/pages/Welcome.tsx"), "utf8");
const film = readFileSync(resolve(process.cwd(), "client/src/components/stand/NorthStartWelcomeFilm.tsx"), "utf8");
const styles = readFileSync(resolve(process.cwd(), "client/src/index.css"), "utf8");
const layout = readFileSync(resolve(process.cwd(), "client/src/components/AppLayout.tsx"), "utf8");
const login = readFileSync(resolve(process.cwd(), "client/src/pages/Login.tsx"), "utf8");
const filmStyles = readFileSync(resolve(process.cwd(), "client/src/components/stand/NorthStartWelcomeFilm.css"), "utf8");

describe("Bem-vindo — vídeo institucional", () => {
  it("usa player nativo sem depender de autenticação ou mensagens de um fornecedor externo", () => {
    expect(source).toContain("<NorthStartWelcomeFilm");
    // Formatting is not the contract: every attribute must belong to the same
    // real video element, whether JSX is written on one line or several.
    const video = film.match(/<video\b[\s\S]*?\n\s*\/>/)?.[0];
    expect(video).toBeDefined();
    expect(video).toMatch(/\bsrc=\{NORTHSTART_WELCOME_FILM_URL\}/);
    expect(video).toMatch(/\bcontrols\b/);
    expect(video).toMatch(/\bautoPlay=\{!reducedMotion\}/);
    expect(video).toMatch(/\bmuted\b/);
    expect(video).toMatch(/\bplaysInline\b/);
    expect(video).toMatch(/\bpreload="metadata"/);
    expect(video).toMatch(/\bonPlaying=/);
    expect(video).toMatch(/\bonError=/);
    expect(source).not.toContain("<iframe");
    expect(film).not.toContain("<iframe");
    expect(film).not.toContain("opacity-0");
  });

  it("mantém o filme dentro do layout protegido, fora do login público", () => {
    expect(source).toContain("<AppLayout>");
    expect(layout).toContain("if (!user || user.mustChangePassword) return null;");
    expect(login).not.toContain("NorthStartWelcomeFilm");
    expect(login).not.toContain("NORTHSTART_WELCOME_FILM_URL");
  });

  it("mantém moldura 16:9, legenda pequena e cores semânticas para claro/escuro", () => {
    expect(filmStyles).toContain("aspect-ratio: 16 / 9");
    expect(filmStyles).toContain("background: var(--card); color: var(--card-foreground)");
    expect(filmStyles).toContain(".northstart-film h2 { font-size: 12px;");
    expect(filmStyles).not.toContain(".northstart-film-heading");
  });

  it("mantém a fotografia institucional disponível como fallback interativo", () => {
    expect(film).toContain('setVisible(false)');
    expect(film).toContain('onClick={restart}');
    expect(source).toContain('welcomeHeaderImage.url');
  });

  it("mantém a fotografia do hero acima do fundo e abaixo dos controlos", () => {
    expect(styles).toContain(".stand-os-hero-image { position: absolute; inset: 0; z-index: 0;");
    expect(styles).toContain(".stand-os-hero-wash { position: absolute; inset: 0; z-index: 1;");
    expect(styles).toContain(".stand-os-hero-core { position: relative; z-index: 4;");
    expect(styles).toContain("brightness(1.12)");
  });

  it("só mostra a navegação do ciclo a perfis que podem consultar a timeline", () => {
    expect(source).toContain('const canSeeProjectLifecycle = visiblePaths.includes("/timeline")');
    expect(source).toContain('{canSeeProjectLifecycle && <button');
  });
});
