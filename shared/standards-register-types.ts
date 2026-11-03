import type { LocalText } from "./standards-types";
export const REGISTER_KINDS = ["planning", "permit", "obligation", "grid", "radar"] as const;
export type RegisterKind = typeof REGISTER_KINDS[number];
export const REGISTER_STATUSES = ["planned", "in_progress", "under_review", "confirmed", "not_applicable"] as const;
export type RegisterStatus = typeof REGISTER_STATUSES[number];
export type RegulatoryDossier = { id:string; title:LocalText; jurisdiction:"PT"|"EU"|"UK"; topic:"planning"|"permit"|"grid"|"energy"|"cyber"|"ai"|"environment"; authority:string; officialUrl:string; summary:LocalText; applicability:LocalText; legalStatus:"in_force"|"published"|"proposal"|"guidance"|"reference"; publishedAt:string|null; reviewedAt:string; actionHints:LocalText; linkedIsoIds:string[] };
export type StandardsRegisterRecord = {
  id:number; projectId:number; kind:RegisterKind; title:string; status:RegisterStatus;
  jurisdiction:"PT"|"EU"|"UK"; authority:string|null; legalReference:string|null;
  sourceUrl:string|null; dossierId:string|null; linkedIsoIdsJson:string|null;
  responsible:string|null; dueAt:number|null; nextReviewAt:number|null;
  decision:string|null; notes:string|null; capacityMw:number|null;
  capacityKind:"none"|"requested"|"confirmed"; createdBy:number;
  reviewedBy:number|null; reviewedAt:number|null; updatedAt:Date;
};
export type RegisterInput = Omit<StandardsRegisterRecord,"id"|"createdBy"|"reviewedBy"|"reviewedAt"|"updatedAt"|"linkedIsoIdsJson"> & {id?:number;linkedIsoIds:string[]};
export type RegisterWorkspace = {records:StandardsRegisterRecord[];dossiers:RegulatoryDossier[];canWrite:boolean};
export function registerSummary(records:StandardsRegisterRecord[],now=Date.now()) {
  return {total:records.length,open:records.filter(r=>!["confirmed","not_applicable"].includes(r.status)).length,confirmed:records.filter(r=>r.status==="confirmed").length,overdue:records.filter(r=>r.dueAt!==null && r.dueAt<now && !["confirmed","not_applicable"].includes(r.status)).length,reviewsDue:records.filter(r=>r.nextReviewAt!==null && r.nextReviewAt<now).length};
}
