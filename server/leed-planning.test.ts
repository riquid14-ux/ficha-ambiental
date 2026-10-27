import { describe, expect, it } from "vitest";
import { getLeedLevel, getLeedTaskTemplates, pathwaysForScope, pointsToNextLeedLevel } from "../shared/leed-planning";

describe("planeamento LEED", () => {
  it("aplica os patamares de pontos sem declarar certificação", () => {
    expect(getLeedLevel(39)).toBeNull();
    expect(getLeedLevel(40)?.id).toBe("certified");
    expect(getLeedLevel(59)?.id).toBe("silver");
    expect(getLeedLevel(79)?.id).toBe("gold");
    expect(getLeedLevel(80)?.id).toBe("platinum");
    expect(pointsToNextLeedLevel(39)).toBe(1);
    expect(pointsToNextLeedLevel(82)).toBe(0);
  });

  it("oferece apenas percursos compatíveis com a fronteira do projeto", () => {
    expect(pathwaysForScope("whole_complete").map((pathway) => pathway.system)).toEqual(expect.arrayContaining([
      "LEED v5 BD+C: New Construction",
      "LEED v4.1 BD+C: Data Centers",
      "LEED v4 BD+C: Data Centers",
    ]));
    expect(pathwaysForScope("operational").map((pathway) => pathway.system)).toEqual(["LEED v5 O+M: Existing Buildings"]);
  });

  it("gera um plano que cobre estratégia, design, aquisição, obra, commissioning e submissão", () => {
    const tasks = getLeedTaskTemplates();
    expect(new Set(tasks.map((task) => task.lifecycleStage))).toEqual(new Set([
      "strategy", "design", "procurement", "construction", "commissioning", "submission",
    ]));
    expect(tasks.map((task) => task.title)).toEqual(expect.arrayContaining([
      "Atualizar relatório ESQ",
      "Confirmar sistema de aproveitamento de águas pluviais",
      "Plano e evidência de commissioning",
      "Revisão de pré-submissão LEED",
    ]));
    expect(tasks.find((task) => task.title === "Atualizar relatório ESQ")?.cadence).toBe("biweekly");
  });
});
