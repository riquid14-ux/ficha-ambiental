import { describe, expect, it } from "vitest";
import { PROJECT_MODULE_IDS, PROJECT_ROUTE_MODULES, DEFAULT_PROJECT_MODULES, getEnabledProjectModules, parseProjectModules, isProjectRouteEnabled, isOperationProject } from "../shared/project-modules";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";
import { DEFAULT_NAVIGATION_GROUPS, parseNavigationGroups } from "../client/src/lib/navigation-groups";
const roles = ["admin", "dono_obra", "pm", "ee", "ee_partner", "raa", "rap", "observador", "lap", "client", "op", "user"];
const codes = ["SIN01", "SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07", "ACP", "LMAT1", "LMAT2", "NEST", "SUB400", "CUSTOM"];
describe("Invariantes partilhadas — todos os projetos e cargos", () => {
  it.each(PROJECT_MODULE_IDS)("o módulo %s é reconhecido e não apaga outros módulos", module => {
    expect(parseProjectModules(JSON.stringify([module]))).toEqual([module]);
    expect(parseProjectModules(JSON.stringify([module, module]))).toEqual([module]);
  });
  it.each(codes)("%s: lateral só apresenta módulos existentes no cartão efetivo", code => {
    const operation = code === "SIN01";
    for (const raw of ['[]', '["dashboard"]', '["kpi"]', '["ficha"]', '["leed"]', '["standards"]', '["documentacao"]', JSON.stringify(DEFAULT_PROJECT_MODULES), '{broken', '{}', '[123]', '["invented"]']) {
      const effective = getEnabledProjectModules({ code, enabledModules: raw });
      for (const role of roles) {
        const paths = getVisibleNavigationPaths({ role, isAllProjects: false, isOperationOnly: operation, enabledModules: JSON.stringify(effective), partnerAccess: { allowKpi: true, allowWaste: true } });
        expect(new Set(paths).size).toBe(paths.length);
        for (const path of paths) if (PROJECT_ROUTE_MODULES[path]) expect(effective).toContain(PROJECT_ROUTE_MODULES[path]);
        if (operation) for (const path of ["/ficha", "/leed", "/previsoes-kpi", "/relatorio-mensal"]) expect(paths).not.toContain(path);
      }
    }
  });
  it.each(roles)("%s: LEED e Standards explícitos ausentes nunca são anunciados", role => {
    const paths = getVisibleNavigationPaths({ role, isAllProjects: false, isOperationOnly: false, enabledModules: '["kpi","ficha","documentacao"]', partnerAccess: { allowKpi: true, allowWaste: true } });
    expect(paths).not.toContain("/leed"); expect(paths).not.toContain("/standards"); expect(paths).not.toContain("/previsoes-kpi");
  });
  it.each(roles.filter(role => !["admin", "dono_obra"].includes(role)))("%s: não ganha módulos globais por omitir projeto", role => {
    expect(getVisibleNavigationPaths({ role, isAllProjects: true, isOperationOnly: false })).toEqual(["/standards-training", "/pedidos-acesso"]);
  });
  it("aliases e subrotas usam os mesmos módulos sem prefixos permissivos", () => {
    for (const route of ["/ficha/123", "/historico", "/revisao", "/matriz", "/relatorio-mensal"]) expect(isProjectRouteEnabled('["ficha"]', route)).toBe(true);
    expect(isProjectRouteEnabled('[]', '/ficha/123')).toBe(false);
    expect(isProjectRouteEnabled('[]', '/leed')).toBe(false);
  });
  it("configuração operacional explícita prevalece em qualquer código", () => {
    expect(isOperationProject({ code: "CUSTOM", enabledModules: '["operacao"]' })).toBe(true);
    expect(getEnabledProjectModules({ code: "CUSTOM", enabledModules: '["operacao","leed","ficha","forecast","standards"]' })).toEqual(["operacao","standards"]);
  });
  it("reordenar e editar grupos conserva a ordem e não altera permissões", () => {
    const saved = DEFAULT_NAVIGATION_GROUPS.slice().reverse().map(group => ({ ...group, label: `Novo ${group.id}` }));
    expect(parseNavigationGroups(JSON.stringify(saved))).toEqual(saved);
    expect(parseNavigationGroups(JSON.stringify([saved[0]]))).toHaveLength(4);
    expect(parseNavigationGroups('[null,{}, {"id":"invented"}]')).toEqual(DEFAULT_NAVIGATION_GROUPS);
    expect(parseNavigationGroups('{broken')).toEqual(DEFAULT_NAVIGATION_GROUPS);
    expect(parseNavigationGroups('[{"id":"view","label":"","description":""}]')[0].label).toBe("Visão");
  });
});
