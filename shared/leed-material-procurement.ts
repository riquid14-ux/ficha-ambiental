import { z } from "zod";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";
import { getMaterialGuides } from "./leed-material-guides";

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

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export type ProcurementCredit = { id: number; certificationId?: number; itemCode?: string | null; title?: string | null; requirements?: string | null };
/** Route only to the current certification's literal requirements. Suggestions
 * never establish eligibility, approval, installed inventory or credit points.
 * Version/addenda-specific numeric criteria remain owned by the scorecard team.
 */
export function resolveLeedProcurement(categoryId: string, version: string, credits: ProcurementCredit[], certificationId?: number) {
  const category = LEED_MATERIAL_LIBRARY.find(item => item.id === categoryId);
  const supportedVersion = /\bleed\s+v4(?:\.1)?(?![\d.])/i.test(version) && (!/\b(?:O\+M|ID\+C|ND|Homes)\b/i.test(version));
  const guides = category && supportedVersion ? getMaterialGuides({ ...category, buildingArea: category.area }) : [];
  const topics = normalize(guides.flatMap(guide => guide.typicalCredits).join(" "));
  const routes: [RegExp, RegExp][] = [
    [/epd|environmental product declaration/, /\bepd\b|environmental product declaration|declarac.{0,20}ambiental/],
    [/sourcing|raw materials|origem responsavel/, /sourcing|raw materials|materias.primas|origem responsavel/],
    [/material ingredients|ingredientes/, /material ingredients|ingredientes/],
    [/life.cycle|acv/, /life.cycle impact reduction|reducao.{0,25}ciclo de vida/],
    [/low.emitting|baixa.{0,10}emis/, /low.emitting|baixa.{0,10}emis/],
    [/water|agua/, /water use reduction|water metering|reducao.{0,15}agua|medicao.{0,15}agua/],
    [/energy|energia|commissioning/, /energy performance|commissioning|desempenho energetico/],
    [/lighting|iluminacao/, /interior lighting|light pollution|iluminacao|poluicao luminosa/],
    [/mobility|mobilidade|transport/, /green vehicles|bicycle|veiculos|biciclet/],
    [/heat island|ilha de calor/, /heat island|ilha de calor/],
  ];
  const suggestedCredits = supportedVersion ? credits.filter(credit => (certificationId === undefined || credit.certificationId == null || credit.certificationId === certificationId) && routes.some(([topic, title]) => topic.test(topics) && title.test(normalize(`${credit.itemCode || ""} ${credit.title || ""}`)))).slice(0, 20) : [];
  return { category, guides, supportedVersion, suggestedCredits, creditIds: suggestedCredits.map(credit => credit.id), missingRequirements: suggestedCredits.filter(credit => !credit.requirements?.trim()).map(credit => credit.id) };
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
