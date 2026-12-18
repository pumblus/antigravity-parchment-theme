import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
const source=fs.readFileSync(new URL('../core/daemon.mjs',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const flush=async()=>{for(let i=0;i<100;i++)await Promise.resolve();};
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
function harness(){
 let now=0,nextTimer=0;const timers=new Map(),sent=[],reads=[],budgets=[];let socket;
 const model={ids:[],sig:'',explicit:true,version:'test',renderer:true,rendered:[],held:[],hold:null,dbVersion:1,kind:'host'};
 const config={enabled:true,modules:{metrics:true,coldBootHealer:false},allowedOrigins:['http://localhost']};
 class WS{static OPEN=1;readyState=1;handlers={};constructor(){socket=this;}addEventListener(k,f){this.handlers[k]=f;}close(){this.readyState=3;this.handlers.close?.();}event(method,params){this.handlers.message({data:JSON.stringify({method,params})});}send(raw){
  const m=JSON.parse(raw);sent.push(m);let value=true;
  if(m.method==='Runtime.evaluate'){
   const e=m.params.expression;
   if(e.includes('const ack = []')){const window={__ag_patch_version:model.version,__ag_watched_cascade_sig:model.sig};if(model.renderer)window.__ag_render_metrics=p=>{model.rendered.push(p);return model.ids.includes(p.cascadeId);};value=vm.runInNewContext(e,{window});}
   else if(e.includes('Array.isArray(window.__ag_watched_cascade_ids)'))value={ids:[...model.ids],...(model.explicit?{signature:model.sig}:{})};
   else if(e.includes("return 'non_host'"))value=model.kind;
   else if(e.includes('TEST_INJECT'))value='light';
  }
  const respond=()=>this.handlers.message({data:JSON.stringify({id:m.id,result:{identifier:'s',result:{value}}})});
  if(model.hold?.(m)){model.held.push(respond);}else queueMicrotask(respond);
 }}
 const ctx=vm.createContext({URL,path,WebSocket:WS,activeConfig:config,DatabaseSync:{},cachedInjectScript:'TEST_INJECT',cachedPatchVersion:'test',SAFE_MODE:false,
 metricsConfigEpoch:0,performance:{now:()=>now},Date:{now:()=>100000},console:{log(){},error(){}},
 setTimeout:(fn,ms)=>{timers.set(++nextTimer,{fn,ms});return nextTimer;},clearTimeout:id=>timers.delete(id),
 getDbState:cid=>({dbPath:'/fixture/'+cid+'.db',sig:'v'+model.dbVersion}),
 parseConversationMetrics:cid=>{reads.push(cid);now+=model.cost||0;return {cascadeId:cid,hasData:true,dbFound:true,perf:{tps:100,ttftSec:1,totalSec:2,cachePct:80,sessionCachePct:80,calls:model.dbVersion}};}});
 vm.runInContext(slice('function normalizeCascadeIdList(', '\nconst PRELOAD_CM_HOOK_REV')+slice('const attachedTargets =','\nlet isSyncing')+'\nglobalThis.api={attachTarget,attachedTargets,normalizeCascadeIdList,parseMetricsSubscriptionPayload};',ctx);
 const promise=ctx.api.attachTarget({id:'p',type:'page',url:'http://localhost:3000/',webSocketDebuggerUrl:'ws://mock'},{channel:'stable'});
 const entry=()=>ctx.api.attachedTargets.get('p');
 const open=async()=>{await socket.handlers.open();await flush();assert.equal(await promise,true);};
 const subscribe=async ids=>{model.ids=ids;model.sig=ids.join(',');socket.event('Runtime.bindingCalled',{name:'__agRequestMetrics',payload:JSON.stringify(ids),executionContextId:1});await flush();};
 return {api:ctx.api,model,config,sent,reads,budgets,open,subscribe,entry,socket,ctx,advance:ms=>now+=ms};
}
test('v543 UUID subscription parser validates, deduplicates, caps and accepts explicit empty',()=>{
 const h=harness();assert.deepEqual(Array.from(h.api.normalizeCascadeIdList(`${A}%2B${B},${A}`)),[A,B]);assert.equal(h.api.parseMetricsSubscriptionPayload('[]').valid,true);assert.equal(h.api.parseMetricsSubscriptionPayload('nonsense').valid,false);
 const ids=Array.from({length:20},(_,i)=>`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`);assert.equal(h.api.normalizeCascadeIdList(ids).length,12);
});
test('v543 multi-pane batches render by cid, deduplicate unchanged payload and unsubscribe',async()=>{
 const h=harness();await h.open();await h.subscribe([A,B]);assert.deepEqual(h.model.rendered.map(x=>x.cascadeId),[A,B]);
 const n=h.model.rendered.length;await h.entry().syncMetricsForSession();assert.equal(h.model.rendered.length,n);
 await h.subscribe([]);h.model.dbVersion++;const reads=h.reads.length;await h.entry().syncMetricsForSession();assert.equal(h.reads.length,reads);
});
test('v543 stale DOM response cannot overwrite a newer explicit subscription',async()=>{
 const h=harness();await h.open();await h.subscribe([A]);h.model.hold=m=>m.params.expression?.includes('Array.isArray(window.__ag_watched_cascade_ids)');
 const pending=h.entry().syncMetricsForSession(true);await flush();await h.subscribe([B]);h.reads.length=0;h.model.rendered=[];h.model.hold=null;for(const done of h.model.held)done();await pending;await flush();
 assert.deepEqual(h.reads,[B]);assert.deepEqual(h.model.rendered.map(p=>p.cascadeId),[B]);
 h.reads.length=0;h.model.rendered=[];h.model.dbVersion++;await h.entry().syncMetricsForSession();assert.deepEqual(h.reads,[B]);assert.deepEqual(h.model.rendered.map(p=>p.cascadeId),[B]);
});
test('v543 stale render ack cannot commit new subscription state',async()=>{
 const h=harness();await h.open();h.model.hold=m=>m.params.expression?.includes('const ack = []');await h.subscribe([A]);await h.subscribe([B]);h.model.rendered=[];h.model.hold=null;for(const done of h.model.held)done();await flush();
 assert.deepEqual(h.model.rendered.map(p=>p.cascadeId),[B]);
});
test('v543 missing renderer and false acknowledgement never suppress retry',async()=>{
 const h=harness();await h.open();h.model.renderer=false;await h.subscribe([A]);assert.equal(h.model.rendered.length,0);
 h.model.renderer=true;await h.entry().syncMetricsForSession();assert.deepEqual(h.model.rendered.map(p=>p.cascadeId),[A]);
});
test('v543 stale page signature/version rejects batch acknowledgement and permits retry',async()=>{
 const h=harness();await h.open();h.model.version='new-runtime';await h.subscribe([A]);assert.equal(h.model.rendered.length,0);h.model.version='test';await h.entry().syncMetricsForSession();assert.equal(h.model.rendered.length,1);
});
test('v543 navigation invalidates pending discovery and disables old subscription reads',async()=>{
 const h=harness();await h.open();await h.subscribe([A]);h.model.hold=m=>m.params.expression?.includes('Array.isArray(window.__ag_watched_cascade_ids)');const pending=h.entry().syncMetricsForSession(true);await flush();
 h.model.kind='non_host';h.socket.event('Page.frameNavigated',{frame:{id:'main',url:'http://localhost:3000/preview'}});await flush();h.model.hold=null;for(const done of h.model.held)done();await pending;
 assert.equal(h.api.attachedTargets.has('p'),false);
});
test('v543 provisional empty DOM discovery keeps polling until initialized explicit runtime subscription',async()=>{
 const h=harness();h.model.explicit=false;await h.open();const count=()=>h.sent.filter(m=>m.params.expression?.includes('Array.isArray(window.__ag_watched_cascade_ids)')).length;const initial=count();
 h.model.ids=[A];h.model.sig=A;await h.entry().syncMetricsForSession();assert.equal(count(),initial+1);assert.equal(h.model.rendered.length,1);
 await h.entry().syncMetricsForSession();assert.equal(count(),initial+2);assert.equal(h.model.rendered.length,1);
 h.model.explicit=true;await h.entry().syncMetricsForSession();const confirmed=count();await h.entry().syncMetricsForSession();assert.equal(count(),confirmed);
});
