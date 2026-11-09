import { describe,expect,it,vi } from 'vitest';
import { sendSummaryOnce, summaryPeriodKeys,type SummaryStore } from './scheduler-summary';
function store(){const claims=new Set<string>();const finish=vi.fn(async()=>{});return {claim:vi.fn(async(key:string)=>{if(claims.has(key))return false;claims.add(key);return true;}),finish} satisfies SummaryStore;}
describe('persistent summary claim policy',()=>{
 it('two concurrent nodes perform only one email attempt',async()=>{const db=store();const send=vi.fn(async()=>true);expect((await Promise.all([sendSummaryOnce('weekly_2026_46',send,db),sendSummaryOnce('weekly_2026_46',send,db)])).sort()).toEqual(['already_claimed','sent']);expect(send).toHaveBeenCalledTimes(1);});
 it('an ambiguous SMTP exception does not release or resend',async()=>{const db=store();const send=vi.fn(async()=>{throw new Error('synthetic sensitive transport details');});expect(await sendSummaryOnce('urgent_2026-11-09',send,db)).toBe('unconfirmed');expect(await sendSummaryOnce('urgent_2026-11-09',send,db)).toBe('already_claimed');expect(send).toHaveBeenCalledTimes(1);});
 it('disabled or failed transport is not called a delivered message',async()=>{const db=store();expect(await sendSummaryOnce('weekly_2026_46',async()=>false,db)).toBe('unconfirmed');});
 it('database failure before claim never sends',async()=>{const send=vi.fn();await expect(sendSummaryOnce('weekly_2026_46',send,{claim:async()=>{throw new Error('DB unavailable');},finish:async()=>{}})).rejects.toThrow();expect(send).not.toHaveBeenCalled();});
 it('ISO week/year is UTC correct around New Year',()=>{expect(summaryPeriodKeys(new Date('2021-01-01T10:00:00Z'))).toMatchObject({week:53,year:2020,weekly:'weekly_2020_53'});});
 it('rejects user-controlled arbitrary execution keys before DB/email',async()=>{const db=store();await expect(sendSummaryOnce('../scope',async()=>true,db)).rejects.toThrow();expect(db.claim).not.toHaveBeenCalled();});
});
