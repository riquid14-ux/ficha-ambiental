import { leedMaterialCheckSchema, type LeedMaterialCheck } from "@shared/leed-material-record";
import { materialCreditIds, parseRecordJson } from "./leed-material-workbench-text";
import { leedMaterialExtractionSchema, resolveLeedProcurement, type ProcurementCredit } from "@shared/leed-material-procurement";
export type DocumentaryVerdict = "compatible" | "mismatch" | "insufficient" | "outside";
export function validatedAnalysisChecks(analysis: Record<string, any> | null): LeedMaterialCheck[] {
  if (!Array.isArray(analysis?.checks)) return [];
  return analysis.checks.flatMap((value: unknown) => {
    const result = leedMaterialCheckSchema.safeParse(value);
    if (!result.success) return [];
    const check = result.data;
    // Older records may predate the server's mandatory-citation guard.
    if ((check.status === "supports" || check.status === "does_not_support") && !check.citations.length) check.status = "insufficient";
    return [check];
  });
}
export function checkVerdict(check: LeedMaterialCheck): DocumentaryVerdict {
  return check.status === "supports" && check.citations.length ? "compatible"
    : check.status === "does_not_support" && check.citations.length ? "mismatch"
    : check.status === "not_applicable" ? "outside" : "insufficient";
}
export function savedCitations(value: unknown): { page: number; quote: string }[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is { page: number; quote: string } => typeof item?.quote === "string" && item.quote.length > 0 && Number.isInteger(item?.page) && item.page > 0 && item.page <= 150);
}
export function textFieldVerdict(recorded: unknown, extracted: unknown, citations: { page: number; quote: string }[]): DocumentaryVerdict {
  if (typeof recorded !== "string" || !recorded.trim() || typeof extracted !== "string" || !extracted.trim() || !citations.length) return "insufficient";
  return recorded.trim() === extracted.trim() ? "compatible" : "mismatch";
}
export function literalIdentityEvidence(analysis: Record<string, any> | null, key: "productName" | "manufacturer" | "productGrade") {
  const literal = leedMaterialExtractionSchema.safeParse(analysis?.materialExtraction);
  const field = literal.success ? literal.data[key] : null;
  if (field?.value && field.citations.some(citation => citation.quote.includes(field.value!))) return { value: field.value, citations: field.citations };
  const snapshot = parseRecordJson(analysis?.epdSnapshot);
  return { value: snapshot?.[key], citations: savedCitations(snapshot?.citations) };
}
export function documentaryVerdict(document: any, material: any, leedSystem?: string): DocumentaryVerdict {
  const analysis = parseRecordJson(document?.analysisJson);
  if (!analysis || document?.analysisStatus !== "completed" || (leedSystem && analysis.version !== leedSystem)) return "insufficient";
  const checks = validatedAnalysisChecks(analysis).filter(check => check.creditId !== null && /^credit:\d+:\d+$/.test(check.checkId));
  if (!checks.length) return "insufficient";
  if (checks.some(check => checkVerdict(check) === "mismatch")) return "mismatch";
  const productField = literalIdentityEvidence(analysis, "productName");
  const manufacturerField = literalIdentityEvidence(analysis, "manufacturer");
  const product = textFieldVerdict(material.productName, productField.value, productField.citations);
  const manufacturer = textFieldVerdict(material.manufacturer, manufacturerField.value, manufacturerField.citations);
  if (product === "mismatch" || manufacturer === "mismatch") return "mismatch";
  if (checks.every(check => checkVerdict(check) === "outside")) return "outside";
  if (product === "insufficient" || manufacturer === "insufficient" || checks.some(check => checkVerdict(check) === "insufficient")) return "insufficient";
  return checks.some(check => checkVerdict(check) === "compatible") ? "compatible" : "insufficient";
}
export function privateDocumentUrl(fileKey: unknown): string | undefined {
  if (typeof fileKey !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,499}$/.test(fileKey) || fileKey.split("/").some(segment => !segment || segment === "." || segment === "..")) return undefined;
  return `/api/storage/object/${fileKey.split("/").map(encodeURIComponent).join("/")}`;
}

/** Preserve historical links; do not present wrong-category legacy checks as
 * current support. The reviewer must correct links through the audited API.
 */
export function procurementReviewScope(material: any, version: string, credits?: ProcurementCredit[]) {
  const metadata = parseRecordJson(material?.metadataJson) ?? material?.metadata;
  const categoryId = typeof metadata?.procurementCategoryId === "string" ? metadata.procurementCategoryId : "";
  const linkedIds = materialCreditIds(material);
  if (!categoryId) return { plan: null, linkedIds, excludedIds: [] as number[] };
  let snapshots: unknown = null;
  try { snapshots = typeof material?.requirementsSnapshot === "string" ? JSON.parse(material.requirementsSnapshot) : material?.requirementsSnapshot; } catch { /* Invalid snapshots never establish applicability. */ }
  const source = credits ?? (Array.isArray(snapshots) ? snapshots.filter(credit => credit && typeof credit === "object").map(credit => ({ ...credit, id: credit.id ?? credit.creditId, certificationId: material.certificationId })) : []);
  const plan = resolveLeedProcurement(categoryId, version, source, material.certificationId);
  // Missing scorecard text may be displayed as a gap, never as support.
  const applicableIds = plan.suggestedCredits.map(credit => credit.id);
  return { plan, linkedIds: linkedIds.filter(id => applicableIds.includes(id)), excludedIds: linkedIds.filter(id => !applicableIds.includes(id)) };
}
