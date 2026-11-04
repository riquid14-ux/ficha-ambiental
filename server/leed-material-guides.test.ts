import { describe, expect, it } from "vitest";
import { LEED_MATERIAL_GUIDES, getMaterialGuides } from "../shared/leed-material-guides";
import { LEED_MATERIAL_LIBRARY } from "../shared/leed-material-library";

describe("LEED material guidance", () => {
  it("inclui guias bilingues, verificações distintas e fontes", () => {
    expect(LEED_MATERIAL_GUIDES).toHaveLength(16);
    const ids = new Set<string>();
    for (const guide of LEED_MATERIAL_GUIDES) {
      expect(guide.title.pt.length).toBeGreaterThan(3);
      expect(guide.title.en.length).toBeGreaterThan(3);
      expect(guide.sources.length).toBeGreaterThan(0);
      expect(guide.checks.length).toBeGreaterThanOrEqual(5);
      for (const check of guide.checks) {
        expect(ids.has(check.id)).toBe(false); ids.add(check.id);
        expect(check.detail.pt.length).toBeGreaterThan(10);
        expect(check.detail.en.length).toBeGreaterThan(10);
      }
    }
  });
  it("liga betão, aço, fachada e iluminação aos guias certos", () => {
    const ids = (material: Parameters<typeof getMaterialGuides>[0]) => getMaterialGuides(material).map(g => g.id);
    expect(ids({elementName:"Betão estrutural"})).toContain("concrete");
    expect(ids({elementName:"Aço de armadura"})).toContain("steel");
    expect(ids({buildingArea:"fachada", elementName:"Painel exterior"})).toContain("envelope");
    expect(ids({elementName:"Iluminação interior"})).toContain("lighting");
    expect(ids({elementName:"Colas e selantes"})).toContain("interior");
    expect(ids({elementName:"Torneira de lavatório"})).toContain("water-fixtures");
    expect(ids({elementName:"Carregadores EVSE"})).toContain("ev-mobility");
    expect(ids({elementName:"Tintas"})).toContain("voc-profiles");
  });
  it("não inventa requisitos específicos ou pontuação para equipamentos", () => {
    const guides = getMaterialGuides({buildingArea:"eletrico",elementName:"Transformador"});
    expect(guides.map(g => g.id)).toEqual(["epd-carbon", "electrical"]);
    expect(guides[0]).not.toHaveProperty("awardedPoints");
  });
  it("inclui os produtos interiores sem os marcar como instalados", () => {
    expect(LEED_MATERIAL_LIBRARY.some(t => t.id === "interior-lighting")).toBe(true);
    expect(LEED_MATERIAL_LIBRARY.some(t => t.id === "paint")).toBe(true);
    expect(LEED_MATERIAL_LIBRARY.some(t => t.id === "sealants")).toBe(true);
    expect(LEED_MATERIAL_LIBRARY.every(t => !("recordStatus" in t))).toBe(true);
  });
});
