import { z } from "zod";

export const studioTextSchema = z.object({ pt: z.string().max(4000), en: z.string().max(4000) }).strict();
export type StudioText = z.infer<typeof studioTextSchema>;
export const studioWidgetSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/),
  type: z.enum(["text", "metric", "bar", "line", "table"]),
  title: studioTextSchema,
  body: studioTextSchema,
  value: z.number().finite().nullable(),
  unit: z.string().max(40),
  sourceReference: z.string().max(500),
  rows: z.array(z.object({ label: studioTextSchema, value: z.number().finite() }).strict()).max(100),
}).strict();
export type StudioWidget = z.infer<typeof studioWidgetSchema>;
export const pageDocumentSchema = z.object({
  title: studioTextSchema,
  description: studioTextSchema,
  widgets: z.array(studioWidgetSchema).max(12),
  translations: z.array(z.object({ key: z.string().min(1).max(500), pt: z.string().max(2000), en: z.string().max(2000) }).strict()).max(100),
}).strict().superRefine((doc, ctx) => {
  if (new Set(doc.widgets.map(w => w.id)).size !== doc.widgets.length) ctx.addIssue({ code: "custom", message: "Identificadores de blocos duplicados." });
  if (new Set(doc.translations.map(t => t.key)).size !== doc.translations.length) ctx.addIssue({ code: "custom", message: "Chaves de tradução duplicadas." });
  if (new TextEncoder().encode(JSON.stringify(doc)).length > 55000) ctx.addIssue({ code: "custom", message: "O conteúdo excede 55 KB." });
});
export type PageDocument = z.infer<typeof pageDocumentSchema>;
export const operationPageSchema = z.object({ slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60), title: studioTextSchema, enabled: z.boolean() }).strict();
export type OperationPage = z.infer<typeof operationPageSchema>;
export const operationPagesSchema = z.array(operationPageSchema).max(20).superRefine((pages, ctx) => {
  if (new Set(pages.map(p => p.slug)).size !== pages.length) ctx.addIssue({ code: "custom", message: "Abas com o mesmo endereço." });
  if (JSON.stringify(pages).length > 50000) ctx.addIssue({ code: "custom", message: "Demasiado conteúdo." });
});
export const STUDIO_FIXED_ROUTES = ["/welcome", "/dashboard", "/matriz", "/workflow", "/planos", "/calendario", "/fases", "/timeline", "/calendario-control", "/rdcd", "/mirr", "/residuos", "/kpi", "/relatorio-mensal", "/painel-controle", "/previsoes-kpi", "/operacao", "/operacao/ghg", "/pedidos-eep", "/pedidos-acesso", "/dashboard-parceiros", "/certificacoes", "/leed", "/standards", "/standards-training", "/gamma", "/documentacao", "/ficha", "/historico", "/admin", "/revisao", "/perfil"] as const;
export function normalizeStudioRoute(path: string): string | null {
  if (STUDIO_FIXED_ROUTES.includes(path as any)) return path;
  if (/^\/ficha\/\d+$/.test(path)) return "/ficha";
  if (/^\/operacao\/p\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) && path.length <= 74) return path;
  return null;
}
export const studioRouteSchema = z.string().max(120).refine(path => normalizeStudioRoute(path) === path, "Página inválida.");
export function emptyPageDocument(): PageDocument { return { title: { pt: "", en: "" }, description: { pt: "", en: "" }, widgets: [], translations: [] }; }
export function newStudioWidget(type: StudioWidget["type"]): StudioWidget {
  return { id: `block_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, type, title: { pt: "", en: "" }, body: { pt: "", en: "" }, value: null, unit: "", sourceReference: "", rows: [] };
}
export function isDedicatedContentSetting(key: string): boolean {
  const folded = key.normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\ufeff]/g, "").toLowerCase();
  return /^(studio_|ghg[_:])/.test(folded);
}
