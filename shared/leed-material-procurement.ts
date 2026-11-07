import { z } from "zod";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";
import { LEED_MATERIAL_GUIDES, type MaterialGuide } from "./leed-material-guides";

export const leedUsedQuantitiesSchema = z.strictObject({
  weight: z.number().finite().positive().max(1e12).optional(),
  weightUnit: z.enum(["kg", "t"]).optional(),
  areaM2: z.number().finite().positive().max(1e12).optional(),
}).refine(q => (q.weight === undefined) === (q.weightUnit === undefined), "Peso e unidade são inseparáveis / Weight requires its unit.")
  .refine(q => q.weight !== undefined || q.areaM2 !== undefined, "Indique peso e/ou área / Supply weight and/or area.");
export type LeedUsedQuantities = z.infer<typeof leedUsedQuantitiesSchema>;
export const leedLiteralFieldSchema = z.strictObject({
  value: z.string().trim().min(1).max(500).nullable(),
  citations: z.array(z.strictObject({ page: z.number().int().positive().max(150), quote: z.string().min(1).max(1200) })).max(3),
});
export const leedMaterialExtractionSchema = z.strictObject({
  productName: leedLiteralFieldSchema,
  manufacturer: leedLiteralFieldSchema.extend({ value: z.string().trim().min(1).max(255).nullable() }),
  productGrade: leedLiteralFieldSchema.extend({ value: z.string().trim().min(1).max(255).nullable() }),
  reference: leedLiteralFieldSchema,
  documentRevision: leedLiteralFieldSchema.extend({ value: z.string().trim().min(1).max(120).nullable() }),
});
export type LeedMaterialExtraction = z.infer<typeof leedMaterialExtractionSchema>;

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export type ProcurementCredit = {
  id: number; certificationId?: number; itemCode?: string | null; title?: string | null; requirements?: string | null;
  creditType?: string; buildingAreasJson?: string | null; sourceEvidenceUrl?: string | null;
};
type Route = "epd" | "sourcing" | "ingredients" | "lca" | "emissions" | "energy" | "commissioning" | "energy-metering" | "renewables" | "indoor-lighting" | "light-pollution" | "heat-island" | "indoor-water" | "outdoor-water" | "water-metering" | "cooling-water" | "rainwater" | "bicycles" | "ev4" | "ev41";
const routeTitles: Record<Route, RegExp> = {
  epd: /\bepd\b|environmental product declarations?|declarac.{0,20}ambienta(?:l|is).{0,20}produto/,
  sourcing: /sourcing of raw materials|origem responsavel|(?:fornecimento|extracao|aquisicao).{0,15}materias.primas/,
  ingredients: /material ingredients|ingredientes.{0,10}materiais/,
  lca: /building life.cycle impact reduction|reducao.{0,25}impact.{0,15}ciclo de vida/,
  emissions: /low.emitting materials|materiais.{0,10}baixa.{0,10}emiss/,
  energy: /(?:minimum|optimi[sz]e) energy performance|(?:minim|otimiz|optimiz).{0,20}desempenho energetico/,
  commissioning: /(?:fundamental|enhanced) commissioning|(?:comissionamento|commissioning).{0,15}(?:fundamental|melhorado|avancado)/,
  "energy-metering": /(?:building.level|advanced) energy metering|medicao.{0,20}energia/,
  renewables: /renewable energy(?: production)?|energias? renovaveis/,
  "indoor-lighting": /interior lighting|iluminacao interior/,
  "light-pollution": /light pollution reduction|reducao.{0,15}poluicao luminosa/,
  "heat-island": /heat island reduction|reducao.{0,15}ilha.{0,5}calor/,
  "indoor-water": /indoor water use reduction|reducao.{0,20}agua.{0,10}interior/,
  "outdoor-water": /outdoor water use reduction|reducao.{0,20}agua.{0,10}exterior/,
  "water-metering": /(?:building.level )?water metering|medicao.{0,20}agua/,
  "cooling-water": /cooling tower water use|optimi[sz]e process water use|agua.{0,15}torres.{0,15}arrefecimento|otimiz.{0,20}agua.{0,15}processo/,
  rainwater: /rainwater management|gestao.{0,15}aguas? pluviais/,
  bicycles: /bicycle facilities|instalacoes.{0,15}biciclet|infraestruturas.{0,15}ciclist/,
  ev4: /green vehicles|veiculos verdes/,
  ev41: /electric vehicles|veiculos eletricos/,
};
type CategoryRoute = { routes: Route[]; guideIds: string[]; contextualRoutes?: Route[] };
const categories: Record<string, CategoryRoute> = {};
function register(ids: string[], routes: Route[], guideIds: string[], contextualRoutes: Route[] = []) {
  for (const id of ids) categories[id] = { routes, guideIds, contextualRoutes };
}
// Explicit product categories only. Neither building area nor guide prose is a
// positive eligibility signal. These routes contain no numeric LEED criteria.
const mr: Route[] = ["epd", "sourcing", "ingredients"];
register(["concrete", "cement", "mortar", "aggregates", "precast-concrete"], mr, ["epd-carbon", "concrete"], ["lca"]);
register(["rebar", "structural-steel", "structural-aluminium"], mr, ["epd-carbon", "steel"], ["lca"]);
register(["timber"], mr, ["epd-carbon", "timber-furniture"], ["lca"]);
register(["below-grade-waterproofing", "anchors"], mr, ["epd-carbon"], ["lca"]);
register(["facade-panels", "glazing", "facade-frames", "insulation", "external-doors", "roof-insulation", "metal-roof"], mr, ["epd-carbon", "envelope"], ["lca", "energy"]);
register(["roof-membrane"], [...mr, "heat-island"], ["epd-carbon", "envelope"], ["lca"]);
register(["sealants", "paint", "paint-flat", "paint-nonflat", "primers", "adhesives", "floor-finish"], ["emissions"], ["interior", "voc-profiles"], mr);
register(["raised-floor", "partition", "carpet", "resilient-floor", "wood-floor", "acoustic-doors", "acoustic-ceiling"], [...mr, "emissions"], ["epd-carbon", "interior"]);
register(["ceramic-floor"], mr, ["epd-carbon", "interior"]);
register(["composite-wood", "furniture"], ["emissions"], ["timber-furniture"]);
register(["interior-lighting"], ["indoor-lighting", "energy", "commissioning"], ["lighting"]);
register(["lighting"], ["light-pollution", "energy", "commissioning"], ["lighting"]);
register(["transformer", "ups", "busway", "switchgear", "bms", "actuators-controls", "containment", "dry-cooler", "crac", "chiller", "cooling-pumps", "hydraulic-valves", "ductwork", "ventilation", "dhw"], ["energy", "commissioning"], []);
register(["energy-meters"], ["energy-metering", "commissioning"], ["electrical"]);
register(["pv", "pv-inverters"], ["renewables", "commissioning"], ["electrical"]);
register(["handwash-faucet", "kitchen-faucet", "showers", "wc", "urinals"], ["indoor-water"], ["water-fixtures"]);
register(["water-flowmeters"], ["water-metering"], []);
register(["cooling-tower"], ["cooling-water"], []);
register(["rainwater", "rainwater-tanks"], ["rainwater"], []);
register(["irrigation", "landscape"], ["outdoor-water"], []);
register(["paving"], ["heat-island", "rainwater"], [], mr);
register(["bike-storage", "cyclist-facilities"], ["bicycles"], ["ev-mobility"]);
register(["evse", "ev-ready"], [], ["ev-mobility"]);

export function procurementLeedVersion(version: string): "v4" | "v4.1" | null {
  if (!/\bBD\+C\b/i.test(version) || /\b(?:O\+M|ID\+C|ND|Homes)\b/i.test(version)) return null;
  const match = /\bleed\s+v(4(?:\.1)?)(?![\d.])/i.exec(version);
  return match ? match[1] === "4.1" ? "v4.1" : "v4" : null;
}
function categoryGuides(categoryId: string, version: "v4" | "v4.1", ids: string[]): MaterialGuide[] {
  return LEED_MATERIAL_GUIDES.filter(guide => ids.includes(guide.id)).map(guide => ({
    ...guide,
    // Shared guides cover several products. Trim unrelated checks even in the
    // optional library; they must never become this category's requirements.
    checks: guide.checks.filter(check => {
      const id = check.id.slice(guide.id.length + 1);
      if (guide.id === "epd-carbon") return id !== "lighting-evidence-separation";
      if (guide.id === "ev-mobility") {
        if (["bike-storage", "cyclist-facilities"].includes(categoryId)) return ["registration-version-addenda", "bicycle-network", "bicycle-storage", "showers-cyclist-support", "evidence-project-carbon"].includes(id);
        return ["registration-version-addenda", "parking-denominator", "connectors-connected-controls", "evidence-project-carbon", version === "v4" ? "v4-green-vehicles" : categoryId === "ev-ready" ? "v41-ev-ready" : "v41-installed-evse"].includes(id);
      }
      if (guide.id === "lighting") return categoryId === "lighting" ? !/interior/.test(id) : !/pollution|exterior/.test(id);
      return true;
    }),
  }));
}
function declaredAreaAllows(credit: ProcurementCredit, area: string): boolean {
  if (!credit.buildingAreasJson) return true; // Absence is not a broad-area match.
  try {
    const areas = JSON.parse(credit.buildingAreasJson);
    return Array.isArray(areas) && (areas.length === 0 || areas.includes(area));
  } catch { return false; }
}
function creditKind(credit: ProcurementCredit) {
  if (credit.creditType) return credit.creditType;
  return /prerequisite|pre.requisito|\b[A-Z]{2}\s*p\d/i.test(`${credit.itemCode || ""} ${credit.title || ""}`) ? "prerequisite" : "credit";
}
function optionScopeAllows(categoryId: string, version: "v4" | "v4.1", credit: ProcurementCredit): boolean {
  if (!["evse", "ev-ready"].includes(categoryId)) return true;
  const title = normalize(`${credit.itemCode || ""} ${credit.title || ""}`);
  const requirement = normalize(credit.requirements || "");
  const option = /(?:option|opcao)\s*([12])\b/.exec(title)?.[1];
  const readiness = /ev.ready|ev.capable|pre.instalacao/.test(requirement);
  const installed = /\bevse\b|charg(?:er|ing)|carregador|posto.{0,15}carregamento/.test(requirement);
  const requirementOption = /(?:option|opcao)\s*([12])\b/.exec(requirement)?.[1];
  const multipleOptions = /(?:option|opcao)\s*1\b/.test(requirement) && /(?:option|opcao)\s*2\b/.test(requirement);
  if (categoryId === "ev-ready") return version === "v4.1" && option !== "1" && !(requirementOption === "1" && !multipleOptions) && !(installed && !readiness) && !/installed evse only|apenas.{0,10}evse instalado/.test(requirement);
  if (version === "v4.1" && (option === "2" || requirementOption === "2" && !multipleOptions)) return false;
  // A readiness-only or alternative-fuel-only requirement is not a charger rule.
  if (readiness && !installed) return false;
  if (/alternative fuel|combustivel alternativo/.test(requirement) && !installed) return false;
  return true;
}
/** Route to concrete, current scorecard text. Suggestions never establish
 * eligibility, approval, installed inventory or credit points. Missing text and
 * conflicting aliases remain explicit gaps, not substituted library rules.
 */
export function resolveLeedProcurement(categoryId: string, version: string, credits: ProcurementCredit[], certificationId?: number) {
  const category = LEED_MATERIAL_LIBRARY.find(item => item.id === categoryId);
  const edition = procurementLeedVersion(version);
  const supportedVersion = edition !== null;
  const mapping = categories[categoryId];
  const guides = category && edition && mapping ? categoryGuides(categoryId, edition, mapping.guideIds) : [];
  const routes: Route[] = mapping ? [...mapping.routes] : [];
  if (edition && categoryId === "evse") routes.push(edition === "v4" ? "ev4" : "ev41");
  if (edition === "v4.1" && categoryId === "ev-ready") routes.push("ev41");
  const current = category && edition ? credits.filter(credit => Number.isInteger(credit.id) && credit.id > 0 && (certificationId === undefined || credit.certificationId === certificationId) && creditKind(credit) !== "project_information" && declaredAreaAllows(credit, category.area) && optionScopeAllows(categoryId, edition, credit)) : [];
  const ambiguousCredits: ProcurementCredit[] = [];
  const duplicates: ProcurementCredit[] = [];
  const select = (allowed: Route[]) => {
    const groups = new Map<string, ProcurementCredit[]>();
    for (const credit of current) {
      const route = allowed.find(key => routeTitles[key].test(normalize(credit.title || "")));
      if (!route) continue;
      const key = `${route}:${creditKind(credit)}`;
      const group = groups.get(key) ?? [];
      if (!group.some(item => item.id === credit.id)) group.push(credit);
      groups.set(key, group);
    }
    return Array.from(groups.values()).flatMap(group => {
      const concrete = group.filter(credit => !!credit.requirements?.trim());
      const distinct = new Set(concrete.map(credit => normalize(credit.requirements!)));
      if (distinct.size > 1) { ambiguousCredits.push(...group); return []; }
      // Prefer real text over empty aliases, preserving prerequisite vs credit.
      const chosen = concrete[0] ?? group[0];
      duplicates.push(...group.filter(credit => credit.id !== chosen.id));
      return [chosen];
    });
  };
  const suggestedCredits = supportedVersion ? select(routes).slice(0, 20) : [];
  const contextualCredits = supportedVersion ? select(mapping?.contextualRoutes ?? []) : [];
  // EVSE is MEP equipment: generic EPD/carbon documentation is optional context,
  // not an MR eligibility signal and is not sent as expected scan requirements.
  const contextualGuides = category && edition && ["evse", "ev-ready"].includes(categoryId)
    ? categoryGuides(categoryId, edition, ["epd-carbon"]) : [];
  return {
    category, guides, contextualGuides, contextualCredits, supportedVersion, suggestedCredits, ambiguousCredits, duplicates,
    creditIds: suggestedCredits.filter(credit => !!credit.requirements?.trim()).map(credit => credit.id),
    missingRequirements: suggestedCredits.filter(credit => !credit.requirements?.trim()).map(credit => credit.id),
  };
}

/** Declarative confirmation of site usage, distinct from a technical LEED decision. */
export function leedUsedMaterialComplete(material: any): boolean {
  if (!material || typeof material !== "object") return false;
  const metadata = material.metadata ?? (() => { try { return JSON.parse(material.metadataJson || "{}"); } catch { return {}; } })();
  if (!metadata || typeof metadata !== "object") return false;
  const realText = (value: unknown) => typeof value === "string" && !!value.trim() && !/^(?:[-—?]+|n\/?a|unknown|tbd|a definir|a confirmar|por definir|to confirm|not specified|não definido|nao definido|generic|genérico|generico|template|placeholder)$/i.test(value.trim());
  const date = new Date(`${metadata.installationDate}T00:00:00Z`);
  return realText(material.productName) && realText(material.manufacturer) && metadata.identityConfirmed === true && metadata.usedConfirmed === true
    && leedUsedQuantitiesSchema.safeParse(metadata.usedQuantities).success
    && realText(metadata.location) && realText(metadata.installationReference) && realText(metadata.installationResponsible)
    && /^\d{4}-\d{2}-\d{2}$/.test(metadata.installationDate || "") && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === metadata.installationDate;
}
