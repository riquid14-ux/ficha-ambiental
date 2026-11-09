import { afterEach,describe,expect,it,vi } from 'vitest';
import type {Server} from 'node:http';
import {createGracefulShutdown} from './runtime-shutdown';
afterEach(()=>vi.useRealTimers());
function fixture(){let callback:(error?:Error)=>void=()=>{};const server={close:vi.fn((cb:(error?:Error)=>void)=>{callback=cb;}),closeIdleConnections:vi.fn(),closeAllConnections:vi.fn()};return {server:server as unknown as Server,raw:server,drain:()=>callback()};}
describe('graceful production shutdown',()=>{
 it('drains HTTP before closing resources and handles two signals only once',async()=>{const f=fixture();const resources=vi.fn(async()=>{});const exit=vi.fn();const stop=createGracefulShutdown(f.server,resources,{exit});stop();stop();expect(f.raw.close).toHaveBeenCalledTimes(1);expect(resources).not.toHaveBeenCalled();f.drain();await Promise.resolve();await Promise.resolve();expect(resources).toHaveBeenCalledTimes(1);expect(exit).toHaveBeenCalledWith(0);});
 it('forces bounded nonzero exit when a request never drains',()=>{vi.useFakeTimers();const f=fixture();const exit=vi.fn();createGracefulShutdown(f.server,async()=>{},{exit,timeoutMs:100})();vi.advanceTimersByTime(100);expect(f.raw.closeAllConnections).toHaveBeenCalledTimes(1);expect(exit).toHaveBeenCalledWith(1);});
 it('resource failure is not reported as successful shutdown',async()=>{const f=fixture();const exit=vi.fn();createGracefulShutdown(f.server,async()=>{throw new Error('synthetic resource failure');},{exit})();f.drain();await Promise.resolve();await Promise.resolve();expect(exit).toHaveBeenCalledWith(1);});
});
