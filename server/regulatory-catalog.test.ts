import {describe,it,expect} from "vitest";
import {REGULATORY_DOSSIERS,getRegulatoryDossier} from "../shared/regulatory-catalog";
import {STANDARD_CATALOG} from "../shared/standards-catalog";
import {registerSummary,type StandardsRegisterRecord} from "../shared/standards-register-types";
describe("Curated regulatory intelligence",()=>{
 it("includes distinct dated official dossiers for PT, EU and UK",()=>{
  expect(REGULATORY_DOSSIERS).toHaveLength(14);
  expect(new Set(REGULATORY_DOSSIERS.map(d=>d.id)).size).toBe(14);
  expect(new Set(REGULATORY_DOSSIERS.map(d=>d.jurisdiction))).toEqual(new Set(["PT","EU","UK"]));
  for(const d of REGULATORY_DOSSIERS){const u=new URL(d.officialUrl);expect(u.protocol).toBe("https:");expect(d.reviewedAt).toBe("2026-11-03");expect(d.summary.pt.length).toBeGreaterThan(50);expect(d.summary.en.length).toBeGreaterThan(50);for(const id of d.linkedIsoIds)expect(STANDARD_CATALOG.some(s=>s.id===id)).toBe(true);}
 });
 it("distinguishes UK proposals and guidance from law and Portuguese applicability",()=>{
  const uk=REGULATORY_DOSSIERS.filter(d=>d.jurisdiction==="UK");expect(uk.some(d=>d.legalStatus==="proposal")).toBe(true);expect(uk.every(d=>d.applicability.pt.toLowerCase().includes("portug"))).toBe(true);
 });
 it("supports source lookup but never invents records or project approvals",()=>{
  expect(getRegulatoryDossier("unknown")).toBeUndefined();expect(registerSummary([])).toEqual({total:0,open:0,confirmed:0,overdue:0,reviewsDue:0});
 });
 it("counts only actual open work as overdue while marking review dates separately",()=>{
  const now=Date.UTC(2026,10,3);const base={id:1,projectId:2,kind:"permit",title:"Permit review",status:"confirmed",jurisdiction:"PT",authority:null,legalReference:null,sourceUrl:null,dossierId:null,linkedIsoIdsJson:null,responsible:null,dueAt:now-1,nextReviewAt:now-1,decision:null,notes:null,capacityMw:null,capacityKind:"none",createdBy:1,reviewedBy:1,reviewedAt:now-10,updatedAt:new Date(now)} satisfies StandardsRegisterRecord;
  expect(registerSummary([base],now)).toMatchObject({confirmed:1,overdue:0,reviewsDue:1});expect(registerSummary([{...base,status:"in_progress"}],now)).toMatchObject({confirmed:0,overdue:1,open:1});
 });
});
