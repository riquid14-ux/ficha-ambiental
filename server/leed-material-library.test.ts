import { describe, expect, it } from "vitest";
import { LEED_MATERIAL_LIBRARY, materialTemplatesForArea } from "../shared/leed-material-library";

describe("LEED material library", () => {
  it("cobre cada sistema do edifício com componentes a confirmar", () => {
    const areas = ["estrutura", "fachada", "cobertura", "salas_servidores", "eletrico", "arrefecimento", "geradores", "agua", "conectividade", "exterior"] as const;
    expect(LEED_MATERIAL_LIBRARY.length).toBeGreaterThanOrEqual(28);
    for (const area of areas) {
      expect(materialTemplatesForArea(area).length).toBeGreaterThan(0);
    }
  });

  it("não apresenta templates como materiais instalados", () => {
    for (const template of LEED_MATERIAL_LIBRARY) {
      expect(template.elementName.length).toBeGreaterThan(2);
      expect(template.evidence).toMatch(/EPD|Datasheet|datasheet|Submittal|Mill|Desenhos|Ficha|Plano|Fotometria|Document/);
    }
  });
});
