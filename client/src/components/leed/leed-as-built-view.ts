import { compareAsBuiltValue, isMaterialAnalysisCurrent, numericValueHasCitation } from "@shared/leed-as-built";
import { readLeedMaterialMetadata } from "@shared/leed-material-record";
import { validatedAnalysisChecks, checkVerdict } from "./leed-material-analysis-view";
import { parseRecordJson } from "./leed-material-workbench-text";

export function expectedReviewIds(material: any, credits?: any[]): string[] {
  const metadata = readLeedMaterialMetadata(material.metadataJson);
  if (metadata?.elementRequirementsContext) return (metadata.asBuiltRequirements ?? []).map(r => `asbuilt:${r.id}`);
  let list: any[] = [];
  let ids: number[] = [];
  try { ids = JSON.parse(material.creditIdsJson || "[]"); } catch { /* Closed by default. */ }
  if (credits) list = credits.filter(c => Array.isArray(ids) && ids.includes(c.id));
  else try { list = JSON.parse(material.requirementsSnapshot || "[]"); } catch { /* Closed by default. */ }
  const missing = Array.isArray(ids) ? ids.filter(id => !list.some(c => (c.creditId ?? c.id) === id)).map(id => `credit:${id}:missing`) : [];
  return [...list.flatMap(c => { const text = c.requirements?.trim() || ""; return text ? Array.from({ length: Math.ceil(text.length / 2400) }, (_,i) => `credit:${c.creditId ?? c.id}:${i+1}`) : [`credit:${c.creditId ?? c.id}:missing`]; }), ...missing, ...(metadata?.asBuiltRequirements ?? []).map(r => `asbuilt:${r.id}`)];
}
export function currentReviewDocuments(material: any, documents: any[], version: string, credits?: any[], certification?: any) {
  const expected = expectedReviewIds(material, credits);
  if (!expected.length) return [];
  return documents.filter(d => {
    if (d.materialId != null && d.materialId !== material.id) return false;
    const analysis = parseRecordJson(d.analysisJson);
    if (d.analysisStatus !== "completed" || !isMaterialAnalysisCurrent(analysis, material, version, credits, certification)) return false;
    const checks = validatedAnalysisChecks(analysis);
    return expected.every(id => checks.some(c => c.checkId === id));
  });
}
export function installationTraceabilityComplete(material: any): boolean {
  const metadata = readLeedMaterialMetadata(material.metadataJson);
  return !!material.productName?.trim() && !!material.manufacturer?.trim() && metadata?.identityConfirmed === true && (material.recordStatus !== "installed" || (!!metadata.location?.trim() && !!metadata.installationDate && !!metadata.installationReference?.trim() && !!metadata.installationResponsible?.trim()));
}
export type ReviewStage = "needsIdentity" | "needsDocument" | "readyScan" | "scanning" | "retry" | "stale" | "gaps" | "conflict" | "readyDecision" | "decided";
export function materialReviewSummary(material: any, documents: any[], version: string, credits?: any[], certification?: any) {
  const expected = expectedReviewIds(material, credits);
  const valid = currentReviewDocuments(material, documents, version, credits, certification);
  const checks = valid.flatMap(d => validatedAnalysisChecks(parseRecordJson(d.analysisJson))).filter(c => expected.includes(c.checkId));
  // A dossier summary is one check per requirement, never one count per PDF.
  const requirements = readLeedMaterialMetadata(material.metadataJson)?.asBuiltRequirements ?? [];
  const resultOf = (check: typeof checks[number]) => { const requirement = requirements.find(r => `asbuilt:${r.id}` === check.checkId); if (requirement && requirement.requirement !== check.requirement) return "insufficient"; if (requirement && requirement.operator !== "documentary") { if (!["supports", "does_not_support"].includes(check.status) || check.extractedValue == null || !check.extractedUnit || !numericValueHasCitation(check.extractedValue, check.extractedUnit, check.citations)) return "insufficient"; const compared = compareAsBuiltValue(requirement, check.extractedValue, check.extractedUnit); return compared === "supports" ? "compatible" : compared === "does_not_support" ? "mismatch" : "insufficient"; } return checkVerdict(check); };
  const results = expected.map(id => { const matches = checks.filter(c => c.checkId === id).map(resultOf); return matches.includes("mismatch") ? "mismatch" : matches.includes("compatible") ? "compatible" : matches.length && matches.every(v => v === "outside") ? "outside" : "insufficient"; });
  const supports = results.filter(r => r === "compatible").length;
  const conflicts = results.filter(r => r === "mismatch").length;
  const gaps = results.filter(r => r === "insufficient").length;
  let stage: ReviewStage = "readyScan";
  if (!material.productName?.trim() || !material.manufacturer?.trim()) stage = "needsIdentity";
  else if (!documents.length) stage = "needsDocument";
  else if (documents.some(d => d.analysisStatus === "queued")) stage = "scanning";
  else if (!valid.length && documents.some(d => d.analysisStatus === "failed")) stage = "retry";
  else if (!valid.length && documents.some(d => !!d.analysisJson)) stage = "stale";
  else if (valid.length) {
    stage = conflicts ? "conflict" : !expected.length || gaps || !installationTraceabilityComplete(material) ? "gaps" : "readyDecision";
    if (["conform", "non_conform", "not_applicable"].includes(material.technicalStatus)) stage = "decided";
  }
  return { stage, supports, conflicts, gaps, total: expected.length, currentDocuments: valid.length };
}
