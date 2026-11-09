import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { storageFetchObject } from '../server/storage';
const output=path.resolve(process.argv[2] || '/home/ubuntu/north-start-it/public-assets');
const manifest=JSON.parse(execFileSync(process.execPath,['ops/migrate-brand-assets.mjs','--list','--set','all'],{encoding:'utf8'})) as {assets:{filename:string,key:string}[]};
await mkdir(output,{recursive:true});
let cursor=0;let complete=0;const sums:string[]=[];
await Promise.all(Array.from({length:3},async()=>{
 while(cursor<manifest.assets.length){
  const item=manifest.assets[cursor++];
  if(item.filename.includes('/') || item.filename.includes('\\') || item.filename==='..') throw new Error('Unsafe public asset name');
  const response=await storageFetchObject(item.key,{signal:AbortSignal.timeout(60000),redirect:'error'});
  if(!response.ok) throw new Error('Approved public asset unavailable: '+item.filename);
  const bytes=Buffer.from(await response.arrayBuffer());
  if(!bytes.length || bytes.length>80*1024*1024) throw new Error('Invalid public asset size: '+item.filename);
  await writeFile(path.join(output,item.filename),bytes,{mode:0o640});
  sums.push(createHash('sha256').update(bytes).digest('hex')+'  '+item.filename);
  complete++;if(complete%5===0||complete===manifest.assets.length)console.log(`Public assets: ${complete}/${manifest.assets.length}`);
 }
}));
await writeFile(path.join(output,'SHA256SUMS.txt'),sums.sort().join('\n')+'\n');
await writeFile(path.join(output,'MANIFEST_PUBLIC_ASSETS.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(path.join(output,'LEIA_PRIMEIRO.md'),'# North Start — assets deliberadamente públicos\n\nSão apenas os 40 ficheiros da allow-list de marca: fotografias institucionais, logos e filme de boas-vindas. Não inclui fichas técnicas, documentos de projeto, guias de marca integrais ou dados Dev. Verificar SHA256SUMS.txt e importar com `node ops/migrate-brand-assets.mjs <esta-pasta> --set all`, com o ambiente filesystem/STORAGE_ROOT/STORAGE_REQUIRE_MOUNT já carregado. O importador preserva as chaves antigas e a identidade visual.\n');
console.log('Public asset package ready: '+output);
