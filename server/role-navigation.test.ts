import { describe, expect, it } from "vitest";
import { getVisibleNavigationPaths } from "../client/src/lib/role-navigation";

describe("navegação visível por identidade", () => {
  const project = { isAllProjects: false, isOperationOnly: false, enabledModules: null };

  it("mostra à EE apenas os cartões equivalentes ao menu autorizado", () => {
    expect(getVisibleNavigationPaths({ role: "ee", ...project })).toEqual([
      "/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/leed", "/dashboard-parceiros", "/pedidos-eep", "/standards-training",
    ]);
  });

  it("não mostra Planos à RAA num projeto individual", () => {
    expect(getVisibleNavigationPaths({ role: "raa", ...project })).toEqual([
      "/welcome", "/ficha", "/residuos", "/kpi", "/documentacao", "/leed", "/standards", "/relatorio-mensal", "/standards-training",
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
    expect(paths).toEqual(["/welcome", "/dashboard", "/kpi", "/previsoes-kpi", "/standards-training"]);
    expect(paths).not.toContain("/planos");
    expect(paths).not.toContain("/timeline");
    expect(paths).not.toContain("/documentacao");
  });

  it("limita a EEP aos módulos KPI e resíduos autorizados", () => {
    expect(getVisibleNavigationPaths({ role: "ee_partner", ...project, partnerAccess: { allowKpi: true, allowWaste: false } }))
      .toEqual(["/kpi", "/standards-training"]);
  });

  it("disponibiliza Standards em obra, operação e portfólio aos papéis de gestão", () => {
    for (const role of ["admin", "dono_obra"]) {
      for (const mode of [{ isAllProjects: false, isOperationOnly: false }, { isAllProjects: false, isOperationOnly: true }, { isAllProjects: true, isOperationOnly: false }]) {
        expect(getVisibleNavigationPaths({ role, ...mode })).toContain("/standards");
      }
    }
  });

  it("mantém Standards subordinado à autorização documental do PM", () => {
    expect(getVisibleNavigationPaths({ role: "pm", ...project, pmAccessModules: '["documentacao"]' })).toContain("/standards");
    expect(getVisibleNavigationPaths({ role: "pm", ...project, pmAccessModules: '["dashboard"]' })).not.toContain("/standards");
    expect(getVisibleNavigationPaths({ role: "ee", ...project })).not.toContain("/standards");
  });
});
