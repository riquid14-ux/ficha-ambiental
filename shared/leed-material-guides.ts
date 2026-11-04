import epdCarbon from "./leed-guides-source/epd-carbon.json";
import concrete from "./leed-guides-source/concrete.json";
import steel from "./leed-guides-source/steel.json";
import envelope from "./leed-guides-source/envelope.json";
import lighting from "./leed-guides-source/lighting.json";
import interior from "./leed-guides-source/interior.json";
import waterFixtures from "./leed-guides-source/water-fixtures.json";
import evMobility from "./leed-guides-source/ev-mobility.json";
import waterSystems from "./leed-guides-source/water-systems.json";
import hvac from "./leed-guides-source/hvac.json";
import electrical from "./leed-guides-source/electrical.json";
import timberFurniture from "./leed-guides-source/timber-furniture.json";
import siteLandscape from "./leed-guides-source/site-landscape.json";
import fireSpecialist from "./leed-guides-source/fire-specialist.json";
import vocProfiles from "./leed-guides-source/voc-profiles.json";
import deliveryGates from "./leed-guides-source/delivery-gates.json";

export type GuideText = { pt: string; en: string };
export type MaterialGuide = {
  id: string;
  title: GuideText;
  scope: GuideText;
  why: GuideText;
  checks: { id: string; title: GuideText; detail: GuideText; documents: string[] }[];
  typicalCredits: string[];
  pitfalls: GuideText[];
  carbonFields: string[];
  sources: { title: string; url: string }[];
  checkedAt: string;
  profiles?: { id: string; title: GuideText; value: number; unit: string; scope: GuideText; sourceUrl: string }[];
};

const sourceGuides = [epdCarbon, concrete, steel, envelope, lighting, interior, waterFixtures, evMobility, waterSystems, hvac, electrical, timberFurniture, siteLandscape, fireSpecialist, vocProfiles, deliveryGates] as MaterialGuide[];
export const LEED_MATERIAL_GUIDES: MaterialGuide[] = sourceGuides.map((guide) => ({
  ...guide,
  checks: guide.checks.map((check) => ({ ...check, id: `${guide.id}:${check.id}` })),
}));

const normalise = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Preparatory routing, never eligibility/points. The project's registered
 * system, option and addenda still govern every credit and product decision.
 */
export function getMaterialGuides(material: { buildingArea?: string | null; materialFamily?: string | null; elementName?: string | null; productName?: string | null }): MaterialGuide[] {
  const text = normalise([material.materialFamily, material.elementName, material.productName].filter(Boolean).join(" "));
  const area = material.buildingArea || "";
  const ids = new Set<string>(["epd-carbon"]);
  if (/\b(betao|concrete|cimento|cement|prefabricad|aggregate|agregado|argamassa|mortar)/.test(text)) ids.add("concrete");
  if (/\b(aco|steel|armadura|rebar|varao|malha soldada)/.test(text)) ids.add("steel");
  if (["fachada", "cobertura"].includes(area) || /\b(fachada|facade|glazing|caixilharia|sandwich|sanduiche)/.test(text)) ids.add("envelope");
  if (/\b(lighting|luminaria|luminaire|iluminacao|lamp|led)\b/.test(text)) ids.add("lighting");
  if (/\b(tinta|paint|cola|adhesive|selante|sealant|coating|acabamento|finish|flooring|carpet|gesso|gypsum)/.test(text)) ids.add("interior");
  if (/\b(tinta|paint|cola|adhesive|selante|sealant|coating|resina|primer|primario|verniz|varnish)/.test(text)) ids.add("voc-profiles");
  if (/\b(torneira|faucet|tap|duche|shower|sanita|toilet|wc|urinal|urinol|urinoi|lavatorio|lavat|autoclismo|aerador|plumbing|aparelho.{0,12}sanitari)/.test(text)) ids.add("water-fixtures");
  if (area === "agua" || /\b(pluvial|rainwater|rega|irrigation|drenagem|drainage|water meter|contador.{0,10}agua|cisterna|torre.{0,12}arrefecimento|cooling tower)/.test(text)) ids.add("water-systems");
  if (/\b(evse|ev.ready|veiculo.{0,12}eletric|electric vehicle|carregador|charging|biciclet|bicycle|ciclist|cyclist)/.test(text)) ids.add("ev-mobility");
  if (area === "arrefecimento" || /\b(hvac|avac|chiller|refrigeran|crah|crac|cooler|ventilacao|ventilation|ahu|air handling|torre.{0,12}arrefecimento|cooling tower)/.test(text)) ids.add("hvac");
  if (area === "eletrico" || /\b(fotovolta|photovolta|pv inverter|bms|ups|bateria|battery|inversor|inverter|medicao.{0,10}energia)/.test(text)) ids.add("electrical");
  if (/\b(madeira|wood|timber|mdf|fsc|mobiliario|furniture|acustic|acoustic|glulam)/.test(text)) ids.add("timber-furniture");
  if (area === "exterior" || /\b(paisag|landscape|vegetacao|vegetation|erosao|erosion|permeav|permeab|pavimento.{0,10}exterior)/.test(text)) ids.add("site-landscape");
  if (area === "geradores" || /\b(incendio|fire|extintor|suppression|sprinkler|gerador|generator|diesel)/.test(text)) ids.add("fire-specialist");
  return LEED_MATERIAL_GUIDES.filter((guide) => ids.has(guide.id));
}
