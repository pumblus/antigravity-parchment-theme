import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const runtime=fs.readFileSync(new URL('../core/runtime.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../core/theme.css',import.meta.url),'utf8');
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',C='33333333-3333-4333-8333-333333333333';
let browser;
after(async()=>browser?.close());
const box=(width=760)=>`<div id="antigravity.agentSidePanelInputBox" style="width:${width}px"><div class="agy-composer-footer"><div class="left"><button data-testid="model-selector-trigger">Model</button></div><div><button data-testid="context-usage-indicator">ctx</button><button data-testid="send-button">Send</button></div></div></div>`;
const pane=(name,id,width=760)=>`<section data-pane-id="${name}" data-testid="conversation-view" data-cascade-id="${id}">${box(width)}</section>`;
async function fixture(t,html,route='/c/'+A){
  const {chromium}=createRequire(import.meta.url)('playwright');browser ||= await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1800,height:1200}});t.after(()=>page.close());
  await page.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:`<html><head><style>.agy-composer-footer{display:flex;width:100%;align-items:center;justify-content:space-between}.left{display:flex;align-items:center;min-width:0}button{white-space:nowrap}section{margin-bottom:20px}</style></head><body>${html}</body></html>`}));
  await page.goto('http://fixture.invalid'+route);
  await page.evaluate(()=>{
    window.__APP_CONFIG__={productName:'antigravity'};
    window.requests=[];
    window.__agRequestMetrics=x=>window.requests.push(x);
    window.__openPopover=()=>{
      document.getElementById('test-ctx-portal')?.remove();
      const d=document.createElement('div');
      d.id='test-ctx-portal';
      d.innerHTML='<div data-popover-popup="" role="dialog"><div class="overflow-y-auto max-h-96"><div data-testid="context-usage-panel">Context Window</div></div></div>';
      document.body.appendChild(d);
    };
  });
  const inject=(extra={})=>page.evaluate(runtime.replace('__AG_BOOT_PAYLOAD__',()=>JSON.stringify({version:'v543-test',platform:'darwin',cssText:css,modules:{metrics:true,quota:false,externalCliStatus:true,deadlockHealer:false,coldBootHealer:false,zoomShortcuts:false},i18nDict:{Cancel:'取消',Running:'运行中'},...extra})));
  const render=(cascadeId,tps,hasData=true)=>page.evaluate(payload=>window.__ag_render_metrics?.(payload),{cascadeId,hasData,perf:{tps,ttftSec:0.8,totalSec:2.4,cachePct:85,sessionCachePct:82}});
  const check=()=>page.evaluate(()=>window.__ag_check_route_fn?.());
  return {page,inject,render,check};
}
const perfSec='[data-ag-native-ctx-ext="1"]';
test('v543 runtime two panes subscribe separately and route native popover perf by clicked pane indicator',async t=>{
 const {page,inject,render}=await fixture(t,pane('one',A)+pane('two',B),'/c/'+A+'+'+B+'?focused='+B);await inject();
 assert.deepEqual(await page.evaluate(()=>window.__ag_watched_cascade_ids),[A,B]);
 assert.equal(await render(A,111.1),true);assert.equal(await render(B,222.2),true);
 assert.equal(await page.locator('#ag-live-metrics-pill, .ag-live-metrics-pill').count(),0);
 await page.locator('[data-pane-id="one"] [data-testid="context-usage-indicator"]').click();
 await page.evaluate(()=>window.__openPopover());
 await page.waitForSelector(perfSec);
 assert.equal(await page.locator(perfSec).getAttribute('data-ag-cascade-id'),A);
 assert.match(await page.locator(perfSec).textContent(),/111\.1 tok\/s/);
 const font=await page.locator(perfSec).evaluate(el=>getComputedStyle(el).fontFamily);
 assert.match(font,/Anthropic Sans/);
 await page.locator('[data-pane-id="two"] [data-testid="context-usage-indicator"]').click();
 await page.evaluate(()=>window.__openPopover());
 await page.waitForFunction((id)=>document.querySelector('[data-ag-native-ctx-ext="1"]')?.getAttribute('data-ag-cascade-id')===id,B);
 assert.match(await page.locator(perfSec).textContent(),/222\.2 tok\/s/);
});
test('v543 runtime auxiliary pane scope supports btw/subagent but never borrows another pane or user data',async t=>{
 const aux=(name,id,kind)=>`<section data-pane-id="${name}"><div data-active-tab-id="${kind}__${id}"></div><div data-testid="side-question-tab-content"><div data-testid="${kind==='subagent_convo'?'subagent':'side-question'}-tab-conversation" data-cascade-id="${id}"></div>${box()}</div></section>`;
 const orphan=`<div data-testid="side-question-tab-content"><div class="prose" data-cascade-id="${B}">user data</div>${box()}</div>`;
 const {page,inject,render}=await fixture(t,pane('main',A)+aux('btw',B,'side_question')+aux('sub',C,'subagent_convo')+orphan);await inject();
 assert.deepEqual(await page.evaluate(()=>window.__ag_watched_cascade_ids),[A,B,C]);
 assert.equal(await render(A,10),true);assert.equal(await render(B,20),true);assert.equal(await render(C,30),true);
 await page.locator('[data-pane-id="btw"] [data-testid="context-usage-indicator"]').click();
 await page.evaluate(()=>window.__openPopover());
 await page.waitForSelector(perfSec);
 assert.equal(await page.locator(perfSec).getAttribute('data-ag-cascade-id'),B);
 assert.match(await page.locator(perfSec).textContent(),/20\.0 tok\/s/);
});
test('v543 runtime rejects stale route/pane payload and invalid aux strip identity, clears cache on departure',async t=>{
 const {page,inject,render,check}=await fixture(t,pane('one',A));await inject();assert.equal(await render(A,50),true);
 await page.evaluate(id=>history.pushState({},'', '/c/'+id),B);assert.equal(await render(A,60),false);
 await page.locator('[data-pane-id="one"]').evaluate((el,id)=>el.setAttribute('data-cascade-id',id),B);await check();assert.equal(await render(B,70),true);
 assert.equal(await page.evaluate(id=>Object.hasOwn(window.__ag_metrics_by_id,id),A),false);
});
test('v543 runtime aux tab switches wait for matching conversation and ignore hidden composers',async t=>{
 const html=`<section data-pane-id="aux"><div data-active-tab-id="side_question__${B}"></div><div data-testid="side-question-tab-content"><div data-testid="side-question-tab-conversation" data-cascade-id="${C}"></div>${box()}</div></section><section hidden>${pane('hidden',C)}</section>`;
 const {page,inject,check,render}=await fixture(t,pane('main',A)+html,'/c/'+A+'?tab=side_question__'+B);await inject();assert.deepEqual(await page.evaluate(()=>window.__ag_watched_cascade_ids),[A]);assert.equal(await render(C,15),false);
 await page.locator('[data-testid="side-question-tab-conversation"]').evaluate((el,id)=>el.setAttribute('data-cascade-id',id),B);await check();assert.deepEqual(await page.evaluate(()=>window.__ag_watched_cascade_ids),[A,B]);assert.equal(await render(B,25),true);
});
test('v543 runtime repeated same-version reinjection/disable cancels stale callbacks and cleans popover section',async t=>{
 const {page,inject,render}=await fixture(t,pane('one',A)+pane('two',B),'/c/'+A+'+'+B);await inject();await render(A,40);await render(B,80);
 await page.evaluate(()=>{window.oldRender=window.__ag_render_metrics;window.__openPopover();});
 await page.waitForSelector(perfSec);
 for(let i=0;i<3;i++){await inject();assert.equal(await page.locator(perfSec).count(),1);}
 assert.equal(await page.evaluate(id=>window.oldRender({cascadeId:id,hasData:true,perf:{tps:99}}),A),false);
 await inject({enabled:false});await page.waitForTimeout(100);
 assert.equal(await page.locator(perfSec).count(),0);assert.equal(await page.evaluate(()=>window.__ag_render_metrics),null);assert.equal(await page.evaluate(()=>window.requests.at(-1)),'[]');
});
test('v543 runtime cap12 keeps subscription signature aligned and rejects thirteen-plus panes',async t=>{
 const ids=Array.from({length:13},(_,i)=>`${String(i+1).padStart(8,'0')}-1111-4111-8111-111111111111`);
 const {page,inject,render}=await fixture(t,ids.map((id,i)=>pane('p'+i,id)).join(''),'/c/'+ids.join('+'));await inject();
 assert.deepEqual(await page.evaluate(()=>window.__ag_watched_cascade_ids),ids.slice(0,12));assert.equal(await page.evaluate(()=>window.__ag_watched_cascade_sig),ids.slice(0,12).join(','));assert.equal(await render(ids[12],1),false);assert.equal(await render(ids[11],2),true);
});
test('v543 runtime new dynamic translations are literal and user history titles remain untouched',async t=>{
 const {page,inject}=await fixture(t,`<span id="effort">GPT-5.4 (Minimal)</span><span id="plan">Your Plan: Pro $&</span><span id="credits">Available AI Credits: 123</span><span id="exit">Exited with code -1.</span><span id="summary">Build · Exited with code 2</span><div data-testid="conversation-row-history"><span class="truncate">Running</span></div><div class="prose">Available AI Credits: 123</div>`,'/');await inject({modules:{metrics:false}});
 assert.equal(await page.locator('#effort').textContent(),'GPT-5.4 (最低)');assert.equal(await page.locator('#plan').textContent(),'当前套餐：Pro $&');assert.equal(await page.locator('#credits').textContent(),'可用 AI 点数：123');assert.equal(await page.locator('#exit').textContent(),'已退出，退出码 -1。');assert.equal(await page.locator('#summary').textContent(),'Build · 退出码 2');assert.equal(await page.locator('.truncate').textContent(),'Running');assert.equal(await page.locator('.prose').textContent(),'Available AI Credits: 123');
});
