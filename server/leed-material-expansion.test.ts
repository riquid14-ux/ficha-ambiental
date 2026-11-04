import { describe, expect, it } from "vitest";
import { LEED_MATERIAL_LIBRARY, LEED_MATERIAL_TRANSLATIONS, materialTemplatesForArea } from "../shared/leed-material-library";

const byId = (id: string) => {
  const found = LEED_MATERIAL_LIBRARY.find(item => item.id === id);
  expect(found, id).toBeDefined();
  return found!;
};

describe("Expanded LEED reference catalogue", () => {
  it("contains 90 distinct templates, no duplicated names or IDs, in exactly the existing ten areas", () => {
    expect(LEED_MATERIAL_LIBRARY).toHaveLength(90);
    expect(new Set(LEED_MATERIAL_LIBRARY.map(item => item.id)).size).toBe(90);
    expect(new Set(LEED_MATERIAL_LIBRARY.map(item => item.elementName)).size).toBe(90);
    const areas = ["estrutura", "fachada", "cobertura", "salas_servidores", "eletrico", "arrefecimento", "geradores", "agua", "conectividade", "exterior"] as const;
    expect(new Set(LEED_MATERIAL_LIBRARY.map(item => item.area))).toEqual(new Set(areas));
    for (const area of areas) expect(materialTemplatesForArea(area).every(item => item.area === area)).toBe(true);
  });
  it("keeps all existing library identifiers stable", () => {
    for (const id of ["concrete", "rebar", "structural-steel", "facade-panels", "glazing", "insulation", "roof-membrane", "roof-insulation", "pv", "rack", "containment", "raised-floor", "transformer", "ups", "busway", "dry-cooler", "crac", "pipes", "generator", "fuel-tank", "exhaust", "rainwater", "water-treatment", "plumbing", "fiber", "cable-trays", "network", "paving", "landscape", "lighting", "interior-lighting", "paint", "sealants", "partition", "floor-finish"]) byId(id);
  });
  it("provides English equivalents and a translation map for every catalogue literal", () => {
    for (const entry of LEED_MATERIAL_LIBRARY) {
      for (const [pt, en] of [[entry.elementName, entry.elementNameEn], [entry.materialFamily, entry.materialFamilyEn], [entry.description, entry.descriptionEn], [entry.evidence, entry.evidenceEn], [entry.leedFocus, entry.leedFocusEn]]) {
        expect(en?.length).toBeGreaterThan(2);
        expect(LEED_MATERIAL_TRANSLATIONS[pt]).toBe(en);
      }
    }
  });
  it("separates handwashing, kitchen, showers, toilets, urinals and water-system components", () => {
    for (const id of ["handwash-faucet", "kitchen-faucet", "showers", "wc", "urinals", "water-flowmeters", "rainwater-tanks", "water-pumps", "water-valves", "water-treatment"]) expect(byId(id).area).toBe("agua");
    expect(byId("handwash-faucet").descriptionEn).toMatch(/public\/private/);
    expect(byId("kitchen-faucet").descriptionEn).toMatch(/not automatically use the lavatory/);
    expect(byId("cooling-tower").area).toBe("arrefecimento");
  });
  it("separates EVSE from EV-ready and cyclist capacity from sanitary flows", () => {
    for (const id of ["evse", "ev-ready", "bike-storage", "cyclist-facilities"]) expect(byId(id).leedFocus).toMatch(/^LT/);
    expect(byId("ev-ready").descriptionEn).toMatch(/EV-capable/);
    expect(byId("cyclist-facilities").descriptionEn).toMatch(/without duplication/);
  });
  it("distinguishes flat/nonflat paints, primers, adhesives and interior finishing categories", () => {
    for (const id of ["paint-flat", "paint-nonflat", "primers", "adhesives", "sealants", "floor-finish", "carpet", "resilient-floor", "wood-floor", "partition", "composite-wood", "furniture", "acoustic-doors"]) byId(id);
    expect(byId("paint-flat").evidenceEn).toMatch(/VOC content where applicable/);
    expect(byId("paint-flat").evidenceEn).toMatch(/emissions test/);
  });
  it("includes granular base materials, power and control equipment", () => {
    for (const id of ["cement", "mortar", "aggregates", "rebar", "structural-aluminium", "anchors", "metal-roof", "below-grade-waterproofing", "facade-frames", "switchgear", "energy-meters", "bms", "actuators-controls", "pv-inverters"]) byId(id);
    expect(byId("concrete").evidenceEn).toMatch(/mix design by grade/);
  });
  it("does not presume diesel or refrigerants and does not automatically count MEP/IT as MR", () => {
    expect(byId("generator").descriptionEn).toMatch(/do not assume diesel/);
    expect(byId("dry-cooler").leedFocusEn).toMatch(/do not assume refrigerant/);
    expect(byId("crac").evidenceEn).toMatch(/only if present/);
    for (const id of ["ups", "transformer", "bms", "network", "rack", "pipes"]) expect(byId(id).leedFocusEn).toMatch(/no automatic MR|MR not automatic|not automatically count in MR/);
    for (const id of ["ups", "transformer", "bms", "network", "rack"]) expect(byId(id).evidenceEn).not.toMatch(/EPD/);
  });
  it("is a template catalogue with no fabricated installed product, quantity, status or manufacturer", () => {
    for (const entry of LEED_MATERIAL_LIBRARY) {
      expect(entry).not.toHaveProperty("quantity"); expect(entry).not.toHaveProperty("manufacturer");
      expect(entry).not.toHaveProperty("recordStatus"); expect(entry).not.toHaveProperty("installedAt");
      expect(entry.evidence).not.toMatch(/obrigatória para todos|EPD obrigatória/i);
    }
  });
});
