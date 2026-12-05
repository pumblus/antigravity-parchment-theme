import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
const source = fs.readFileSync(new URL('../install.mjs', import.meta.url), 'utf8');
const raw = fs.readFileSync(new URL('../core/i18n.json', import.meta.url), 'utf8');
const dict = JSON.parse(raw);
const addedKeys = ["Your plan", "You are subscribed to the best Google AI plan.", "Authenticated via Enterprise Gateway", "Managed by Enterprise Gateway", "Invite a Friend", "Select your license", "Your quota for this model is running low.", "Validation timed out.", "Pin / Unpin Conversation", "No conversations found", "Toggle Word Wrap", "Enter always submits. This adds a second shortcut.", "Ask a quick question without interrupting the main conversation.", "Install or enable the Google Drive plugin in Customizations to search files with @drive: or paste Drive links", "Enter the configuration values this MCP server needs. Saving restarts the server with them.", "Set up authentication", "Go to Accounts", "View MCP servers", "Search Google Drive", "Upload Files", "Last 7 days", "Show Details", "Remove from Recent", "Open on phone", "Pick up this remote conversation on your phone or in any browser. Scan the QR code or open the link below.", "Runs remotely", "Current workspace", "Run in your current workspace", "Resume it to open a new terminal. Anything that was running in this one has stopped.", "Resume it to load this file.", "See more results", "Loading apps...", "Getting scripts...", "Switch Roles", "Main Agent", "Complete verification", "Log back in", "Why are you opting out of auto-triggered Best-of-N?", "Too many surveys", "The current trigger rate is too high.", "Prompt too simple", "This prompt is straightforward and does not need alternative comparisons.", "In a rush", "I prefer an immediate single response to prioritize productivity right now.", "(Optional) Tell us more or type your reason...", "Don't show this for 2 days", "Please list the steps to reproduce the issue", "Send feedback as", "Type absolute path or navigate folders...", "What should the agent do on each run? For example: summarize new bugs assigned to me and anything that changed overnight."];
test('v543 dictionary retains all 50 UI labels (migrated to 2.35.1 Sentence case)', () => {
  assert.equal(Object.keys(dict).length,2764);
  for(const key of addedKeys) assert.equal(typeof dict[key],'string',key);
});
test('v543 dictionary has no duplicate keys or case/curly-apostrophe aliases', () => {
  const keys = [...raw.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map(m=>JSON.parse(m[1]));
  assert.equal(keys.length,2764);
  assert.equal(new Set(keys).size,keys.length);
  assert.equal(new Set(keys.map(k=>k.toLowerCase().replace(/[‘’]/g,"'"))).size,keys.length);
});
test('v543 new labels retain configuration restart, low quota and remote scope meanings', () => {
  assert.match(dict['Enter the configuration values this MCP server needs. Saving restarts the server with them.'], /保存后.*新配置.*重启/);
  assert.match(dict['Your quota for this model is running low.'], /该模型.*配额.*即将耗尽/);
  assert.equal(dict['Runs remotely'],'远程运行');
  assert.match(dict['Ask a quick question without interrupting the main conversation.'], /不打断主对话/);
  assert.match(dict['Resume it to open a new terminal. Anything that was running in this one has stopped.'], /新终端.*原终端.*已停止/);
});
function evaluateDiagnostic({extCliPills=[], nativePerfSections=[], ctxPopoverExtReady=true, host=true}={}) {
  const start = source.indexOf('async function inspectLiveWindow(');
  const expression = source.slice(start).match(/expression: `([\s\S]*?)`,\s*returnByValue/)[1];
  const document = {
    querySelectorAll(selector) {
      if (selector === '[data-ag-ext-cli-pill="1"]') return extCliPills;
      if (selector === '[data-ag-native-ctx-ext="1"]') return nativePerfSections;
      throw new Error('Unexpected selector: ' + selector);
    },
    querySelector() { return null; },
    getElementById() { return null; },
    documentElement: {getAttribute() {return null;}}
  };
  return vm.runInNewContext(expression,{document,window:{__ag_ctx_popover_ext_ready:ctxPopoverExtReady,location:{protocol:host?'vscode-file:':'https:'}}});
}
test('v543 diagnostics report native popover extension readiness and active external CLI pills', () => {
  const result=evaluateDiagnostic({extCliPills:[{textContent:'Codex'}],nativePerfSections:[{}],ctxPopoverExtReady:true});
  assert.equal(result.ctxPopoverExtReady,true); assert.equal(result.nativePerfMounted,true); assert.equal(result.extCliPillCount,1); assert.equal(result.extCliText,'Codex');
});
test('v543 diagnostics report idle zero-footprint external CLI state without failing host detection', () => {
  const result=evaluateDiagnostic({extCliPills:[],nativePerfSections:[],ctxPopoverExtReady:true});
  assert.equal(result.ctxPopoverExtReady,true); assert.equal(result.nativePerfMounted,false); assert.equal(result.extCliPillCount,0); assert.equal(result.extCliText,null);
});
test('v543 diagnostics report disabled extension state and retain nonhost classification', () => {
  const result=evaluateDiagnostic({ctxPopoverExtReady:false,host:false});
  assert.equal(result.ctxPopoverExtReady,false); assert.equal(result.extCliPillCount,0); assert.equal(result.extCliText,null); assert.equal(result.__isHost,false);
});
test('v543 installer records fusion version and never restores sync-user', () => {
  assert.match(source,/const PATCH_VERSION = '6\.1\.7-eric\.3';/);
  assert.doesNotMatch(source,/hasFlag\(['"]--sync-user/);
});
