import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  deriveGammaWorkbook, GAMMA_MODULES, GAMMA_PARAMETER_KEYS, GAMMA_APPLICATION_FIELDS,
  GAMMA_ASSESSMENT_CRITERIA, gammaWeightedScore, gammaEligibility, gammaFinancialCheck,
  gammaVoteIndex, gammaFinalScore, gammaRecommendation, gammaRisk, gammaTranches,
  gammaIndicatorProgress, gammaSupportPriority, gammaAddDays,
  type GammaWorkbook, type GammaRecord,
} from '../shared/gamma-workbook';

const source = JSON.parse(readFileSync(new URL('./gamma-workbook-source.json', import.meta.url), 'utf8')) as GammaWorkbook;
const section = (w: GammaWorkbook, id: string) => w.sections.find(s => s.id === id)!;
const at = (w: GammaWorkbook, id: string, row: number) => section(w,id).rows.find(r=>r.provenance?.row===row)!;
const clone = () => structuredClone(source);
const financialRules = {cap:100000,minimum:0,maximumRate:.9,maximumMonths:12};
const thresholds = {priority:80,conditional:65,rework:50};

function candidate(id: string, scores: number[], extra: Record<string,string|number|null> = {}): GammaRecord {
  return {id,values:{B:id,C:'Synthetic unit-test project (not persisted)',D:'Unit-test organisation',H:25000,I:20000,L:'ELIGIBLE',noConflict:'Yes',...Object.fromEntries(scores.map((s,i)=>[String.fromCharCode(77+i),s])),...extra}};
}

describe('GAMMA Workbook source fidelity and confidentiality', () => {
  it('catalogues all 21 sheets including hidden Lists with independent section IDs', () => {
    expect(GAMMA_MODULES.map(m=>m.sheet)).toEqual(source.source.sheets);
    expect(source.source.sheets).toHaveLength(21);
    expect(source.source.sha256).toBe('a8988782a742c39c91c0dcd0f9ec7a1c8fd2b942dcfb8e22be4b28c84fd34694');
    expect(source.sourceSheets!.find(s=>s.sheet==='Lists')!.state).toBe('hidden');
    expect(new Set(source.sections.map(s=>s.id)).size).toBe(source.sections.length);
    expect(source.sourceSheets!.reduce((n,s)=>n+Object.keys(s.cells).length,0)).toBe(4490);
  });
  it('preserves every source cell with scalar value, formula provenance, and array text/ref', () => {
    const sheets=source.sourceSheets!;
    const formulaCells=sheets.flatMap(s=>Object.values(s.cells).filter(c=>c.formula));
    expect(formulaCells).toHaveLength(1357);
    for (const s of sheets) for (const [address,c] of Object.entries(s.cells)) {
      expect(c.address).toBe(address);expect(c.sheet).toBe(s.sheet);
      expect(c.value===null||typeof c.value==='string'||typeof c.value==='number').toBe(true);
      if(c.formula)expect(c.formula.text.startsWith('=')).toBe(true);
    }
    const array=sheets.find(s=>s.sheet==='14_Portfolio')!.cells.AI9;
    expect(array.formula?.kind).toBe('array');expect(array.formula?.ref).toBe('AI9');expect(array.formula?.text).toContain('SUMPRODUCT');expect(array.value).toBeNull();
    expect(sheets.find(s=>s.sheet==='13_Assessment')!.cells.F22.value).toBeNull();
    expect(sheets.find(s=>s.sheet==='05_Budget')!.cells.B8.value).toBe(100000);
  });
  it('does not treat placeholder slots, form fields, contracts or historical facts as Ed2 applications', () => {
    for(const id of ['application','assessment','portfolio','support-plan','contracts-payments','monitoring','governance-conflicts'])expect(section(source,id).rows).toEqual([]);
    expect(section(source,'portfolio').templateRows).toHaveLength(50);
    expect(section(source,'monitoring').templateRows).toHaveLength(40);
    expect(section(source,'contracts-payments').templateRows).toHaveLength(12);
    expect(section(source,'support-plan').templateRows).toHaveLength(19);
    expect(section(source,'lessons').rows).toHaveLength(14);
    expect(section(source,'needs').rows).toHaveLength(18);
    expect(section(source,'stakeholders').rows).toHaveLength(19);
    expect(section(source,'decisions').rows).toHaveLength(13);
    expect(at(source,'decisions',10).values.H).toBe('Decided');
    expect(source.rules!.pendingDecisions).not.toContain('D04');
  });
  it('keeps numeric rules in Programme C and WIP statuses distinct from approvals', () => {
    expect(Object.keys(source.rules!.parameters)).toEqual(Array.from(GAMMA_PARAMETER_KEYS));
    for(const [i,key] of GAMMA_PARAMETER_KEYS.entries())expect(source.rules!.parameters[key].source.cell).toBe(`C${i+8}`);
    expect(source.rules!.parameters.totalFund.value).toBe(100000);
    expect(source.rules!.parameters.totalFund.sourceStatus).toBe('Awaiting approval');
    expect(source.rules!.parameters.committeeWeight.sourceStatus).toBe('Open');
    expect(source.rules!.status).toBe('work-in-progress');
    expect(source.source.label).toBe('Fonte Excel WIP');
  });
  it('provides horizontal A–E form metadata and per-applicant per-assessor assessments', () => {
    expect(new Set(GAMMA_APPLICATION_FIELDS.map(f=>f.section))).toEqual(new Set(['A','B','C','D','E']));
    expect(GAMMA_APPLICATION_FIELDS.find(f=>f.section==='E')?.originalSection).toBe('D');
    expect(GAMMA_APPLICATION_FIELDS.find(f=>f.key==='field_14')?.sensitive).toBe(true);
    expect(section(source,'application').columns).toHaveLength(52);
    const keys=section(source,'assessment').columns.map(c=>c.key);
    expect(keys).toEqual(expect.arrayContaining(['applicationId','assessor','E1','E7','C1','C14','C14_rationale','noConflict']));
    expect(section(source,'support-plan').columns.map(c=>c.key)).toEqual(expect.arrayContaining(['applicationId','criterionId']));
  });
  it('never embeds source records/contacts or imports server data in shared code', () => {
    const shared=readFileSync(new URL('../shared/gamma-workbook.ts',import.meta.url),'utf8');
    expect(shared).not.toContain('gamma-workbook-source.json');
    expect(shared).not.toContain('Rita Monteiro');expect(shared).not.toContain('Ricardo Duarte');expect(shared).not.toContain('Soraia Silva');
    expect(shared).not.toMatch(/\beval\s*\(/);expect(shared).not.toMatch(/new\s+Function\s*\(/);
  });
});

describe('GAMMA explicit pure calculations', () => {
  it('uses 14 1–5 scores and source weights summing to 100%', () => {
    expect(GAMMA_ASSESSMENT_CRITERIA.map(c=>c.weight)).toEqual([.12,.08,.08,.12,.08,.07,.05,.08,.04,.08,.06,.05,.05,.04]);
    expect(gammaWeightedScore(Array(14).fill(5))).toBe(100);
    expect(gammaWeightedScore(Array(14).fill(1))).toBe(20);
    expect(gammaWeightedScore(Array(14).fill(3))).toBe(60);
    expect(gammaWeightedScore(Array(13).fill(5))).toBeNull();
    expect(gammaWeightedScore([null,...Array(13).fill(5)])).toBeNull();
    expect(gammaWeightedScore([0,...Array(13).fill(5)])).toBeNull();
    expect(gammaWeightedScore([6,...Array(13).fill(5)])).toBeNull();
  });
  it('does not approve eligibility for blank, unconfirmed or incomplete checks', () => {
    expect(gammaEligibility(Array(7).fill('Yes'))).toBe('ELIGIBLE');
    expect(gammaEligibility(Array(6).fill('Yes'))).toBe('PENDING CONFIRMATION');
    expect(gammaEligibility([null,...Array(6).fill('Yes')])).toBe('PENDING CONFIRMATION');
    expect(gammaEligibility(['No',...Array(6).fill('Yes')])).toBe('NOT ELIGIBLE — REVIEW');
    expect(gammaRecommendation(100,true,true,thresholds)).toBe('NO DECISION — CONFLICTS');
    expect(gammaRecommendation(null,true,true,thresholds,true)).toBe('por calcular');
    expect(gammaRecommendation(80,true,true,thresholds,true)).toBe('PRIORITY FOR SUPPORT');
    expect(gammaRecommendation(65,true,true,thresholds,true)).toBe('CONDITIONAL SUPPORT');
    expect(gammaRecommendation(50,true,true,thresholds,true)).toBe('REWORK');
    expect(gammaRecommendation(49.9,true,true,thresholds,true)).toBe('NOT A PRIORITY');
  });
  it('normalises valid public votes by the maximum, with provisional committee-only score if vote absent', () => {
    expect(gammaVoteIndex(250,500)).toBe(50);expect(gammaVoteIndex(0,500)).toBe(0);
    expect(gammaVoteIndex(null,0)).toBeNull();expect(gammaVoteIndex(0,0)).toBeNull();
    expect(gammaFinalScore(80,50,.7,.3)).toBe(71);expect(gammaFinalScore(80,null,.7,.3)).toBe(80);
    expect(gammaFinalScore(null,100,.7,.3)).toBeNull();
  });
  it('calculates financing, tranches and risk without blank-to-zero coercion', () => {
    expect(gammaFinancialCheck(25000,20000,12,financialRules)).toBe('OK');
    expect(gammaFinancialCheck(25000,23000,12,financialRules)).toBe('Above the maximum %');
    expect(gammaFinancialCheck(0,0,null,financialRules)).toBe('REVIEW INVALID AMOUNTS');
    expect(gammaFinancialCheck(25000,20000,13,financialRules)).toBe('Duration above the maximum');
    expect(gammaFinancialCheck(null,null,null,financialRules)).toBe('Fill in budget and request');
    expect(gammaTranches(20000,[.5,.3,.2])).toEqual([10000,6000,4000]);
    expect(gammaTranches(null,[.5,.3,.2])).toEqual([null,null,null]);
    expect(gammaRisk(3,5)).toEqual({level:15,class:'High'});
    expect(gammaRisk(2,4)).toEqual({level:8,class:'Medium'});
    expect(gammaRisk(1,5)).toEqual({level:5,class:'Low'});
    expect(gammaRisk(null,5)).toEqual({level:null,class:null});
    expect(gammaIndicatorProgress(null,10,5)).toBeNull();expect(gammaIndicatorProgress(10,10,5)).toBeNull();
    expect(gammaIndicatorProgress(10,30,20)).toBe(.5);expect(gammaIndicatorProgress(10,0,5)).toBe(.5);
    expect(gammaSupportPriority(2)).toEqual({activate:true,priority:'High'});expect(gammaSupportPriority(null)).toEqual({activate:null,priority:null});
  });
  it('calculates source dates as calendar-day offsets with UTC and inclusive durations', () => {
    expect(gammaAddDays('2027-02-01',58)).toBe('2027-03-31');
    expect(gammaAddDays(null,58)).toBeNull();
    const derived=deriveGammaWorkbook(source,'2026-11-06');
    expect(at(derived,'timeline',22).values.G).toBe(59);
    expect(at(derived,'timeline',30).values.E).toBe('2027-05-24');
    expect(at(derived,'timeline',30).values.F).toBe('2027-06-06');
    expect(section(derived,'dashboard').rows.find(r=>r.id==='dashboard-B12')!.values.value).toBe(87);
  });
});

describe('GAMMA workspace derivation', () => {
  it('is immutable and deterministic, recalculates C inputs but freezes K:L baseline', () => {
    const input=clone();at(input,'programme',8).values.C=120000;at(input,'programme',25).values.C='2027-03-01';
    const before=JSON.stringify(input), a=deriveGammaWorkbook(input,'2026-11-06'), b=deriveGammaWorkbook(input,'2026-11-06');
    expect(JSON.stringify(input)).toBe(before);expect(a).toEqual(b);
    expect(a.rules!.parameters.projectCap.value).toBe(120000);
    expect(a.rules!.parameters.minimumCofundingRate.value).toBe(.1);
    expect(a.rules!.parameters.publicVoteWeight.value).toBe(.3);
    expect(a.rules!.parameters.closingDate.value).toBe('2027-04-28');
    expect(at(a,'timeline',21).values.E).toBe('2027-03-01');
    expect(at(a,'timeline',21).values.K).toBe('2027-02-01T00:00:00');
    expect(at(a,'budget',8).values.B).toBe(120000);expect(at(a,'budget-operations',24).values.B).toBe(9130);
    expect(at(a,'budget-operations',24).values.C).toBeNull();
    expect(a.sourceSheets).toEqual(source.sourceSheets);
    expect(a.calculation!.automaticApproval).toBe(false);
  });
  it('never creates a winner, human decision, award or payment from rankings', () => {
    const input=clone();section(input,'portfolio').rows=[candidate('unit1',Array(14).fill(4),{AB:500,AF:null,AG:null}),candidate('unit2',Array(14).fill(3),{AB:250,AF:null,AG:null})];
    const result=deriveGammaWorkbook(input,'2026-11-06');
    expect(section(result,'portfolio').rows[0].values.AD).toBe(86);
    expect(section(result,'portfolio').rows[0].values.AJ).toBe('Fits — advisory only');
    for(const r of section(result,'portfolio').rows){expect(r.values.AF).toBeNull();expect(r.values.AG).toBeNull();}
    expect(section(result,'contracts-payments').rows).toEqual([]);expect(section(result,'application').rows).toEqual([]);
    expect(at(result,'programme-targets',51).values.E).toBe(0);
  });
  it('requires rationale and conflicts before averaging linked individual assessments', () => {
    const input=clone();section(input,'portfolio').rows=[candidate('unit1',Array(14).fill(5))];
    section(input,'assessment').rows=[{id:'assess1',values:{applicationId:'unit1',assessor:'Unit test',noConflict:'Yes',financialRules:'OK',...Object.fromEntries(Array.from({length:7},(_,i)=>[`E${i+1}`,'Yes'])),...Object.fromEntries(Array.from({length:14},(_,i)=>[`C${i+1}`,4]))}}];
    const result=deriveGammaWorkbook(input,'2026-11-06');
    expect(section(result,'assessment').rows[0].values.recommendation).toBe('NO DECISION — MISSING RATIONALE');
    expect(section(result,'portfolio').rows[0].values.AA).toBeNull();
  });
  it('calculates contract forecasts only; paid dates and human status remain unchanged', () => {
    const input=clone();section(input,'contracts-payments').rows=[{id:'unit-contract',values:{applicationId:'unit1',D:20000,E:'2027-06-11',F:'2027-07-09',J:null,M:null,P:null,S:'No',T:'No',U:'Contract signed'}}];
    const r=section(deriveGammaWorkbook(input,'2027-07-10'),'contracts-payments').rows[0];
    expect(r.values.G).toBe('Yes');expect(r.values.H).toBe(10000);expect(r.values.K).toBe(6000);expect(r.values.N).toBe(4000);
    expect(r.values.I).toBe('2027-07-24');expect(r.values.L).toBe('2028-01-05');expect(r.values.O).toBe('2028-08-02');
    expect(r.values.Q).toBe(0);expect(r.values.R).toBe(20000);expect(r.values.J).toBeNull();expect(r.values.S).toBe('No');expect(r.values.U).toBe('Contract signed');
  });
  it('nulls unresolved formulas, detects cyclic dependencies and preserves source caches', () => {
    const input=clone();at(input,'timeline',7).values.P=2;at(input,'timeline',8).values.P=1;
    const result=deriveGammaWorkbook(input,'2026-11-06');
    expect(at(result,'timeline',7).values.R).toBeNull();expect(at(result,'timeline',8).values.R).toBeNull();
    expect(result.calculation!.pending.some(s=>s.includes('cyclic dependency'))).toBe(true);
    expect(at(result,'assessment-criteria',22).values.F).toBeNull();
    expect(result.sourceSheets!.find(s=>s.sheet==='00_Dashboard')!.cells.B12.value).toBe(89);
    expect(()=>deriveGammaWorkbook(source,'invalid')).toThrow('UTC');
  });
});
