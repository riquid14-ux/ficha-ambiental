import { describe, expect, it } from 'vitest';
import express from 'express';
import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serveProductionStatic } from './_core/production-static';
it('refuses a release with no production frontend', () => expect(() => serveProductionStatic(express(),'/this-fixture-does-not-exist')).toThrow('Production frontend build is missing'));
describe('production static routes', () => {
  it('serves root/deep links but not an HTML response for missing APIs', async () => {
    const root=await mkdtemp(path.join(tmpdir(),'north-start-static-'));
    await writeFile(path.join(root,'index.html'),'<title>North Start</title>');
    const app=express(); serveProductionStatic(app,root); const server=createServer(app);
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const address=server.address() as {port:number}; const base=`http://127.0.0.1:${address.port}`;
    try {
      for(const url of ['/','/leed','/pedidos-acesso']) { const response=await fetch(base+url); expect(response.status).toBe(200); expect(await response.text()).toContain('North Start'); }
      const missing=await fetch(base+'/api/does-not-exist'); expect(missing.status).toBe(404); expect(missing.headers.get('content-type')).toContain('application/json'); expect(await missing.json()).toEqual({error:'API route not found'});
    } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); await rm(root,{recursive:true,force:true}); }
  });
});
