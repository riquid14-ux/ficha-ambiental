import { describe, expect, it } from "vitest";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";

const universalPaths = ["/standards-training", "/pedidos-acesso"];

describe("navegação visível por identidade", () => {
  const project = { isAllProjects: false, isOperationOnly: false, enabledModules: null };

  it("mostra à EE os reports LEED por empresa, sem abrir gestão da certificação", () => {
    const paths = getVisibleNavigationPaths({ role: "ee", ...project });
    expect(paths).toContain("/leed");
    expect(paths).toEqual([
      "/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/leed", "/dashboard-parceiros", "/pedidos-eep", ...universalPaths,
    ]);
  });

  it("não mostra Planos à RAA mas conserva a consulta dos reports LEED", () => {
    const paths = getVisibleNavigationPaths({ role: "raa", ...project });
    expect(paths).not.toContain("/planos");
    expect(paths).toContain("/leed");
    expect(paths).toEqual([
      "/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/leed", "/standards", "/relatorio-mensal", ...universalPaths,
    ]);
  });

  it("não concede LEED aos parceiros nem na vista operacional da EE", () => {
    expect(getVisibleNavigationPaths({ role: "ee_partner", ...project, partnerAccess: { allowKpi: true, allowWaste: true } })).not.toContain("/leed");
    expect(getVisibleNavigationPaths({ role: "ee", ...project, isOperationOnly: true })).not.toContain("/leed");
  });

  it("não mostra Planos à PM num projeto individual", () => {
    expect(getVisibleNavigationPaths({ role: "pm", ...project })).not.toContain("/planos");
  });

  it("respeita os módulos configurados para o PM dentro de cada projeto", () => {
    const paths = getVisibleNavigationPaths({ role: "pm", ...project, pmAccessModules: JSON.stringify(["dashboard", "kpi"]) });
    expect(paths).toEqual(["/welcome", "/dashboard", "/kpi", "/previsoes-kpi", ...universalPaths]);
    for (const forbidden of ["/planos", "/timeline", "/documentacao", "/standards", "/leed", "/relatorio-mensal"]) {
      expect(paths).not.toContain(forbidden);
    }
  });

  it("limita a EEP aos módulos KPI e resíduos autorizados além dos serviços universais", () => {
    expect(getVisibleNavigationPaths({ role: "ee_partner", ...project, partnerAccess: { allowKpi: true, allowWaste: false } }))
      .toEqual(["/kpi", ...universalPaths]);
    expect(getVisibleNavigationPaths({ role: "ee_partner", ...project, partnerAccess: { allowKpi: false, allowWaste: false } }))
      .toEqual(universalPaths);
  });

  it("disponibiliza formação publicada e pedidos sem conceder módulos do portfólio", () => {
    for (const role of ["pm", "ee", "ee_partner", "raa", "rap", "observador", "user"]) {
      expect(getVisibleNavigationPaths({ role, ...project, isAllProjects: true })).toEqual(universalPaths);
    }
  });

  it("disponibiliza Standards em obra, operação e portfólio aos papéis de gestão", () => {
    for (const role of ["admin", "dono_obra"]) {
      for (const mode of [{ isAllProjects: false, isOperationOnly: false }, { isAllProjects: false, isOperationOnly: true }, { isAllProjects: true, isOperationOnly: false }]) {
        expect(getVisibleNavigationPaths({ role, ...mode })).toContain("/standards");
      }
    }
  });

  it("mantém Standards e LEED subordinados à autorização documental do PM", () => {
    const allowed = getVisibleNavigationPaths({ role: "pm", ...project, pmAccessModules: '["documentacao"]' });
    expect(allowed).toContain("/standards");
    expect(allowed).toContain("/leed");
    const denied = getVisibleNavigationPaths({ role: "pm", ...project, pmAccessModules: '["dashboard"]' });
    expect(denied).not.toContain("/standards");
    expect(denied).not.toContain("/leed");
    expect(getVisibleNavigationPaths({ role: "ee", ...project })).not.toContain("/standards");
  });

  it.each(["{broken", '["invented"]', '"documentacao"', "{}", "[123]"])(
    "não transforma uma ACL PM inválida (%s) em acesso total",
    pmAccessModules => {
      expect(getVisibleNavigationPaths({ role: "pm", ...project, pmAccessModules }))
        .toEqual(["/welcome", ...universalPaths]);
    },
  );
});
