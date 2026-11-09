import { sql } from 'drizzle-orm';
import { getDb } from './db';
export type SummaryStatus='sent'|'unconfirmed'|'already_claimed';
export type SummaryStore={claim:(key:string)=>Promise<boolean>;finish:(key:string,status:'sent'|'unconfirmed')=>Promise<void>};
const prefix='scheduler_internal_';
const databaseStore:SummaryStore={
 async claim(key){const database=await getDb();if(!database)throw new Error('summary_database_unavailable');const result:any=await database.execute(sql`INSERT IGNORE INTO app_settings (\`key\`, value) VALUES (${prefix+key}, ${JSON.stringify({status:'claimed',claimedAt:Date.now()})})`);return Number(result?.[0]?.affectedRows??result?.affectedRows)===1;},
 async finish(key,status){const database=await getDb();if(!database)throw new Error('summary_database_unavailable');await database.execute(sql`UPDATE app_settings SET value=${JSON.stringify({status,finishedAt:Date.now()})} WHERE \`key\`=${prefix+key}`);}
};
/** At most one automatic attempt per period. Claims are never auto-released after ambiguous SMTP/DB errors. */
export async function sendSummaryOnce(key:string,send:()=>Promise<boolean>,store:SummaryStore=databaseStore):Promise<SummaryStatus>{
 if(!/^[a-z0-9_-]{1,180}$/.test(key))throw new Error('invalid_summary_execution_key');
 if(!await store.claim(key))return 'already_claimed';
 let status:'sent'|'unconfirmed'='unconfirmed';
 try{if(await send())status='sent';}catch{/* SMTP outcome may be ambiguous: do not repeat automatically. */}
 await store.finish(key,status);return status;
}
export function summaryPeriodKeys(now:Date){
 const day=now.toISOString().slice(0,10);const thursday=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
 thursday.setUTCDate(thursday.getUTCDate()+4-(thursday.getUTCDay()||7));
 const year=thursday.getUTCFullYear();const week=Math.ceil(((thursday.getTime()-Date.UTC(year,0,1))/86400000+1)/7);
 return {day,week,year,weekly:`weekly_${year}_${String(week).padStart(2,'0')}`,urgent:`urgent_${day}`};
}
