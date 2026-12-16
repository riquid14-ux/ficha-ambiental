import { describe, expect, it } from "vitest";
import fs from "node:fs";

const routerSource = fs.readFileSync(`${process.cwd()}/server/routers.ts`, "utf8");
const adminProjectsSource = fs.readFileSync(`${process.cwd()}/client/src/pages/AdminProjectsTab.tsx`, "utf8");
const projectContextSource = fs.readFileSync(`${process.cwd()}/client/src/contexts/ProjectContext.tsx`, "utf8");

describe("Fluxo de criação e portefólio de projetos", () => {
  it("cria por mutation administrativa e invalida a lista usada pelo seletor global", () => {
    expect(routerSource).toContain("create: projectAdminProcedure");
    expect(routerSource).toContain("await db.createProject");
    expect(adminProjectsSource).toContain("utils.projects.list.invalidate()");
    expect(projectContextSource).toContain("trpc.projects.list.useQuery");
  });

  it("usa SIN02 como template estrutural sem copiar fichas, respostas ou estados", () => {
    expect(routerSource).toContain('project.code === "SIN02"');
    expect(routerSource).toContain("cloneProjectEnvironmentalCatalogues");
    expect(routerSource).toContain("weekly: !isOperationProject && resolvedModules.includes(\"ficha\")");
    expect(routerSource).toContain("dcape: !isOperationProject && resolvedModules.includes(\"timeline\")");
  });

  it("mantém Construção e Operação mutuamente claras no formulário", () => {
    expect(adminProjectsSource).toContain("const CONSTRUCTION_MODULES");
    expect(adminProjectsSource).toContain("const OPERATION_MODULES");
    expect(adminProjectsSource).toContain("? OPERATION_MODULES");
    expect(adminProjectsSource).toContain("module !== \"operacao\"");
  });
});
