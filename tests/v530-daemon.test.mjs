import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
const source = fs.readFileSync(new URL('../core/daemon.mjs', import.meta.url), 'utf8');
const parent = '11111111-1111-4111-8111-111111111111';
const child = '22222222-2222-4222-8222-222222222222';
const grand = '33333333-3333-4333-8333-333333333333';
const varint = n => { const a=[]; do {let b=n%128;n=Math.floor(n/128);a.push(b|(n?128:0));}while(n);return Buffer.from(a); };
const field = (n,v) => typeof v==='number' ? Buffer.concat([varint(n*8),varint(v)]) : Buffer.concat([varint(n*8+2),varint(v.length),v]);
const proto = (...pairs) => Buffer.concat(pairs.map(([n,v])=>field(n,v)));
function generation(out=100, wait=1, stream=1, maxCtx=1000000) {
 return proto([1,proto([4,proto([2,1000],[3,out],[5,2000],[9,20],[10,out-20])],[9,proto([10,proto([4,maxCtx])])],[11,proto([1,wait])],[12,proto([1,stream])])]);
}
async function harness(t, config={}) {
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ag-v530-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 fs.mkdirSync(path.join(tmp,'core'));fs.mkdirSync(path.join(tmp,'user'));const dir=path.join(tmp,'conversations');fs.mkdirSync(dir);
 fs.writeFileSync(path.join(tmp,'core/runtime.js'),'(function(boot){globalThis.__testBoot=boot;})(__AG_BOOT_PAYLOAD__);');fs.writeFileSync(path.join(tmp,'core/theme.css'),'');fs.writeFileSync(path.join(tmp,'core/i18n.json'),'{}');fs.writeFileSync(path.join(tmp,'user/config.json'),JSON.stringify(config));
 const calls=[]; const fail=()=>{throw Error('Host effects forbidden');};
 const safeFs={};for(const name of ['statSync','existsSync','readFileSync','readdirSync']) safeFs[name]=(...args)=>{
  const p=String(args[0]);if(!p.startsWith(tmp+path.sep)&&p!==tmp){ if(name==='existsSync')return false;if(name==='statSync'&&args[1]?.throwIfNoEntry===false)return undefined;throw Error('Outside fixture: '+p); }return fs[name](...args);
 };
 class ReadonlyDb {constructor(p,opts){assert.ok(p.startsWith(dir+path.sep));assert.equal(opts.readOnly,true);calls.push(p);return new DatabaseSync(p,opts);}}
 const http={get(_opts,cb){const events={};queueMicrotask(()=>events.error?.(Error('stub offline')));return {on(k,f){events[k]=f;return this;},destroy(){}};}};
 const context=vm.createContext({fs:safeFs,path,os:{homedir:()=>tmp,tmpdir:()=>tmp},http,crypto,TextDecoder,Uint8Array,Buffer,performance,DB:ReadonlyDb,spawnSync:fail,WebSocket:class {constructor(){fail();}},console:{log(){},warn(){},error(){}},process:{argv:['node','fixture','--once'],platform:'darwin',env:{},pid:42,kill:fail,on:fail,exit:n=>{assert.equal(n,0);}},setInterval:fail,setTimeout:fail,clearTimeout:fail});
 let code=source.replace(/^#!.*\n/,'').replace(/^import .*;\n/gm,'').replace("fileURLToPath(import.meta.url)",JSON.stringify(path.join(tmp,'core/daemon.mjs'))).replace("await import('node:sqlite').catch(() => null)",'({DatabaseSync: DB})');
 code+='\nreturn {getBundle:()=>cachedInjectScript,parseConversationMetrics,activeConfig,getActiveConfig:()=>activeConfig,metricsConfigEpoch,metricsCache,incrementalMetricsMap,rebuildBundleIfNeeded};';
 const api=await vm.runInContext('(async()=>{'+code+'})()',context);
 const makeDb=(id,data=generation(),parentId='',rootId='')=>{const p=path.join(dir,id+'.db');const db=new DatabaseSync(p);db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER,step_type INTEGER); CREATE TABLE trajectory_metadata_blob(data BLOB);');db.prepare('INSERT INTO gen_metadata VALUES(0,?)').run(data);db.exec('INSERT INTO steps VALUES(0,14),(1,15)');db.prepare('INSERT INTO trajectory_metadata_blob VALUES(?)').run(proto([5,Buffer.from(parentId)],[6,Buffer.from(rootId)]));db.close();return p;};
 return {api,context,dir,tmp,calls,makeDb};
}
test('v530 actual top-level cold startup supports custom context limits without TDZ or host effects',async t=>{
 for(const cfg of [{contextLimit:500000},{contextLimitOverride:1000000},{contextLimit:Infinity},{}]){const h=await harness(t,cfg);assert.equal(h.api.activeConfig.modules.theme,true);assert.equal(h.calls.length,0);}
 assert.doesNotMatch(source,/ensureZhTitlePatch|probeZhTitle|resolveWorkingPython|antigravity-zh-title-patch\.py|spawnSync|execSync|\bshell\s*:\s*true|['"]Page\.reload['"]/);
});
test('v530 explicit origins still strictly override defaults',async t=>{for(const allowedOrigins of [[],['plugin://swarm--mine']]){const h=await harness(t,{allowedOrigins});assert.deepEqual(Array.from(h.api.activeConfig.allowedOrigins),allowedOrigins);}});
test('v530 temporary SQLite parses scalar perf metrics, stream ratio, incremental rows and deletes',async t=>{
 const h=await harness(t,{metricsMode:'full'});const p=h.makeDb(parent);let n=0;const run=()=>h.api.parseConversationMetrics(parent,h.dir,{dbPath:p,sig:'s'+(++n)});
 let result=run();assert.equal(result.hasData,true);assert.equal(result.perf.tps,100);assert.equal(result.perf.ttftSec,1);assert.equal(result.perf.totalSec,2);assert.equal(result.perf.calls,1);
 const db=new DatabaseSync(p);t.after(()=>db.close());db.prepare('UPDATE gen_metadata SET data=?').run(generation(100,99,1));result=run();assert.equal(result.perf.tps,1);assert.equal(result.perf.useStream,false);assert.equal(result.perf.calls,1);
 db.prepare('UPDATE gen_metadata SET data=?').run(generation(200,1,2));result=run();assert.equal(result.perf.calls,1);
 db.prepare('INSERT INTO gen_metadata VALUES(1,?)').run(generation(50));result=run();assert.equal(result.perf.calls,2);
 db.exec('DELETE FROM gen_metadata WHERE idx=1');result=run();assert.equal(result.perf.calls,1);
});
test('v530 config hot reload invalidates rendered payload cache and preserves updated config',async t=>{
 const h=await harness(t,{metricsMode:'full'});h.makeDb(parent);const old=h.api.parseConversationMetrics(parent,h.dir);assert.equal(old.hasData,true);assert.ok(h.api.metricsCache.size>0);
 const cfg=path.join(h.tmp,'user/config.json');fs.writeFileSync(cfg,JSON.stringify({metricsMode:'full',contextLimitOverride:500000}));const future=new Date(Date.now()+5000);fs.utimesSync(cfg,future,future);
 assert.equal(h.api.rebuildBundleIfNeeded(),true);assert.equal(h.api.metricsCache.size,0);assert.equal(h.api.getActiveConfig().contextLimitOverride,500000);const next=h.api.parseConversationMetrics(parent,h.dir);assert.equal(next.hasData,true);
});
test('v530 emitted bundle preserves explicit exclusion provenance without injecting browser defaults',async t=>{
 for(const selectors of [{},{excludeI18n:'.private'},{excludeI18n:'.prose'},{excludeI18n:'[data-markdown-root]'},{excludeI18n:'.monaco-editor, .private'},{excludeI18n:''}]){
  const h=await harness(t,{selectors});const browser=vm.createContext({});vm.runInContext(h.api.getBundle(),browser);
  assert.equal(browser.__testBoot.selectors.excludeI18n,selectors.excludeI18n);
  assert.equal(Object.hasOwn(browser.__testBoot.selectors,'excludeI18n'),Object.hasOwn(selectors,'excludeI18n'));
 }
 // All protections formerly appended by the daemon remain immutable runtime defaults.
 const runtime=fs.readFileSync(new URL('../core/runtime.js',import.meta.url),'utf8');
 const defaults=runtime.slice(runtime.indexOf('const DEFAULT_EXCLUDE_I18N'),runtime.indexOf('const SELECTORS'));
 for(const selector of ['.monaco-editor','.monaco-diff-editor','.xterm','[data-markdown-root]','[data-testid="user-message-content"]','.agy-user-bubble','[class*="onyx-key"]'])assert.ok(defaults.includes(selector),selector);
 assert.match(runtime,/splitTopLevelSelectors\(DEFAULT_EXCLUDE_I18N\)/);
});
test('translation review macOS trash defaults preserve exact personal overrides', async t => {
 const h=await harness(t);
 fs.writeFileSync(path.join(h.tmp,'core/i18n.json'),JSON.stringify({Trash:'废纸篓','Move to Trash':'移到废纸篓'}));
 const stamp=new Date(Date.now()+7000);fs.utimesSync(path.join(h.tmp,'core/i18n.json'),stamp,stamp);
 assert.equal(h.api.rebuildBundleIfNeeded(),true);
 const browser=vm.createContext({});vm.runInContext(h.api.getBundle(),browser);
 assert.equal(browser.__testBoot.platform,'darwin');
 assert.equal(browser.__testBoot.i18nDict.Trash,'废纸篓');
 assert.equal(browser.__testBoot.i18nDict['Move to Trash'],'移到废纸篓');
 fs.writeFileSync(path.join(h.tmp,'user/i18n.override.json'),JSON.stringify({exact:{Trash:'我的自定义名称'}}));
 assert.equal(h.api.rebuildBundleIfNeeded(),true);vm.runInContext(h.api.getBundle(),browser);
 assert.equal(browser.__testBoot.i18nDict.Trash,'我的自定义名称');
});
