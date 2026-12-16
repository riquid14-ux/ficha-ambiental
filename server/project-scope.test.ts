import { describe, expect, it } from "vitest";
import { isProjectWithinUserScope } from "./routers";

const scope = (role: string, projectId: number, projectCode: string, userProjectIds: number[] = [], companyProjectIds: number[] = []) =>
  isProjectWithinUserScope({ role, projectId, projectCode, userProjectIds, companyProjectIds });

describe("Escopo de projetos por pessoa, empresa e cargo", () => {
  it("não permite a uma empresa ver um projeto sem associação", () => {
    expect(scope("ee", 2, "SIN02", [], [2])).toBe(true);
    expect(scope("ee", 3, "SIN03", [], [2])).toBe(false);
  });

  it("mantém o acesso direto individual confinado ao projeto atribuído", () => {
    expect(scope("client", 2, "SIN02", [2])).toBe(true);
    expect(scope("client", 3, "SIN03", [2], [2, 3])).toBe(true);
    expect(scope("client", 4, "SIN04", [2], [])).toBe(false);
  });

  it("limita OP a SIN01 mesmo que tenha associação a outro projeto", () => {
    expect(scope("op", 1, "SIN01", [1])).toBe(true);
    expect(scope("op", 2, "SIN02", [2])).toBe(false);
  });

  it("mantém visão global de Admin e Dono de Obra", () => {
    expect(scope("admin", 99, "SIN99")).toBe(true);
    expect(scope("dono_obra", 99, "SIN99")).toBe(true);
  });

  it("aplica a mesma fronteira a LAP e Client", () => {
    expect(scope("lap", 2, "SIN02", [], [2])).toBe(true);
    expect(scope("lap", 3, "SIN03", [], [2])).toBe(false);
    expect(scope("client", 2, "SIN02", [2])).toBe(true);
    expect(scope("client", 3, "SIN03", [2])).toBe(false);
  });
});
