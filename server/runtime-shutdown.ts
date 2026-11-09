import type { Server } from 'node:http';
export function createGracefulShutdown(server:Server,closeResources:()=>Promise<void>,options:{timeoutMs?:number;exit?:(code:number)=>void}={}){
 const exit=options.exit??((code:number)=>process.exit(code));let started=false;let finished=false;
 return ()=>{
  if(started)return;started=true;
  const finish=(code:number)=>{if(finished)return;finished=true;clearTimeout(timer);exit(code);};
  const timer=setTimeout(()=>{server.closeAllConnections?.();finish(1);},options.timeoutMs??30000);timer.unref();
  server.close(async error=>{try{await closeResources();finish(error?1:0);}catch{finish(1);}});
  server.closeIdleConnections?.();
 };
}
