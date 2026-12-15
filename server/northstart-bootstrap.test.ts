import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(root, "handover/northstart-bootstrap/northstart-bootstrap-manifest.json"), "utf8"));
const script = fs.readFileSync(path.join(root, "handover/northstart-bootstrap/bootstrap-northstart.mjs"), "utf8");
const catalogue = JSON.parse(fs.readFileSync(path.join(root, "handover/database-fresh-start/catalogue-template-SIN02.json"), "utf8"));

const modules = new Set(["dashboard", "calendar", "timeline", "ficha", "residuos", "kpi", "operacao"]);

describe("NorthStart fresh-start bootstrap", () => {
  it("declara exatamente SIN01–SIN07 com SIN01 em operação", () => {
    expect(manifest.projects.map((project: { code: string }) => project.code)).toEqual(["SIN01", "SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"]);
    expect(manifest.projects[0].context).toBe("operation");
    expect(manifest.projects.slice(1).every((project: { context: string }) => project.context === "construction")).toBe(true);
  });

  it("mantém módulos persistidos dentro do conjunto suportado", () => {
    for (const project of manifest.projects) {
      expect(project.enabledModules.every((module: string) => modules.has(module))).toBe(true);
    }
    expect(manifest.projects.find((project: { code: string }) => project.code === "SIN01").enabledModules).not.toContain("ficha");
    expect(manifest.projects.find((project: { code: string }) => project.code === "SIN02").enabledModules).toContain("ficha");
  });

  it("mantém o roster pedido sem credenciais versionadas", () => {
    expect(manifest.knownAccounts.map((account: { email: string }) => account.email)).toEqual([
      "fab@startcampus.pt", "rcb@startcampus.pt", "acj@startcampus.pt", "rmmd@startcampus.pt",
    ]);
    expect(JSON.stringify(manifest)).not.toMatch(/"(?:password|passwordHash|token|totpSecret)"\s*:/i);
    expect(JSON.stringify(manifest)).not.toMatch(/Palhinha|Benfica|Ricardo_1904|123456/i);
    expect(script).toContain("stdin.isTTY");
    expect(script).toContain("--fresh-start");
    expect(script).toContain("nunca elimina");
  });

  it("usa o catálogo SIN02 como fonte de cópia independente para construção", () => {
    expect(catalogue.project.code).toBe("SIN02");
    expect(catalogue.sections.length).toBeGreaterThan(0);
    expect(catalogue.measures.length).toBeGreaterThan(0);
    expect(manifest.projects.slice(2).every((project: { catalogueSource: string }) => project.catalogueSource === "SIN02")).toBe(true);
  });
});
