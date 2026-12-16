import { describe, expect, it } from "vitest";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";
const construction = { isAllProjects: false, isOperationOnly: false, enabledModules: '["ficha","kpi","forecast","standards"]' };
describe("reporting — navegação e âmbito", () => {
  it("reserva o painel de controlo ao administrador em qualquer vista", () => {
    expect(getVisibleNavigationPaths({ role: "admin", ...construction })).toContain("/painel-controle");
    expect(getVisibleNavigationPaths({ role: "admin", isAllProjects: true, isOperationOnly: false })).toContain("/painel-controle");
    for (const role of ["pm", "raa", "ee", "ee_partner", "observador", "user", "dono_obra"])
      expect(getVisibleNavigationPaths({ role, ...construction })).not.toContain("/painel-controle");
  });
  it("não dá acesso à fiscalização mensal aos GC ou EEP", () => {
    for (const role of ["ee", "ee_partner", "rap", "observador", "user"])
      expect(getVisibleNavigationPaths({ role, ...construction })).not.toContain("/relatorio-mensal");
    for (const role of ["admin", "dono_obra", "raa", "pm"])
      expect(getVisibleNavigationPaths({ role, ...construction })).toContain("/relatorio-mensal");
  });
  it("não mostra fiscalização de construção no SIN01 ou ACP sem fichas", () => {
    expect(getVisibleNavigationPaths({ role: "admin", isAllProjects: false, isOperationOnly: true })).not.toContain("/relatorio-mensal");
    expect(getVisibleNavigationPaths({ role: "admin", ...construction, enabledModules: '["kpi"]' })).not.toContain("/relatorio-mensal");
  });
  it("respeita as permissões PM independentes de ficha e KPI", () => {
    const kpiOnly = getVisibleNavigationPaths({ role: "pm", ...construction, pmAccessModules: '["kpi"]' });
    expect(kpiOnly).toContain("/previsoes-kpi");
    expect(kpiOnly).not.toContain("/relatorio-mensal");
    const fichaOnly = getVisibleNavigationPaths({ role: "pm", ...construction, pmAccessModules: '["ficha"]' });
    expect(fichaOnly).toContain("/relatorio-mensal");
    expect(fichaOnly).not.toContain("/previsoes-kpi");
  });
  it("mantém o catálogo ISO corporativo e as fichas semanais existentes", () => {
    expect(getVisibleNavigationPaths({ role: "admin", ...construction })).toContain("/standards");
    expect(getVisibleNavigationPaths({ role: "ee", ...construction })).toContain("/ficha");
  });
});
