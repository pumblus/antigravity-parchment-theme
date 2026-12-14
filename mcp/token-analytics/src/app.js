import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables
} from '@modelcontextprotocol/ext-apps';

const APP_INFO = { name: 'antigravity-token-analytics', version: '6.3.16-eric.2' };

const TA_SCENARIO_META = {
  tools: {
    label: '工具执行轮次',
    labelEn: 'Tool Execution',
    desc: '触发读/写/终端/检索工具的推理轮次',
    descEn: 'Turns invoking read/write/terminal/search tools',
    color: 'var(--ta-c1)'
  },
  subagent: {
    label: '子 Agent',
    labelEn: 'Subagents',
    desc: 'research / self / browser 等独立子轨迹',
    descEn: 'Isolated trajectories (research / self / browser, etc.)',
    color: 'var(--ta-c2)'
  },
  chat: {
    label: '纯对话与回复',
    labelEn: 'Direct Chat',
    desc: '无工具调用的直接问答与总结输出',
    descEn: 'Direct Q&A and synthesis without tool calls',
    color: 'var(--ta-c3)'
  },
  planning: {
    label: '规划与编排',
    labelEn: 'Planning & Orchestration',
    desc: 'Orchestrator / Plan 架构规划轮次',
    descEn: 'Orchestrator & step-by-step architecture planning',
    color: 'var(--ta-c4)'
  },
  memory: {
    label: '记忆与上下文压缩',
    labelEn: 'Memory & Compaction',
    desc: 'MEMORY.md 读写与上下文压缩检查点',
    descEn: 'MEMORY.md operations and context compaction checkpoints',
    color: 'var(--ta-c5)'
  },
  internal: {
    label: 'CLI / 重试与内部',
    labelEn: 'CLI / Retries & Internal',
    desc: 'CLI 会话与无步关联重试/中止调用',
    descEn: 'Headless CLI sessions and unlinked retries/aborts',
    color: 'var(--ta-c6)'
  }
};

const VALID_RANGES = new Set([1, 7, 30, 90, 365]);

const uiState = {
  lang: 'zh',
  userOverrodeLang: false,
  channel: 'stable',
  scope: 'all',
  metric: 'weighted',
  rangeDays: 30,
  dailyMode: 'heatmap',
  modelGroup: 'model',
  explorerMode: 'sessions',
  selectedDates: new Set(),
  selectedProject: 'ALL',
  selectedModel: null,
  selectedScenario: null,
  search: '',
  sort: 'metric',
  onlyLowCache: false,
  expandedIds: new Set()
};

const dataState = {
  connected: false,
  loading: false,
  error: null,
  fetchedAt: 0,
  payload: null,
  summary: null,
  extCli: { activeCount: 0, workers: [], sig: 'empty' },
  userPricingEntries: [],
  pricingMemo: new Map()
};

const hmDayByDate = new Map();
let cachedBaseVm = { key: '', payloadRef: null, vm: null };
let searchDebounceTimer = null;
let extCliPollTimer = null;
let initialFetchStarted = false;
let lastFetchedChannel = '';

let hmTooltipVisible = false;
let activeHmCell = null;
let cursorTipVisible = false;
let activeCursorAnchor = null;
let cursorTipW = 240;
let cursorTipH = 90;
let lastCursorX = 0;
let lastCursorY = 0;

function isEn() {
  return uiState.lang === 'en';
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function taGetScenarioLabel(key) {
  const m = TA_SCENARIO_META[key];
  return m ? (isEn() ? m.labelEn : m.label) : key;
}

function taGetScenarioDesc(key) {
  const m = TA_SCENARIO_META[key];
  return m ? (isEn() ? m.descEn : m.desc) : '';
}

function taFormatCompact(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e8) return `${Math.round(n / 1e6)}M`;
  if (n >= 1e6) return `${Number((n / 1e6).toFixed(1))}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return `${Math.round(n)}`;
}

function taGetMetricVal(obj, metric = 'weighted') {
  if (!obj) return 0;
  if (metric === 'calls') return obj.calls || 0;
  if (metric === 'total') return obj.total ?? ((obj.inTok || 0) + (obj.cacheRead || 0) + (obj.outTok || 0));
  if (metric === 'billable') return obj.billable ?? ((obj.inTok || 0) + (obj.outTok || 0));
  return obj.weighted ?? Math.round((obj.inTok || 0) + 0.1 * (obj.cacheRead || 0) + 6 * (obj.outTok || 0));
}

function taFormatMetricVal(obj, metric = 'weighted') {
  const val = taGetMetricVal(obj, metric);
  if (metric === 'calls') return isEn() ? val.toLocaleString('en-US') : `${val.toLocaleString('en-US')} 次`;
  return taFormatCompact(val);
}

function taCalcCacheRate(obj) {
  const inp = (obj?.inTok || 0) + (obj?.cacheRead || 0);
  return inp > 0 ? obj.cacheRead / inp : null;
}

function taLocalDateStr(tsSec) {
  const d = new Date(tsSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function taCalcDateRangeBounds(rangeDays, nowSec) {
  if (!rangeDays || rangeDays >= 365) return null;
  const effectiveSec = Math.max(Number(nowSec) || 0, Math.floor(Date.now() / 1000));
  const end = new Date(effectiveSec * 1000);
  end.setHours(0, 0, 0, 0);
  const start = new Date(end.getTime() - (rangeDays - 1) * 86400000);
  return {
    minDate: taLocalDateStr(Math.floor(start.getTime() / 1000)),
    maxDate: taLocalDateStr(Math.floor(end.getTime() / 1000))
  };
}

function taIsDateInRange(dateStr, rangeDays, nowSec, precomputedBounds = undefined) {
  if (!rangeDays || rangeDays >= 365) return true;
  if (!dateStr) return false;
  const bounds = precomputedBounds !== undefined ? precomputedBounds : taCalcDateRangeBounds(rangeDays, nowSec);
  if (!bounds) return true;
  return dateStr >= bounds.minDate && dateStr <= bounds.maxDate;
}

function parseUserPricingEntries(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const out = [];
  for (const [k, v] of Object.entries(raw)) {
    const keyNorm = String(k || '').trim().toLowerCase();
    if (!keyNorm || !v) continue;
    const inR = Number(Array.isArray(v) ? v[0] : v.in ?? v.input);
    const cacheR = Number(Array.isArray(v) ? v[1] : v.cache ?? v.cacheRead);
    const outR = Number(Array.isArray(v) ? v[2] : v.out ?? v.output);
    if (Number.isFinite(inR) && Number.isFinite(outR)) {
      out.push({
        keyNorm,
        rate: {
          in: Math.max(0, inR),
          cache: Number.isFinite(cacheR) ? Math.max(0, cacheR) : Math.max(0, inR * 0.1),
          out: Math.max(0, outR),
          approx: Boolean(v.approx),
          custom: true
        }
      });
    }
  }
  return out;
}

function taResolveModelPricing(modelName, poolName) {
  const mRaw = String(modelName || '').trim();
  const pRaw = String(poolName || '').trim();
  const memoKey = `${mRaw}\t${pRaw}`;
  const hit = dataState.pricingMemo.get(memoKey);
  if (hit) return hit;

  const s = mRaw.toLowerCase();
  for (const entry of dataState.userPricingEntries) {
    if (s === entry.keyNorm || s.includes(entry.keyNorm)) {
      dataState.pricingMemo.set(memoKey, entry.rate);
      return entry.rate;
    }
  }

  let rate;
  if (s.includes('opus 5') || s.includes('opus-5')) rate = { in: 4.0, cache: 0.2, out: 20.0, approx: false };
  else if (s.includes('opus')) rate = { in: 5.0, cache: 0.5, out: 25.0, approx: false };
  else if (s.includes('sonnet 5') || s.includes('sonnet-5')) rate = { in: 2.0, cache: 0.1, out: 10.0, approx: false };
  else if (s.includes('sonnet')) rate = { in: 3.0, cache: 0.3, out: 15.0, approx: false };
  else if (s.includes('haiku 5') || s.includes('haiku-5')) rate = { in: 0.1, cache: 0.01, out: 0.5, approx: false };
  else if (s.includes('haiku')) rate = { in: 1.0, cache: 0.1, out: 5.0, approx: false };
  else if (s.includes('gpt-oss 120b') || s.includes('gpt-oss-120b')) rate = { in: 0.15, cache: 0.04, out: 0.6, approx: false };
  else if (s.includes('gpt-oss 20b') || s.includes('gpt-oss-20b') || s.includes('gpt-oss')) rate = { in: 0.075, cache: 0.02, out: 0.3, approx: false };
  else {
    // Gemini 4 published standard rates (USD per 1M tokens, effective 2026-12-01).
    const orchestrated = s.includes('orchestrator');
    if (s.includes('hydrogen')) rate = { in: 1.5, cache: 0.075, out: 7.5, approx: orchestrated };
    else if (s.includes('carbon') || s.includes('argon')) rate = { in: 4.0, cache: 0.2, out: 20.0, approx: orchestrated };
    else if (s.includes('neon')) rate = { in: 3.0, cache: 0.15, out: 15.0, approx: orchestrated };
    else if (s.includes('3.8 flash') || s.includes('3.8-flash')) rate = { in: 0.75, cache: 0.075, out: 3.75, approx: false };
    else if (s.includes('3.7 flash') || s.includes('3.7-flash') || s.includes('3.6 flash')) rate = { in: 0.75, cache: 0.075, out: 3.75, approx: true };
    else if (s.includes('flash lite') || s.includes('flash-lite')) rate = { in: 0.3, cache: 0.03, out: 2.5, approx: false };
    else if (s.includes('flash')) rate = { in: 0.3, cache: 0.03, out: 2.5, approx: false };
    else if (s.includes('2.5 pro') || s.includes('2.5-pro')) rate = { in: 1.25, cache: 0.125, out: 10.0, approx: false };
    else if (s.includes('3 pro') || s.includes('3.1 pro') || s.includes('3-pro') || s.includes('3.1-pro')) rate = { in: 2.0, cache: 0.2, out: 12.0, approx: false };
    else if (orchestrated || s.includes('gemini 4') || s.includes('gemini-4')) {
      rate = { in: 2.0, cache: 0.2, out: 12.0, approx: true };
    } else if (pRaw === 'Claude') {
      rate = { in: 2.0, cache: 0.1, out: 10.0, approx: true };
    } else {
      rate = { in: 2.0, cache: 0.2, out: 12.0, approx: true };
    }
  }

  dataState.pricingMemo.set(memoKey, rate);
  return rate;
}

function taEstimateFactCost(f) {
  if (f && f._cost) return f._cost;
  const rate = taResolveModelPricing(f?.model, f?.pool);
  const inCostUsd = ((f?.inTok || 0) / 1e6) * rate.in;
  const cacheCostUsd = ((f?.cacheRead || 0) / 1e6) * rate.cache;
  const outCostUsd = ((f?.outTok || 0) / 1e6) * rate.out;
  const costObj = {
    inCostUsd,
    cacheCostUsd,
    outCostUsd,
    costUsd: inCostUsd + cacheCostUsd + outCostUsd,
    approx: Boolean(rate.approx)
  };
  if (f && typeof f === 'object') f._cost = costObj;
  return costObj;
}

function taFormatUsd(usd, { mode = 'cell' } = {}) {
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) {
    return mode === 'cell' ? '$0' : '$0.00';
  }
  if (usd < 0.01) return '<$0.01';
  if (mode === 'exact') {
    return `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (mode === 'pill') {
    if (usd >= 10000) return `$${(usd / 1000).toFixed(1)}k`;
    if (usd >= 1000) return `$${Math.round(usd).toLocaleString('en-US')}`;
    if (usd >= 100) return `$${Math.round(usd)}`;
    if (usd >= 10) return `$${usd.toFixed(1)}`;
    return `$${usd.toFixed(2)}`;
  }
  if (usd >= 1000) return `$${(usd / 1000).toFixed(usd >= 10000 ? 1 : 2).replace(/\.0+$/, '')}k`;
  if (usd >= 100) return `$${Math.round(usd)}`;
  if (usd >= 10) return `$${usd.toFixed(1)}`;
  return `$${usd.toFixed(2)}`;
}

function taMakeEmptyTotals() {
  return {
    calls: 0,
    inTok: 0,
    cacheRead: 0,
    outTok: 0,
    thinkTok: 0,
    respTok: 0,
    total: 0,
    weighted: 0,
    billable: 0,
    inCostUsd: 0,
    cacheCostUsd: 0,
    outCostUsd: 0,
    costUsd: 0,
    hasApproxCost: false
  };
}

function taAddTotals(acc, f) {
  acc.calls += f.calls || 0;
  acc.inTok += f.inTok || 0;
  acc.cacheRead += f.cacheRead || 0;
  acc.outTok += f.outTok || 0;
  acc.thinkTok += f.thinkTok || 0;
  acc.respTok += f.respTok || 0;
  acc.total += f.total || 0;
  acc.weighted += f.weighted || 0;
  acc.billable += f.billable || 0;
  const c = f.costUsd !== undefined ? f : taEstimateFactCost(f);
  acc.inCostUsd += c.inCostUsd || 0;
  acc.cacheCostUsd += c.cacheCostUsd || 0;
  acc.outCostUsd += c.outCostUsd || 0;
  acc.costUsd += c.costUsd || 0;
  if (c.approx || c.hasApproxCost) acc.hasApproxCost = true;
}

function topKeyByScore(scoreMap) {
  let bestK = '';
  let bestV = -1;
  for (const [k, v] of scoreMap.entries()) {
    if (v > bestV) {
      bestV = v;
      bestK = k;
    }
  }
  return bestK;
}

function taFilterAndSortSessions(baseSessions, state) {
  if (!Array.isArray(baseSessions) || baseSessions.length === 0) return [];
  const metric = state?.metric || 'weighted';
  const searchKw = String(state?.search || '').trim().toLowerCase();
  const onlyLow = Boolean(state?.onlyLowCache);
  const sortBy = state?.sort || 'metric';
  const filtered =
    !onlyLow && !searchKw
      ? baseSessions.slice()
      : baseSessions.filter((s) => {
          if (onlyLow && !s.lowCacheWarning) return false;
          if (searchKw && !s._searchHay.includes(searchKw)) return false;
          return true;
        });
  return filtered.sort((a, b) => {
    if (sortBy === 'lowCache') return (a.cacheRate ?? 1) - (b.cacheRate ?? 1);
    if (sortBy === 'recent') return (b.lastTs || 0) - (a.lastTs || 0);
    if (sortBy === 'total' || sortBy === 'weighted' || sortBy === 'inTok' || sortBy === 'outTok' || sortBy === 'calls') {
      return b[sortBy] - a[sortBy];
    }
    return taGetMetricVal(b, metric) - taGetMetricVal(a, metric);
  });
}

function taBuildHeatmapGrid(dailyMap, { weeks = 26, nowSec, metric = 'weighted', rangeDays = 30, selectedDate = null, selectedDates = null, rangeBounds = undefined } = {}) {
  const selDateSet =
    selectedDates && typeof selectedDates.has === 'function' && typeof selectedDates.size === 'number'
      ? selectedDates
      : Array.isArray(selectedDates)
        ? new Set(selectedDates)
        : selectedDate
          ? new Set([selectedDate])
          : null;
  const effectiveSec = Math.max(Number(nowSec) || 0, Math.floor(Date.now() / 1000));
  const bounds = rangeBounds !== undefined ? rangeBounds : taCalcDateRangeBounds(rangeDays, effectiveSec);
  const end = new Date(effectiveSec * 1000);
  end.setHours(0, 0, 0, 0);
  const endWeekMonday = new Date(end.getTime() - ((end.getDay() + 6) % 7) * 86400000);
  const startMonday = new Date(endWeekMonday.getTime() - (weeks - 1) * 7 * 86400000);

  const gridDays = [];
  const weekCols = [];
  let curCol = [];
  for (let c = new Date(startMonday); c.getTime() <= end.getTime(); c = new Date(c.getTime() + 86400000)) {
    const date = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`;
    const dow = (c.getDay() + 6) % 7;
    if (dow === 0 && curCol.length > 0) {
      weekCols.push(curCol);
      curCol = [];
    }
    const rec = dailyMap.get(date);
    const dayObj = {
      date,
      month: c.getMonth() + 1,
      calls: rec?.calls || 0,
      inTok: rec?.inTok || 0,
      cacheRead: rec?.cacheRead || 0,
      outTok: rec?.outTok || 0,
      total: rec?.total || 0,
      weighted: rec?.weighted || 0,
      billable: rec?.billable || 0,
      costUsd: rec?.costUsd || 0,
      topProject: rec?.topProject || '',
      inRange: taIsDateInRange(date, rangeDays, effectiveSec, bounds),
      selected: Boolean(selDateSet && selDateSet.has(date)),
      level: 0
    };
    gridDays.push(dayObj);
    curCol.push(dayObj);
  }
  if (curCol.length > 0) {
    while (curCol.length < 7) curCol.push(null);
    weekCols.push(curCol);
  }

  const posVals = gridDays.map((d) => taGetMetricVal(d, metric)).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => (posVals.length ? posVals[Math.min(posVals.length - 1, Math.floor(posVals.length * p))] : 0);
  const [t1, t2, t3] = [q(0.25), q(0.55), q(0.82)];
  for (const d of gridDays) {
    const v = taGetMetricVal(d, metric);
    d.level = v <= 0 ? 0 : v <= t1 ? 1 : v <= t2 ? 2 : v <= t3 ? 3 : 4;
  }

  let streak = 0;
  for (let i = gridDays.length - 1; i >= 0 && gridDays[i].total > 0; i -= 1) streak += 1;
  return { weeks: weekCols, days: gridDays, last14: gridDays.slice(-14), streak };
}

function taGetFactStore(f, conv) {
  const st = f?.store || conv?.store || (conv?.source === 'cli' ? 'cli' : 'app');
  return st === 'cli' ? 'cli' : 'app';
}

function taComputeViewModel(payload, state) {
  const nowSec = Math.max(Number(payload?.nowSec) || 0, Math.floor(Date.now() / 1000));
  const facts = Array.isArray(payload?.facts) ? payload.facts : [];
  const conversations = payload?.conversations || {};
  const activeScope = state.scope === 'app' || state.scope === 'cli' ? state.scope : 'all';
  const selectedDatesSet =
    state.selectedDates &&
    typeof state.selectedDates.has === 'function' &&
    typeof state.selectedDates.size === 'number'
      ? state.selectedDates
      : Array.isArray(state.selectedDates)
        ? new Set(state.selectedDates)
        : state.selectedDate
          ? new Set([state.selectedDate])
          : null;
  const hasSelectedDates = Boolean(selectedDatesSet && selectedDatesSet.size > 0);
  const metric = state.metric || 'weighted';
  const rangeDays = Number(state.rangeDays || 30);
  const rangeBounds = taCalcDateRangeBounds(rangeDays, nowSec);

  const matchesFact = (f, opts = {}) => {
    if (!opts.ignoreScope && activeScope !== 'all') {
      if (taGetFactStore(f, conversations[f.cid]) !== activeScope) return false;
    }
    if (!opts.ignoreDate && hasSelectedDates) {
      if (!selectedDatesSet.has(f.date)) return false;
    } else if (!opts.ignoreRange && rangeBounds && (f.date < rangeBounds.minDate || f.date > rangeBounds.maxDate)) {
      return false;
    }
    if (!opts.ignoreProject && state.selectedProject !== 'ALL' && conversations[f.cid]?.projectKey !== state.selectedProject) {
      return false;
    }
    if (!opts.ignoreModel && state.selectedModel) {
      if ((state.modelGroup === 'pool' ? f.pool : f.model) !== state.selectedModel) return false;
    }
    if (!opts.ignoreScenario && state.selectedScenario && f.scenario !== state.selectedScenario) return false;
    return true;
  };

  const kpiTotals = taMakeEmptyTotals();
  const activeDates = new Map();
  const kpiRootIds = new Set();
  const kpiSubIds = new Set();
  const kpiProjKeys = new Set();
  const scopeProjKeys = new Set();
  const dailyMap = new Map();
  const dailyProjScores = new Map();
  const modelMap = new Map();
  const scenMap = new Map();
  const rootGroups = new Map();
  const projMap = new Map();

  for (const f of facts) {
    const c = conversations[f.cid];
    const mv = taGetMetricVal(f, metric);
    if (c?.projectKey && (activeScope === 'all' || taGetFactStore(f, c) === activeScope)) {
      scopeProjKeys.add(c.projectKey);
    }

    if (matchesFact(f)) {
      taAddTotals(kpiTotals, f);
      let ad = activeDates.get(f.date);
      if (!ad) {
        ad = { date: f.date, ...taMakeEmptyTotals() };
        activeDates.set(f.date, ad);
      }
      taAddTotals(ad, f);
      if (c) {
        const rootId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
        const rootInfo = conversations[rootId] || c;
        kpiRootIds.add(rootId);
        if (c.isSubagent) kpiSubIds.add(c.id);
        if (c.projectKey) kpiProjKeys.add(c.projectKey);
        let g = rootGroups.get(rootId);
        if (!g) {
          g = {
            id: rootId,
            title: rootInfo.title,
            projectKey: rootInfo.projectKey,
            projectName: rootInfo.projectName,
            source: rootInfo.source,
            lastTs: rootInfo.lastTs || 0,
            isSideQuestionRoot: Boolean(rootInfo.isSideQuestion),
            modelScores: new Map(),
            scenarioScores: new Map(),
            rolled: taMakeEmptyTotals(),
            childrenMap: new Map()
          };
          rootGroups.set(rootId, g);
        }
        taAddTotals(g.rolled, f);
        if (f.cid === rootId) {
          g.modelScores.set(f.model, (g.modelScores.get(f.model) || 0) + mv);
          g.scenarioScores.set(f.scenario, (g.scenarioScores.get(f.scenario) || 0) + mv);
        } else {
          let ch = g.childrenMap.get(f.cid);
          if (!ch) {
            const isSideQ = Boolean(c.isSideQuestion);
            ch = {
              id: f.cid,
              title: c.title,
              isSideQuestion: isSideQ,
              agentName: isSideQ ? '/btw' : c.agentName || f.subagentType || 'subagent',
              lastTs: c.lastTs || 0,
              modelScores: new Map(),
              ...taMakeEmptyTotals()
            };
            g.childrenMap.set(f.cid, ch);
          }
          taAddTotals(ch, f);
          ch.modelScores.set(f.model, (ch.modelScores.get(f.model) || 0) + mv);
          if (!g.modelScores.size) g.modelScores.set(f.model, mv);
          if (!g.scenarioScores.size) g.scenarioScores.set(f.scenario, mv);
        }
      }
    }

    if (matchesFact(f, { ignoreDate: true, ignoreRange: true })) {
      let dAcc = dailyMap.get(f.date);
      if (!dAcc) {
        dAcc = { date: f.date, ...taMakeEmptyTotals(), topProject: '' };
        dailyMap.set(f.date, dAcc);
        dailyProjScores.set(f.date, new Map());
      }
      taAddTotals(dAcc, f);
      if (c?.projectName) {
        const pm = dailyProjScores.get(f.date);
        pm.set(c.projectName, (pm.get(c.projectName) || 0) + mv);
      }
    }

    if (matchesFact(f, { ignoreModel: true })) {
      const mKey = state.modelGroup === 'pool' ? f.pool : f.model;
      let mAcc = modelMap.get(mKey);
      if (!mAcc) {
        mAcc = { key: mKey, pool: f.pool, ...taMakeEmptyTotals() };
        modelMap.set(mKey, mAcc);
      }
      taAddTotals(mAcc, f);
    }

    if (matchesFact(f, { ignoreScenario: true })) {
      let sAcc = scenMap.get(f.scenario);
      if (!sAcc) {
        sAcc = { key: f.scenario, ...taMakeEmptyTotals(), subAgents: new Set() };
        scenMap.set(f.scenario, sAcc);
      }
      taAddTotals(sAcc, f);
      if (f.subagentType) {
        const cSub = conversations[f.cid];
        const subLabel = f.subagentType === 'worker' && cSub && cSub.agentName ? cSub.agentName : f.subagentType;
        sAcc.subAgents.add(subLabel);
      }
    }

    if (c && matchesFact(f, { ignoreProject: true })) {
      let pAcc = projMap.get(c.projectKey);
      if (!pAcc) {
        pAcc = {
          key: c.projectKey,
          name: c.projectName,
          rootIds: new Set(),
          subIds: new Set(),
          modelScores: new Map(),
          ...taMakeEmptyTotals()
        };
        projMap.set(c.projectKey, pAcc);
      }
      taAddTotals(pAcc, f);
      pAcc.rootIds.add(c.rootId && conversations[c.rootId] ? c.rootId : c.id);
      if (c.isSubagent) pAcc.subIds.add(c.id);
      pAcc.modelScores.set(f.model, (pAcc.modelScores.get(f.model) || 0) + mv);
    }
  }

  for (const [dt, dAcc] of dailyMap.entries()) {
    dAcc.topProject = topKeyByScore(dailyProjScores.get(dt));
  }

  const activeDayList = [...activeDates.values()];
  const peakDay = activeDayList.reduce(
    (best, d) => (!best || taGetMetricVal(d, metric) > taGetMetricVal(best, metric) ? d : best),
    null
  );
  const heatmap = taBuildHeatmapGrid(dailyMap, {
    weeks: 26,
    nowSec,
    metric,
    rangeDays,
    selectedDates: selectedDatesSet,
    rangeBounds
  });
  const inRangeActive = heatmap.days.filter((d) => d.inRange && d.total > 0);
  const avgDaily =
    inRangeActive.length > 0
      ? inRangeActive.reduce((sum, d) => sum + taGetMetricVal(d, metric), 0) / inRangeActive.length
      : 0;

  const baseSessions = [...rootGroups.values()].map((g) => {
    const cacheRate = taCalcCacheRate(g.rolled);
    const primaryModel = topKeyByScore(g.modelScores);
    const children = [...g.childrenMap.values()]
      .map((ch) => ({ ...ch, primaryModel: topKeyByScore(ch.modelScores), cacheRate: taCalcCacheRate(ch) }))
      .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));
    let subagentChildCount = 0;
    let btwChildCount = 0;
    for (const ch of children) {
      if (ch.isSideQuestion) btwChildCount += 1;
      else subagentChildCount += 1;
    }
    const displayTitle =
      g.isSideQuestionRoot && !String(g.title || '').startsWith('[/btw]') ? `[/btw] ${g.title}` : g.title;
    const _searchHay =
      `${displayTitle} ${g.projectName} ${g.id} ${primaryModel} ${children.map((c) => `${c.title} ${c.agentName} ${c.id} ${c.primaryModel}`).join(' ')}`.toLowerCase();
    return {
      id: g.id,
      title: displayTitle,
      projectKey: g.projectKey,
      projectName: g.projectName,
      source: g.source,
      lastTs: g.lastTs,
      primaryModel,
      primaryScenario: topKeyByScore(g.scenarioScores) || 'internal',
      ...g.rolled,
      cacheRate,
      lowCacheWarning: cacheRate !== null && cacheRate < 0.8 && g.rolled.inTok >= 200000,
      subagentChildCount,
      btwChildCount,
      children,
      _searchHay
    };
  });

  const sessions = taFilterAndSortSessions(baseSessions, state);
  const scopeProjects =
    activeScope === 'all'
      ? Array.isArray(payload?.projects)
        ? payload.projects
        : []
      : (Array.isArray(payload?.projects) ? payload.projects : []).filter((p) => scopeProjKeys.has(p.key));

  return {
    kpi: {
      ...kpiTotals,
      cacheRate: taCalcCacheRate(kpiTotals),
      activeDays: activeDayList.length,
      windowDays: hasSelectedDates ? selectedDatesSet.size : rangeDays >= 365 ? Math.max(1, activeDayList.length) : rangeDays,
      peakDay,
      mainSessions: kpiRootIds.size,
      subagentCount: kpiSubIds.size,
      projectCount: kpiProjKeys.size
    },
    heatmap,
    avgDaily,
    scopeProjects,
    models: [...modelMap.values()]
      .map((m) => ({ ...m, cacheRate: taCalcCacheRate(m) }))
      .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric)),
    scenarios: [...scenMap.values()]
      .map((s) => ({ ...s, subAgents: [...s.subAgents].sort() }))
      .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric)),
    baseSessions,
    sessions,
    projectsSummary: [...projMap.values()]
      .map((p) => ({
        ...p,
        sessionsCount: p.rootIds.size,
        subagentCount: p.subIds.size,
        topModel: topKeyByScore(p.modelScores),
        cacheRate: taCalcCacheRate(p)
      }))
      .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric))
  };
}

function getOrComputeViewModel() {
  if (!dataState.payload) return null;
  const minuteBucket = Math.floor(Date.now() / 60000);
  const datesKey = [...uiState.selectedDates].sort().join(',');
  const key = `${minuteBucket}|${uiState.scope || 'all'}|${uiState.metric}|${uiState.rangeDays}|${datesKey}|${uiState.selectedProject || 'ALL'}|${uiState.modelGroup || 'model'}|${uiState.selectedModel || ''}|${uiState.selectedScenario || ''}`;
  if (cachedBaseVm.payloadRef === dataState.payload && cachedBaseVm.key === key && cachedBaseVm.vm) {
    return {
      ...cachedBaseVm.vm,
      sessions: taFilterAndSortSessions(cachedBaseVm.vm.baseSessions, uiState)
    };
  }
  const vm = taComputeViewModel(dataState.payload, uiState);
  cachedBaseVm = { key, payloadRef: dataState.payload, vm };
  return vm;
}

function fmtLastActive(tsSec) {
  if (!tsSec) return '--';
  const en = isEn();
  const d = new Date(tsSec * 1000);
  const now = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return en ? `Today ${hm}` : `今天 ${hm}`;
  if (d.toDateString() === new Date(now.getTime() - 86400000).toDateString()) return en ? `Yesterday ${hm}` : `昨天 ${hm}`;
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
}

function formatExtCliDur(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m${s}s` : `${m}m`;
}

// ============================================================================
// Tooltips (Heatmap & Cursor Cost / Metric Formula)
// ============================================================================

function getPanel() {
  return document.getElementById('ag-token-analytics-panel');
}

function ensureHmTooltip() {
  let tip = document.getElementById('ag-ta-tooltip');
  if (!tip && document.body) {
    tip = document.createElement('div');
    tip.id = 'ag-ta-tooltip';
    document.body.appendChild(tip);
  }
  return tip;
}

function ensureCursorTip() {
  let tip = document.getElementById('ag-ta-cursor-tip');
  if (!tip && document.body) {
    tip = document.createElement('div');
    tip.id = 'ag-ta-cursor-tip';
    document.body.appendChild(tip);
  }
  return tip;
}

function placeCursorTip(cx, cy) {
  if (Number.isFinite(cx) && Number.isFinite(cy)) {
    lastCursorX = cx;
    lastCursorY = cy;
  }
  const tip = document.getElementById('ag-ta-cursor-tip');
  if (!tip || !cursorTipVisible) return;
  const pad = 8;
  let x = lastCursorX + 14;
  let y = lastCursorY + 16;
  if (x + cursorTipW + pad > window.innerWidth) x = Math.max(pad, lastCursorX - cursorTipW - 10);
  if (y + cursorTipH + pad > window.innerHeight) y = Math.max(pad, lastCursorY - cursorTipH - 10);
  tip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}

function hideCursorTip() {
  if (!cursorTipVisible && !activeCursorAnchor) return;
  cursorTipVisible = false;
  activeCursorAnchor = null;
  const tip = document.getElementById('ag-ta-cursor-tip');
  if (tip && tip.style.display !== 'none') tip.style.display = 'none';
}

function hideHmTooltip() {
  hmTooltipVisible = false;
  activeHmCell = null;
  hideCursorTip();
  const tip = document.getElementById('ag-ta-tooltip');
  if (tip && tip.getAttribute('data-visible') !== '0') tip.setAttribute('data-visible', '0');
}

function positionHmTooltip(tip, cell) {
  if (!tip || !cell || !cell.isConnected) return hideHmTooltip();
  const rect = cell.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return hideHmTooltip();
  tip.style.left = '0px';
  tip.style.top = '0px';
  const tipRect = tip.getBoundingClientRect();
  const tw = tipRect.width || 235;
  const th = tipRect.height || 120;
  const x = Math.max(8, Math.min(window.innerWidth - tw - 8, rect.left + rect.width / 2 - tw / 2));
  let y = rect.top - th - 8;
  if (y < 8) y = Math.min(window.innerHeight - th - 8, rect.bottom + 8);
  tip.style.left = `${Math.round(x)}px`;
  tip.style.top = `${Math.round(y)}px`;
}

function formatCursorCostText(obj, { en = false, headerTitle = '', modelName = '', poolName = '', isModelRow = false } = {}) {
  const exactTotal = taFormatUsd(obj?.costUsd || 0, { mode: 'exact' });
  const exactIn = taFormatUsd(obj?.inCostUsd || 0, { mode: 'exact' });
  const exactCache = taFormatUsd(obj?.cacheCostUsd || 0, { mode: 'exact' });
  const exactOut = taFormatUsd(obj?.outCostUsd || 0, { mode: 'exact' });
  const rate = isModelRow ? taResolveModelPricing(modelName, poolName) : null;
  const hdr = headerTitle || (en ? 'Est. Public API Cost' : '参考官方 API 估价');
  let note = '';
  if (rate?.custom || (!isModelRow && dataState.payload?.pricing?.hasCustomPricing)) {
    note = en
      ? 'Custom tokenPricing override active (reference only).'
      : '已应用 user/config.json 自定义单价（仅供参考）';
  } else if (obj?.hasApproxCost) {
    note = en
      ? 'Internal codenames use equivalent Pro/Flash public rates. Reference only.'
      : '内部代号模型按同档旗舰/Flash公开费率近似折算；订阅制无需按量付费，仅供参考';
  } else {
    note = en
      ? 'Offline estimate from standard public API rates. Reference only.'
      : '按官方公开 API 标准单价离线被动折算；订阅制无需按量付费，仅供参考';
  }
  const lines = [
    `${hdr}: ≈ ${exactTotal}`,
    `${en ? 'Uncached In' : '新输入'} (${taFormatCompact(obj?.inTok || 0)}): ${exactIn}`,
    `${en ? 'Cache Read' : '缓存读取'} (${taFormatCompact(obj?.cacheRead || 0)}): ${exactCache}`,
    `${en ? 'Output (+Think)' : '输出含思考'} (${taFormatCompact(obj?.outTok || 0)}): ${exactOut}`
  ];
  if (rate) {
    lines.push(`${en ? 'Rate ($/1M)' : '单价 ($/百万)'}: $${rate.in} / $${rate.cache} / $${rate.out}`);
  }
  lines.push(note);
  return lines.join('\n');
}

function showPanelRichTooltip(anchor, clientX, clientY) {
  if (!anchor || !anchor.isConnected) return;
  const kind = anchor.getAttribute('data-ag-tip-kind') || '';
  if (!kind) return;
  const tip = ensureCursorTip();
  if (!tip) return;
  if (hmTooltipVisible) {
    hmTooltipVisible = false;
    activeHmCell = null;
    const hmTip = document.getElementById('ag-ta-tooltip');
    if (hmTip) hmTip.setAttribute('data-visible', '0');
  }
  const en = isEn();
  let text = '';
  if (kind === 'kpi-cost') {
    const vm = getOrComputeViewModel();
    if (!vm?.kpi) return;
    text = formatCursorCostText(vm.kpi, { en });
  } else if (kind === 'model-cost') {
    const key = anchor.getAttribute('data-ag-tip-key') || '';
    const vm = getOrComputeViewModel();
    const m = vm?.models?.find((x) => x.key === key);
    if (!m) return;
    const isModelGroup = uiState.modelGroup === 'model';
    const dispName = !isModelGroup && m.key === 'Claude' ? 'Claude & GPT' : m.key;
    text = formatCursorCostText(m, {
      en,
      headerTitle: dispName,
      modelName: m.key,
      poolName: m.pool,
      isModelRow: isModelGroup
    });
  } else if (kind === 'metric') {
    const mKey = anchor.getAttribute('data-metric') || 'weighted';
    const metaMap = en
      ? {
          weighted: ['Equiv. Cost (Default)', 'Uncached In × 1 + Cache Read × 0.1 + Output (+Think) × 6', 'Weights cache savings (0.1×) and expensive generation (6×) to reflect true compute pressure.'],
          total: ['Total Tokens', 'Uncached In + Cache Read + Output (+Think)', 'Gross token throughput processed across all turns including cached context.'],
          billable: ['Net New Usage', 'Uncached In + Output (+Think)', 'Excludes reused prompt cache hits, showing strictly newly sent & generated tokens.'],
          calls: ['API Calls', 'Total LLM inference requests', 'Includes multi-step tool loops and background subagent turns.']
        }
      : {
          weighted: ['等效成本（默认主指标）', '新输入 × 1 + 缓存读取 × 0.1 + 输出(含思考) × 6', '综合折算缓存省钱（0.1倍）与生成昂贵（6倍），最贴近真实额度压力。'],
          total: ['总 Token 数', '新输入 + 缓存读取 + 输出(含思考)', '模型单轮吞吐的全部上下文与回复账面总字数（含历史缓存重读）。'],
          billable: ['净增消耗', '新输入 + 输出(含思考)', '剔除缓存命中复用后，真正新喂给模型与新生成的内容净增量。'],
          calls: ['调用次数', '大模型实际推理请求轮数', '每次工具调用往返或子 Agent 思考均计为独立推理调用。']
        };
    const [tHdr, tFormula, tDesc] = metaMap[mKey] || metaMap.weighted;
    text = `${tHdr}\n${tFormula}\n${tDesc}`;
  } else {
    return;
  }
  if (tip.textContent !== text) tip.textContent = text;
  activeCursorAnchor = anchor;
  cursorTipVisible = true;
  if (tip.style.display !== 'block') tip.style.display = 'block';
  cursorTipW = tip.offsetWidth || 240;
  cursorTipH = tip.offsetHeight || 90;
  if (!Number.isFinite(clientX) && lastCursorX === 0 && lastCursorY === 0) {
    const r = anchor.getBoundingClientRect();
    placeCursorTip(r.left + r.width / 2, r.bottom);
  } else {
    placeCursorTip(clientX, clientY);
  }
}

function showHmTooltipForCell(cell) {
  if (!cell || !cell.isConnected) return;
  const d = hmDayByDate.get(cell.getAttribute('data-hm-date') || '');
  const tip = d ? ensureHmTooltip() : null;
  if (!d || !tip) return;
  const en = isEn();
  const cRate = taCalcCacheRate(d);
  const cRateStr = cRate !== null ? `${(cRate * 100).toFixed(1)}%` : '--';
  tip.innerHTML =
    `<div class="ag-ta-tt-hdr ag-ta-num-font"><span>${esc(d.date)}</span><span style="color:var(--ta-clay);">${esc(taFormatMetricVal(d, uiState.metric))}</span></div>` +
    (d.calls > 0
      ? `<div class="ag-ta-tt-row"><span>${en ? 'Equiv. Cost' : '等效成本'}</span><strong class="ag-ta-num-font">${taFormatCompact(d.weighted)}</strong></div>` +
        `<div class="ag-ta-tt-row"><span>${en ? 'Total Tokens' : '总 Token 数'}</span><strong class="ag-ta-num-font">${taFormatCompact(d.total)}</strong></div>` +
        `<div class="ag-ta-tt-row"><span>${en ? 'Est. API Cost' : '参考 API 估价'}</span><strong class="ag-ta-num-font">≈ ${taFormatUsd(d.costUsd || 0, { mode: 'pill' })}</strong></div>` +
        `<div class="ag-ta-tt-row"><span>${en ? 'In / Cache / Out' : '新入 / 缓读 / 出'}</span><strong class="ag-ta-num-font">${taFormatCompact(d.inTok)} / ${taFormatCompact(d.cacheRead)} / ${taFormatCompact(d.outTok)}</strong></div>` +
        `<div class="ag-ta-tt-row"><span>${en ? 'Calls / Cache Hit' : '调用 / 缓存命中'}</span><strong class="ag-ta-num-font">${en ? `${d.calls} calls` : `${d.calls} 次`} · ${cRateStr}</strong></div>` +
        (d.topProject
          ? `<div class="ag-ta-tt-row" style="margin-top:4px;padding-top:4px;border-top:1px solid var(--ta-border);"><span>${en ? 'Top Project' : '主力项目'}</span><strong>${esc(d.topProject)}</strong></div>`
          : '')
      : `<div style="color:var(--ta-muted);">${en ? 'No local calls recorded on this date' : '当日无本地调用记录'}</div>`);
  activeHmCell = cell;
  hmTooltipVisible = true;
  tip.setAttribute('data-visible', '1');
  positionHmTooltip(tip, cell);
}

// ============================================================================
// Rendering
// ============================================================================

function ensurePanelSkeleton(panel) {
  const en = isEn();
  const wantLang = en ? 'en' : 'zh';
  if (panel.dataset.agSkeletonReady === '1' && panel.dataset.agSkeletonLang === wantLang) return;
  panel.dataset.agSkeletonReady = '1';
  panel.dataset.agSkeletonLang = wantLang;
  panel.innerHTML = `
    <div class="ag-ta-wrap">
      <div class="ag-ta-hdr">
        <div class="ag-ta-hdr-left">
          <div class="ag-ta-title-row">
            <h1 class="ag-ta-h1">${en ? 'Token Analytics' : 'Token 消耗分析'}</h1>
            <span id="ag-ta-header-badge" class="ag-ta-pill-meta ag-ta-num-font">${en ? 'Loading…' : '同步中…'}</span>
          </div>
          <p class="ag-ta-sub" title="${
            en
              ? 'Read-only scan of local ~/.gemini/antigravity/conversations/*.db, ~/.gemini/antigravity-cli/conversations/*.db &amp; conversation_summaries.db with zero external network requests'
              : '数据源：只读扫描本机 ~/.gemini/antigravity/conversations/*.db、~/.gemini/antigravity-cli/conversations/*.db 与 conversation_summaries.db，零外部网络请求'
          }">${
            en
              ? 'Offline read-only analytics from local SQLite trajectories — zero external API calls'
              : '仅离线只读本地 SQLite 轨迹数据库计算，零外部网络请求'
          }</p>
        </div>
        <div class="ag-ta-controls">
          <div class="ag-ta-seg" id="ag-ta-lang-sw" aria-label="Language">
            <button type="button" class="ag-ta-seg-btn ${en ? 'active' : ''}" data-lang="en">EN</button>
            <button type="button" class="ag-ta-seg-btn ${!en ? 'active' : ''}" data-lang="zh">中文</button>
          </div>
          <div class="ag-ta-scope-group" id="ag-ta-scope-sw" hidden>
            <button type="button" class="ag-ta-scope-btn active" data-scope="all">${en ? 'All' : '全部'}</button>
            <button type="button" class="ag-ta-scope-btn" data-scope="app">App</button>
            <button type="button" class="ag-ta-scope-btn" data-scope="cli">CLI</button>
          </div>
          <div class="ag-ta-seg" id="ag-ta-metric-sw">
            <button type="button" class="ag-ta-seg-btn" data-metric="weighted" data-ag-tip-kind="metric">${en ? 'Equiv. Cost' : '等效成本'}</button>
            <button type="button" class="ag-ta-seg-btn" data-metric="total" data-ag-tip-kind="metric">${en ? 'Total Tokens' : '总 Token 数'}</button>
            <button type="button" class="ag-ta-seg-btn" data-metric="billable" data-ag-tip-kind="metric">${en ? 'Net New' : '净增消耗'}</button>
            <button type="button" class="ag-ta-seg-btn" data-metric="calls" data-ag-tip-kind="metric">${en ? 'Calls' : '调用次数'}</button>
          </div>
          <div class="ag-ta-seg" id="ag-ta-range-sw">
            <button type="button" class="ag-ta-seg-btn" data-range="1">${en ? 'Today' : '今日'}</button>
            <button type="button" class="ag-ta-seg-btn" data-range="7">${en ? '7d' : '7天'}</button>
            <button type="button" class="ag-ta-seg-btn" data-range="30">${en ? '30d' : '30天'}</button>
            <button type="button" class="ag-ta-seg-btn" data-range="90">${en ? '90d' : '90天'}</button>
            <button type="button" class="ag-ta-seg-btn" data-range="365">${en ? 'All' : '全部'}</button>
          </div>
          <button type="button" id="ag-ta-refresh-btn" class="ag-ta-refresh" title="${
            en ? 'Click for incremental refresh; Shift+Click to bypass disk cache and recompute' : '点击增量刷新；按住 Shift 点击强制忽略磁盘缓存全量重算'
          }">${en ? 'Refresh' : '刷新'}</button>
        </div>
      </div>

      <section id="ag-ta-extcli-card" class="ag-ta-card" hidden>
        <div class="ag-ta-card-head">
          <div>
            <h2 class="ag-ta-card-h2">${en ? 'External CLI Workers (model-dispatch)' : '外部 CLI 任务状态（model-dispatch）'}</h2>
            <p id="ag-ta-extcli-desc" class="ag-ta-card-desc">${en ? 'Live read-only worker monitor' : '只读实时监测 Codex / Claude Code 外部任务'}</p>
          </div>
          <button type="button" id="ag-ta-extcli-refresh" class="ag-ta-extcli-refresh">${en ? 'Check' : '检测'}</button>
        </div>
        <div id="ag-ta-extcli-list" class="ag-ta-extcli-list"></div>
      </section>

      <div id="ag-ta-filters-bar" class="ag-ta-filters-bar" data-active="0">
        <span class="ag-ta-filters-lbl">${en ? 'Active Filters:' : '当前联动筛选：'}</span>
        <div id="ag-ta-filter-pills" class="ag-ta-filter-pills">
          <span class="ag-ta-filter-placeholder">${
            en ? 'No active filters (click any date, model, scenario, or project below to cross-filter)' : '暂无筛选条件（点击下方日期、模型、场景或项目即可联动过滤）'
          }</span>
        </div>
        <button type="button" id="ag-ta-clear-filters" class="ag-ta-clear-btn" disabled tabindex="-1">${en ? 'Clear All' : '清除全部'}</button>
      </div>

      <div id="ag-ta-status-banner" class="ag-ta-banner" hidden></div>
      <div id="ag-ta-kpi-grid" class="ag-ta-kpis"></div>

      <section class="ag-ta-card">
        <div class="ag-ta-card-head">
          <div>
            <h2 class="ag-ta-card-h2">${en ? 'Daily Activity' : '按日消耗记录'}</h2>
            <p class="ag-ta-card-desc">${
              en
                ? 'Hover to inspect daily breakdown; click one or more days to union-filter models, scenarios, and sessions'
                : '悬停查看单日详情，点击一个或多个日期可合并联动筛选下方模型、场景与会话'
            }</p>
          </div>
          <div class="ag-ta-controls">
            <div class="ag-ta-seg" id="ag-ta-daily-sw">
              <button type="button" class="ag-ta-seg-btn" data-dmode="heatmap">${en ? 'Heatmap' : '贡献网格'}</button>
              <button type="button" class="ag-ta-seg-btn" data-dmode="bars">${en ? '14d Trend' : '近14日趋势'}</button>
            </div>
            <div id="ag-ta-hm-legend" class="ag-ta-hm-legend" data-hidden="0">
              <span>${en ? 'Less' : '少'}</span><span class="ag-ta-hm-sw" data-lvl="0"></span><span class="ag-ta-hm-sw" data-lvl="1"></span><span class="ag-ta-hm-sw" data-lvl="2"></span><span class="ag-ta-hm-sw" data-lvl="3"></span><span class="ag-ta-hm-sw" data-lvl="4"></span><span>${en ? 'More' : '多'}</span>
            </div>
          </div>
        </div>
        <div class="ag-ta-daily-stage">
          <div id="ag-ta-hm-wrap" class="ag-ta-hm-scroll">
            <div class="ag-ta-hm-inner">
              <div id="ag-ta-hm-months" class="ag-ta-hm-months"></div>
              <div class="ag-ta-hm-body">
                <div class="ag-ta-hm-days">${en ? '<span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span>' : '<span>一</span><span>三</span><span>五</span><span>日</span>'}</div>
                <div id="ag-ta-hm-grid" class="ag-ta-hm-grid"></div>
              </div>
            </div>
          </div>
          <div id="ag-ta-bars-wrap" hidden>
            <div id="ag-ta-bars-chart" class="ag-ta-bars-chart"></div>
            <div class="ag-ta-legend" style="justify-content:flex-end;border-top:none;margin-top:4px;padding-top:4px;">
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-in"></span>${en ? 'Uncached In' : '新输入'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-cache"></span>${en ? 'Cache Read' : '缓存读取'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-out"></span>${en ? 'Output (incl. Think)' : '输出（含思考）'}</span>
            </div>
          </div>
        </div>
        <div id="ag-ta-daily-footer" class="ag-ta-foot"></div>
      </section>

      <section class="ag-ta-split">
        <div class="ag-ta-card ag-ta-card-col">
          <div class="ag-ta-card-head">
            <div>
              <h2 class="ag-ta-card-h2">${en ? 'By Model' : '按模型统计'}</h2>
              <p id="ag-ta-model-desc" class="ag-ta-card-desc">${
                en ? 'Calls / Cache Hit / Usage / Est. API $ / Share / Pool' : '调用次数/缓存命中/消耗量/参考API价/占比/配额池'
              }</p>
            </div>
            <div class="ag-ta-seg" id="ag-ta-model-sw">
              <button type="button" class="ag-ta-seg-btn" data-mg="model">${en ? 'Models' : '具体模型'}</button>
              <button type="button" class="ag-ta-seg-btn" data-mg="pool">${en ? 'Quota Pool' : '配额池'}</button>
            </div>
          </div>
          <div id="ag-ta-model-list" class="ag-ta-list ag-ta-list--model"></div>
          <div class="ag-ta-legend">
            <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-in"></span>${en ? 'Uncached In' : '新输入'}</span>
            <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-cache"></span>${en ? 'Cache Hit' : '缓存命中'}</span>
            <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-think"></span>${en ? 'Thinking' : '思考'}</span>
            <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-out"></span>${en ? 'Response' : '正文回复'}</span>
          </div>
        </div>

        <div class="ag-ta-card ag-ta-card-col">
          <div class="ag-ta-card-head">
            <div>
              <h2 class="ag-ta-card-h2">${en ? 'By Scenario' : '按场景统计'}</h2>
              <p class="ag-ta-card-desc">${en ? 'Tools / Subagents / Chat / Planning / Compaction' : '工具执行/子 Agent/对话/规划/压缩'}</p>
            </div>
            <span class="ag-ta-seg ag-ta-seg--static" title="${
              en ? 'Derived from local persisted conversations/*.db; excludes unpersisted cloud background jobs' : '所有数字来自本机已落盘的 conversations/*.db，不含未落盘的云端后台任务'
            }"><span class="ag-ta-seg-chip">${en ? 'Local Trajectories' : '本地轨迹口径'}</span></span>
          </div>
          <div id="ag-ta-scenario-list" class="ag-ta-list ag-ta-list--scen"></div>
          <div class="ag-ta-foot"><span>${en ? 'Local persisted trajectories only; click any row to cross-filter' : '仅统计本地已落盘对话轨迹；点击场景行可联动筛选'}</span></div>
        </div>
      </section>

      <section class="ag-ta-card">
        <div class="ag-ta-card-head">
          <div>
            <h2 class="ag-ta-card-h2">${en ? 'Sessions &amp; Projects' : '按会话与项目统计'}</h2>
            <p class="ag-ta-card-desc">${
              en
                ? 'Case-merged projects with <span class="ag-ta-mono">/tmp</span> folding and expandable subagent &amp; <span class="ag-ta-mono">/btw</span> trajectories'
                : '同名项目已合并大小写并折叠 <span class="ag-ta-mono">/tmp</span>，支持父会话展开子 Agent 与 <span class="ag-ta-mono">/btw</span> 支线轨迹'
            }</p>
          </div>
          <div class="ag-ta-seg" id="ag-ta-explorer-sw">
            <button type="button" class="ag-ta-seg-btn" data-emode="sessions">${en ? 'Sessions' : '会话明细'}</button>
            <button type="button" class="ag-ta-seg-btn" data-emode="projects">${en ? 'Projects' : '项目汇总'}</button>
          </div>
        </div>
        <div id="ag-ta-project-chips" class="ag-ta-chips"></div>
        <div class="ag-ta-toolbar">
          <div class="ag-ta-search-wrap">
            <svg class="ag-ta-search-icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="ag-ta-search-input" class="ag-ta-input" type="text" placeholder="${
              en ? 'Search session title, project, or ID…' : '搜索会话标题、项目名或 ID…'
            }" />
          </div>
          <select id="ag-ta-sort-select" class="ag-ta-select">
            <option value="metric">${en ? 'Sort: Active Metric' : '排序：按当前指标'}</option>
            <option value="weighted">${en ? 'Sort: Equiv. Cost' : '排序：等效成本'}</option>
            <option value="total">${en ? 'Sort: Total Tokens' : '排序：总 Token 数'}</option>
            <option value="inTok">${en ? 'Sort: Uncached In' : '排序：未缓存输入'}</option>
            <option value="outTok">${en ? 'Sort: Output Tokens' : '排序：输出 Tokens'}</option>
            <option value="calls">${en ? 'Sort: Calls' : '排序：调用次数'}</option>
            <option value="lowCache">${en ? 'Sort: Lowest Cache Hit' : '排序：低缓存命中优先'}</option>
            <option value="recent">${en ? 'Sort: Most Recent' : '排序：最近活跃'}</option>
          </select>
          <label class="ag-ta-check-lbl"><input id="ag-ta-lowcache-cb" type="checkbox" /><span>${en ? 'Low Cache Only (&lt;80%)' : '仅低缓存预警 (&lt;80%)'}</span></label>
        </div>
        <div id="ag-ta-sessions-wrap" class="ag-ta-table-wrap">
          <table class="ag-ta-table">
            <thead>
              <tr>
                <th>${en ? 'Session / Project' : '会话 / 项目'}</th>
                <th>${en ? 'Top Model &amp; Scenario' : '主力模型 &amp; 场景'}</th>
                <th class="ag-ta-num">${en ? 'Calls' : '调用'}</th>
                <th class="ag-ta-num">${en ? 'Usage &amp; Mix' : '消耗与构成'}</th>
                <th class="ag-ta-num">${en ? 'Cache Hit' : '缓存命中'}</th>
                <th class="ag-ta-num">${en ? 'Last Active' : '最近活跃'}</th>
              </tr>
            </thead>
            <tbody id="ag-ta-sessions-tbody"></tbody>
          </table>
        </div>
        <div id="ag-ta-projects-wrap" class="ag-ta-proj-grid" hidden></div>
      </section>
    </div>`;

  bindInputListeners(panel);
}

function bindInputListeners(panel) {
  panel.querySelector('#ag-ta-hm-wrap')?.addEventListener('scroll', hideHmTooltip, { passive: true });
  const hmGrid = panel.querySelector('#ag-ta-hm-grid');
  if (hmGrid) {
    hmGrid.addEventListener('pointerleave', hideHmTooltip);
    hmGrid.addEventListener('mouseleave', hideHmTooltip);
  }
  panel.querySelector('#ag-ta-search-input')?.addEventListener('input', (e) => {
    uiState.search = e.target.value || '';
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = null;
      renderExplorerOnly();
    }, 80);
  });
  panel.querySelector('#ag-ta-sort-select')?.addEventListener('change', (e) => {
    uiState.sort = e.target.value || 'metric';
    renderExplorerOnly();
  });
  panel.querySelector('#ag-ta-lowcache-cb')?.addEventListener('change', (e) => {
    uiState.onlyLowCache = Boolean(e.target.checked);
    renderExplorerOnly();
  });
}

function bindPanelEventsOnce(panel) {
  if (panel.dataset.agPanelBound === '1') return;
  panel.dataset.agPanelBound = '1';

  panel.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    const btn = el.closest(
      '[data-lang], [data-scope], [data-metric], [data-range], [data-dmode], [data-mg], [data-emode], [data-hm-date], [data-bar-date], [data-model-key], [data-scen-key], [data-proj-key], [data-proj-card], [data-toggle-sub], [data-clear-filter], #ag-ta-refresh-btn, #ag-ta-clear-filters, #ag-ta-extcli-refresh'
    );
    if (!btn) return;
    if (btn.id === 'ag-ta-refresh-btn') {
      void fetchAnalytics(e.shiftKey ? 'hard' : true);
      void fetchExtCliStatus();
      return;
    }
    if (btn.id === 'ag-ta-extcli-refresh') {
      void fetchExtCliStatus();
      return;
    }
    if (btn.id === 'ag-ta-clear-filters') {
      uiState.scope = 'all';
      uiState.selectedDates.clear();
      uiState.selectedProject = 'ALL';
      uiState.selectedModel = null;
      uiState.selectedScenario = null;
      return renderPanel();
    }
    const clr = btn.getAttribute('data-clear-filter');
    if (clr) {
      if (clr === 'scope') uiState.scope = 'all';
      else if (clr === 'date') {
        const cdt = btn.getAttribute('data-clear-date');
        if (cdt) uiState.selectedDates.delete(cdt);
        else uiState.selectedDates.clear();
      } else if (clr === 'dates') uiState.selectedDates.clear();
      else if (clr === 'project') uiState.selectedProject = 'ALL';
      else if (clr === 'model') uiState.selectedModel = null;
      else if (clr === 'scenario') uiState.selectedScenario = null;
      return renderPanel();
    }
    const subId = btn.getAttribute('data-toggle-sub');
    if (subId) {
      if (uiState.expandedIds.has(subId)) uiState.expandedIds.delete(subId);
      else uiState.expandedIds.add(subId);
      return renderExplorerOnly();
    }
    if (btn.hasAttribute('data-lang')) {
      const nextLang = btn.getAttribute('data-lang') === 'en' ? 'en' : 'zh';
      uiState.lang = nextLang;
      uiState.userOverrodeLang = true;
      document.documentElement.lang = nextLang === 'en' ? 'en' : 'zh-CN';
      return renderPanel();
    }
    if (btn.hasAttribute('data-scope')) {
      const nextScope = btn.getAttribute('data-scope') || 'all';
      uiState.scope = nextScope === 'app' || nextScope === 'cli' ? nextScope : 'all';
      if (uiState.selectedProject !== 'ALL' && dataState.payload) {
        const convs = dataState.payload.conversations || {};
        const facts = Array.isArray(dataState.payload.facts) ? dataState.payload.facts : [];
        const stillHasProj =
          uiState.scope === 'all' ||
          facts.some(
            (f) =>
              convs[f.cid]?.projectKey === uiState.selectedProject &&
              taGetFactStore(f, convs[f.cid]) === uiState.scope
          );
        if (!stillHasProj) uiState.selectedProject = 'ALL';
      }
    } else if (btn.hasAttribute('data-metric')) uiState.metric = btn.getAttribute('data-metric') || 'weighted';
    else if (btn.hasAttribute('data-range')) {
      const nextRange = Number(btn.getAttribute('data-range') || 30);
      uiState.rangeDays = nextRange;
      for (const dt of [...uiState.selectedDates]) {
        if (!taIsDateInRange(dt, nextRange, dataState.payload?.nowSec)) {
          uiState.selectedDates.delete(dt);
        }
      }
    } else if (btn.hasAttribute('data-dmode')) uiState.dailyMode = btn.getAttribute('data-dmode') || 'heatmap';
    else if (btn.hasAttribute('data-mg')) {
      uiState.modelGroup = btn.getAttribute('data-mg') || 'model';
      uiState.selectedModel = null;
    } else if (btn.hasAttribute('data-emode')) uiState.explorerMode = btn.getAttribute('data-emode') || 'sessions';
    else if (btn.hasAttribute('data-hm-date') || btn.hasAttribute('data-bar-date')) {
      hideHmTooltip();
      const dt = btn.getAttribute('data-hm-date') || btn.getAttribute('data-bar-date');
      if (dt) {
        if (uiState.selectedDates.has(dt)) uiState.selectedDates.delete(dt);
        else uiState.selectedDates.add(dt);
      }
    } else if (btn.hasAttribute('data-model-key')) {
      const k = btn.getAttribute('data-model-key');
      uiState.selectedModel = uiState.selectedModel === k ? null : k;
    } else if (btn.hasAttribute('data-scen-key')) {
      const k = btn.getAttribute('data-scen-key');
      uiState.selectedScenario = uiState.selectedScenario === k ? null : k;
    } else if (btn.hasAttribute('data-proj-key')) {
      uiState.selectedProject = btn.getAttribute('data-proj-key') || 'ALL';
    } else if (btn.hasAttribute('data-proj-card')) {
      uiState.selectedProject = btn.getAttribute('data-proj-card') || 'ALL';
      uiState.explorerMode = 'sessions';
    }
    renderPanel();
  });

  const handleTipHover = (ev) => {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const richEl = t.closest('[data-ag-tip-kind]');
    if (richEl && panel.contains(richEl)) {
      showPanelRichTooltip(richEl, ev.clientX, ev.clientY);
      return;
    }
    const cell = t.closest('.ag-ta-hm-cell[data-hm-date]');
    if (cell && panel.contains(cell)) {
      showHmTooltipForCell(cell);
    }
  };
  const handleTipOut = (ev) => {
    if (!cursorTipVisible || !activeCursorAnchor) return;
    const rel = ev.relatedTarget instanceof Element ? ev.relatedTarget : null;
    if (!rel || !activeCursorAnchor.contains(rel)) {
      const nextRich = rel ? rel.closest('[data-ag-tip-kind]') : null;
      if (nextRich && panel.contains(nextRich)) {
        showPanelRichTooltip(nextRich, ev.clientX, ev.clientY);
      } else {
        hideCursorTip();
      }
    }
  };

  panel.addEventListener('pointerover', handleTipHover);
  panel.addEventListener('mouseover', handleTipHover);
  panel.addEventListener('pointerout', handleTipOut);
  panel.addEventListener('mouseout', handleTipOut);
  panel.addEventListener('mouseleave', hideHmTooltip);

  document.addEventListener(
    'pointermove',
    (ev) => {
      if (Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
        lastCursorX = ev.clientX;
        lastCursorY = ev.clientY;
      }
      const t = ev.target instanceof Element ? ev.target : null;
      if (cursorTipVisible) {
        if (!activeCursorAnchor || !activeCursorAnchor.isConnected || !t) {
          hideCursorTip();
        } else {
          const richAnchor = t.closest('[data-ag-tip-kind]');
          if (!richAnchor) hideCursorTip();
          else if (richAnchor !== activeCursorAnchor) showPanelRichTooltip(richAnchor, ev.clientX, ev.clientY);
          else placeCursorTip(ev.clientX, ev.clientY);
        }
      }
      if (hmTooltipVisible && (!activeHmCell || !activeHmCell.isConnected || !t || !t.closest('.ag-ta-hm-cell'))) {
        hideHmTooltip();
      }
    },
    { passive: true }
  );
  window.addEventListener('scroll', hideHmTooltip, { capture: true, passive: true });
  window.addEventListener('resize', hideHmTooltip, { passive: true });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') hideHmTooltip();
  });
}

function syncPanelSwitchers(panel) {
  const specs = [
    ['#ag-ta-lang-sw', 'data-lang', uiState.lang],
    ['#ag-ta-metric-sw', 'data-metric', uiState.metric],
    ['#ag-ta-range-sw', 'data-range', String(uiState.rangeDays)],
    ['#ag-ta-daily-sw', 'data-dmode', uiState.dailyMode],
    ['#ag-ta-model-sw', 'data-mg', uiState.modelGroup],
    ['#ag-ta-explorer-sw', 'data-emode', uiState.explorerMode]
  ];
  for (const [sel, attr, val] of specs) {
    panel.querySelectorAll(`${sel} .ag-ta-seg-btn`).forEach((b) => {
      b.classList.toggle('active', b.getAttribute(attr) === val);
    });
  }
  const en = isEn();
  const scopeWrap = panel.querySelector('#ag-ta-scope-sw');
  if (scopeWrap) {
    const st = dataState.payload?.stats || dataState.summary?.stats;
    const sc = st?.storeCounts;
    const hasCli = Boolean(st?.hasCliStore || (sc && sc.cli > 0));
    scopeWrap.hidden = !hasCli;
    const scopeLabels = {
      all: en ? 'All' : '全部',
      app: 'App',
      cli: 'CLI'
    };
    scopeWrap.querySelectorAll('.ag-ta-scope-btn').forEach((b) => {
      const k = b.getAttribute('data-scope') || 'all';
      b.classList.toggle('active', k === uiState.scope);
      const cnt = sc && typeof sc[k] === 'number' ? sc[k] : null;
      b.textContent = cnt !== null ? `${scopeLabels[k] || k} (${cnt})` : scopeLabels[k] || k;
    });
  }
  const modelDescEl = panel.querySelector('#ag-ta-model-desc');
  if (modelDescEl) {
    modelDescEl.textContent =
      uiState.modelGroup === 'pool'
        ? en
          ? 'Calls / Cache Hit / Usage / Est. API $ / Share'
          : '调用次数/缓存命中/消耗量/参考API价/占比'
        : en
          ? 'Calls / Cache Hit / Usage / Est. API $ / Share / Pool'
          : '调用次数/缓存命中/消耗量/参考API价/占比/配额池';
  }
  const hmWrap = panel.querySelector('#ag-ta-hm-wrap');
  const barsWrap = panel.querySelector('#ag-ta-bars-wrap');
  const sessWrap = panel.querySelector('#ag-ta-sessions-wrap');
  const projWrap = panel.querySelector('#ag-ta-projects-wrap');
  if (hmWrap) hmWrap.hidden = uiState.dailyMode !== 'heatmap';
  panel.querySelector('#ag-ta-hm-legend')?.setAttribute('data-hidden', uiState.dailyMode !== 'heatmap' ? '1' : '0');
  if (barsWrap) barsWrap.hidden = uiState.dailyMode !== 'bars';
  if (sessWrap) sessWrap.hidden = uiState.explorerMode !== 'sessions';
  if (projWrap) projWrap.hidden = uiState.explorerMode !== 'projects';

  const si = panel.querySelector('#ag-ta-search-input');
  if (si && si.value !== uiState.search) si.value = uiState.search;
  const ss = panel.querySelector('#ag-ta-sort-select');
  if (ss && ss.value !== uiState.sort) ss.value = uiState.sort;
  const cb = panel.querySelector('#ag-ta-lowcache-cb');
  if (cb && cb.checked !== uiState.onlyLowCache) cb.checked = uiState.onlyLowCache;
}

function renderExternalCliSection(panel) {
  const card = panel.querySelector('#ag-ta-extcli-card');
  const list = panel.querySelector('#ag-ta-extcli-list');
  const desc = panel.querySelector('#ag-ta-extcli-desc');
  if (!card || !list) return;
  const snap = dataState.extCli;
  const workers = Array.isArray(snap?.workers) ? snap.workers : [];
  if (workers.length === 0) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  const en = isEn();
  const runningN = Number(snap.activeCount) || 0;
  if (desc) {
    desc.textContent =
      runningN > 0
        ? en
          ? `${runningN} running external CLI worker${runningN > 1 ? 's' : ''}`
          : `${runningN} 个外部 CLI 任务正在运行`
        : en
          ? 'Recent external CLI tasks (last 5 minutes)'
          : '近期外部 CLI 任务记录（最近 5 分钟）';
  }
  const phaseLabel = (w) => {
    if (w.status === 'completed') return en ? 'Done' : '已完成';
    if (w.status === 'canceled') return en ? 'Canceled' : '已中止';
    if (w.status === 'failed') return en ? 'Failed' : '失败';
    const mapEn = { starting: 'Starting', thinking: 'Thinking', tool: 'Tool', responding: 'Writing' };
    const mapZh = { starting: '启动中', thinking: '思考中', tool: '执行工具', responding: '输出中' };
    return (en ? mapEn : mapZh)[w.phase] || (en ? 'Running' : '运行中');
  };
  list.innerHTML = workers
    .slice(0, 4)
    .map((w) => {
      const eng = w.engine === 'codex' ? 'Codex' : 'Claude';
      const tone = w.status === 'running' ? 'running' : w.status === 'completed' ? 'done' : 'err';
      const title =
        w.role && w.role.toLowerCase() !== `${w.engine} ${w.mode}` ? `${eng} · ${w.role}` : `${eng} (${w.mode})`;
      const metaParts = [phaseLabel(w), formatExtCliDur(w.durationMs)];
      if (w.toolCalls > 0) metaParts.push(en ? `${w.toolCalls} tools` : `${w.toolCalls}工具`);
      if (w.filesChangedCount > 0) metaParts.push(en ? `${w.filesChangedCount} files` : `${w.filesChangedCount}文件`);
      const totTok = (w.inputTokens || 0) + (w.cacheReadTokens || 0) + (w.outputTokens || 0);
      if (totTok > 0) metaParts.push(taFormatCompact(totTok));
      if (typeof w.costUsd === 'number' && w.costUsd > 0) metaParts.push(taFormatUsd(w.costUsd, { mode: 'cell' }));
      const subText = w.error || w.lastActivity || '';
      return (
        `<div class="ag-ta-extcli-row">` +
        `<div class="ag-ta-extcli-top">` +
        `<span class="ag-ta-extcli-title"><span class="ag-ta-dot" data-tone="${tone}" aria-hidden="true"></span>${esc(title)}<span class="ag-ta-badge ag-ta-mono">${esc(w.model || 'default')}</span></span>` +
        `<span class="ag-ta-extcli-meta ag-ta-num-font">${esc(metaParts.join(' · '))}</span>` +
        `</div>` +
        (subText ? `<div class="ag-ta-extcli-sub" data-err="${w.error ? '1' : '0'}" title="${esc(subText)}">${esc(subText)}</div>` : '') +
        `</div>`
      );
    })
    .join('');
}

function renderExplorerSections(panel, vm) {
  const en = isEn();
  const chipsEl = panel.querySelector('#ag-ta-project-chips');
  if (chipsEl) {
    const projList = vm?.scopeProjects || dataState.payload?.projects || [];
    chipsEl.innerHTML = [{ key: 'ALL', name: en ? 'All Projects' : '全部项目' }, ...projList]
      .map(
        (p) =>
          `<button type="button" class="ag-ta-chip ${uiState.selectedProject === p.key ? 'active' : ''}" data-proj-key="${esc(p.key)}">${esc(p.name)}</button>`
      )
      .join('');
  }
  const tbody = panel.querySelector('#ag-ta-sessions-tbody');
  if (tbody) {
    if (!vm || vm.sessions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="ag-ta-empty">${
        dataState.loading
          ? en
            ? 'Scanning local conversation databases…'
            : '正在扫描本地会话数据库…'
          : en
            ? 'No matching sessions for current filters'
            : '当前筛选条件下没有匹配的会话记录'
      }</td></tr>`;
    } else {
      const rowsHtml = [];
      for (const s of vm.sessions.slice(0, 80)) {
        const hasKids = s.children.length > 0;
        const isExp = uiState.expandedIds.has(s.id);
        const tot = Math.max(1, s.total);
        const inP = (s.inTok / tot) * 100;
        const cP = (s.cacheRead / tot) * 100;
        const oP = Math.max(0, 100 - inP - cP);
        const rateText = s.cacheRate !== null ? `${(s.cacheRate * 100).toFixed(1)}%` : '--';
        const subCnt = s.subagentChildCount ?? s.children.filter((x) => !x.isSideQuestion).length;
        const btwCnt = s.btwChildCount ?? s.children.filter((x) => x.isSideQuestion).length;
        let kidsBadgeText = '';
        if (subCnt > 0 && btwCnt > 0) {
          kidsBadgeText = en
            ? `+${subCnt} subagent${subCnt > 1 ? 's' : ''} · ${btwCnt} /btw`
            : `含 ${subCnt} 个子 Agent · ${btwCnt} 条支线`;
        } else if (subCnt > 0) {
          kidsBadgeText = en ? `+${subCnt} subagent${subCnt > 1 ? 's' : ''}` : `含 ${subCnt} 个子 Agent`;
        } else if (btwCnt > 0) {
          kidsBadgeText = en ? `+${btwCnt} /btw` : `含 ${btwCnt} 条支线 (/btw)`;
        }
        rowsHtml.push(
          `<tr><td class="ag-ta-sess-td"><div class="ag-ta-sess-cell">` +
            (hasKids
              ? `<button type="button" class="ag-ta-exp-btn" data-toggle-sub="${esc(s.id)}" aria-expanded="${isExp ? 'true' : 'false'}">${isExp ? '▾' : '▸'}</button>`
              : `<span class="ag-ta-exp-pad"></span>`) +
            `<div style="min-width:0;flex:1 1 auto;"><div class="ag-ta-sess-title" title="${esc(s.title)}">${esc(s.title)}</div><div class="ag-ta-sess-tags">` +
            `<span class="ag-ta-badge ag-ta-mono" title="${esc(s.projectName)}">${esc(s.projectName)}</span>` +
            (s.source === 'cli' ? `<span class="ag-ta-badge ag-ta-mono">CLI</span>` : '') +
            (kidsBadgeText ? `<span class="ag-ta-sub-badge">${esc(kidsBadgeText)}</span>` : '') +
            `<span class="ag-ta-mono" style="color:var(--ta-muted);font-size:11px;">${esc(s.id.slice(0, 8))}</span></div></div></div></td>` +
            `<td class="ag-ta-model-td"><div class="ag-ta-model-cell" title="${esc(s.primaryModel || '--')}">${esc(s.primaryModel || '--')}</div><div style="color:var(--ta-muted);font-size:11px;margin-top:2px;">${esc(taGetScenarioLabel(s.primaryScenario))}</div></td>` +
            `<td class="ag-ta-num ag-ta-num-font">${s.calls}</td>` +
            `<td class="ag-ta-num"><div class="ag-ta-num-font" style="font-weight:600;">${esc(taFormatMetricVal(s, uiState.metric))}</div>` +
            `<div class="ag-ta-mini-bar" title="${en ? `In ${taFormatCompact(s.inTok)} · Cache ${taFormatCompact(s.cacheRead)} · Out ${taFormatCompact(s.outTok)}` : `新入 ${taFormatCompact(s.inTok)} · 缓读 ${taFormatCompact(s.cacheRead)} · 出 ${taFormatCompact(s.outTok)}`}"><div class="ag-ta-seg-in" style="width:${inP}%"></div><div class="ag-ta-seg-cache" style="width:${cP}%"></div><div class="ag-ta-seg-out" style="width:${oP}%"></div></div></td>` +
            `<td class="ag-ta-num ag-ta-num-font"><span class="${s.lowCacheWarning ? 'ag-ta-lowcache' : ''}">${rateText}</span></td>` +
            `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ta-muted);">${esc(fmtLastActive(s.lastTs))}</td></tr>`
        );
        if (hasKids && isExp) {
          for (const c of s.children) {
            const rowKindLabel = c.isSideQuestion
              ? en
                ? 'Side Question'
                : '支线提问'
              : en
                ? 'Subagent'
                : '子轨迹';
            rowsHtml.push(
              `<tr class="ag-ta-subrow"><td class="ag-ta-sess-td" style="padding-left:24px;"><div style="display:flex;align-items:center;gap:6px;max-width:100%;min-width:0;"><span style="color:var(--ta-muted);">↳</span><span class="ag-ta-badge ag-ta-mono">${esc(c.isSideQuestion ? '/btw' : c.agentName)}</span><span style="color:var(--ta-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(c.title)}">${esc(c.title)}</span></div></td>` +
                `<td class="ag-ta-model-td" style="color:var(--ta-muted);"><div class="ag-ta-model-cell" title="${esc(c.primaryModel || '--')}">${esc(c.primaryModel || '--')}</div></td>` +
                `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ta-muted);">${c.calls}</td>` +
                `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ta-muted);">${esc(taFormatMetricVal(c, uiState.metric))}</td>` +
                `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ta-muted);">${c.cacheRate !== null ? `${(c.cacheRate * 100).toFixed(1)}%` : '--'}</td>` +
                `<td class="ag-ta-num ag-ta-num-font" style="color:var(--ta-muted);">${rowKindLabel}</td></tr>`
            );
          }
        }
      }
      tbody.innerHTML = rowsHtml.join('');
    }
  }
  const projWrap = panel.querySelector('#ag-ta-projects-wrap');
  if (projWrap) {
    if (!vm || vm.projectsSummary.length === 0) {
      projWrap.innerHTML = `<div class="ag-ta-empty" style="grid-column:1/-1;">${en ? 'No project data for current filters' : '当前筛选条件下无项目数据'}</div>`;
    } else {
      const projSum = Math.max(1, vm.projectsSummary.reduce((acc, p) => acc + taGetMetricVal(p, uiState.metric), 0));
      projWrap.innerHTML = vm.projectsSummary
        .map((p) => {
          const share = (taGetMetricVal(p, uiState.metric) / projSum) * 100;
          const rate = p.cacheRate !== null ? `${(p.cacheRate * 100).toFixed(1)}%` : '--';
          return (
            `<div class="ag-ta-proj-card" data-proj-card="${esc(p.key)}">` +
            `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><span class="ag-ta-mono" style="font-weight:600;font-size:13px;">${esc(p.name)}</span><span class="ag-ta-num-font" style="font-weight:600;color:var(--ta-fg);">${esc(taFormatMetricVal(p, uiState.metric))}</span></div>` +
            `<div class="ag-ta-track" style="margin:7px 0;"><div class="ag-ta-track-inner" style="width:${Math.max(4, share)}%;background-color:var(--ta-c1);"></div></div>` +
            `<div class="ag-ta-num-font" style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--ta-muted);"><span>${
              en
                ? `${p.sessionsCount} sess · ${p.subagentCount} sub · ${p.calls} calls`
                : `${p.sessionsCount} 会话 · ${p.subagentCount} 个子 Agent · ${p.calls} 次`
            }</span><span>${en ? `Cache ${rate} · ${share.toFixed(1)}%` : `缓存 ${rate} · 占 ${share.toFixed(1)}%`}</span></div>` +
            `<div style="margin-top:5px;font-size:11.5px;color:var(--ta-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${en ? 'Top model: ' : '主力模型：'}${esc(p.topModel || '--')}</div></div>`
          );
        })
        .join('');
    }
  }
}

function renderExplorerOnly() {
  const panel = getPanel();
  const vm = panel ? getOrComputeViewModel() : null;
  if (panel && vm) renderExplorerSections(panel, vm);
}

function renderPanel() {
  const panel = getPanel();
  if (!panel) return;
  const en = isEn();
  ensurePanelSkeleton(panel);
  bindPanelEventsOnce(panel);
  syncPanelSwitchers(panel);
  renderExternalCliSection(panel);

  const refreshBtn = panel.querySelector('#ag-ta-refresh-btn');
  if (refreshBtn) {
    refreshBtn.textContent = dataState.loading ? (en ? 'Refreshing…' : '刷新中…') : en ? 'Refresh' : '刷新';
    refreshBtn.disabled = Boolean(dataState.loading);
  }

  const banner = panel.querySelector('#ag-ta-status-banner');
  if (banner) {
    if (dataState.error) {
      banner.hidden = false;
      banner.setAttribute('data-kind', 'error');
      banner.textContent = dataState.error;
    } else if (dataState.loading && !dataState.payload) {
      banner.hidden = false;
      banner.removeAttribute('data-kind');
      banner.textContent = en
        ? 'Scanning local SQLite conversation trajectories…'
        : '正在从本地 SQLite 增量统计全部会话消耗…';
    } else {
      banner.hidden = true;
    }
  }

  const badge = panel.querySelector('#ag-ta-header-badge');
  const st = dataState.payload?.stats || dataState.summary?.stats;
  const elapsedMs = dataState.payload?.elapsedMs ?? dataState.summary?.elapsedMs;
  if (badge && st) {
    const sc = st.storeCounts;
    const hasCli = Boolean(st.hasCliStore || (sc && sc.cli > 0));
    const storePart = hasCli && sc ? ` (App ${sc.app} · CLI ${sc.cli})` : '';
    badge.textContent = en
      ? `${st.scannedDbs}/${st.dbCount} DBs${storePart} · ${st.totalCalls} calls · ${elapsedMs}ms`
      : `${st.scannedDbs}/${st.dbCount} 会话库${storePart} · ${st.totalCalls} 次调用 · ${elapsedMs}ms`;
  }

  const sortedSelectedDates = [...uiState.selectedDates].sort();
  const filterPills = [];
  if (uiState.scope !== 'all') {
    const scopeLbl = uiState.scope === 'cli' ? 'CLI' : 'App';
    filterPills.push(['scope', `${en ? 'Scope' : '范围'}: ${scopeLbl}`, '']);
  }
  if (sortedSelectedDates.length > 0 && sortedSelectedDates.length <= 4) {
    for (const dt of sortedSelectedDates) {
      filterPills.push(['date', `${en ? 'Date' : '日期'}: ${dt}`, dt]);
    }
  } else if (sortedSelectedDates.length > 4) {
    filterPills.push([
      'dates',
      en
        ? `Dates (${sortedSelectedDates.length}): ${sortedSelectedDates[0]} … ${sortedSelectedDates[sortedSelectedDates.length - 1]}`
        : `已选 ${sortedSelectedDates.length} 天：${sortedSelectedDates[0]} … ${sortedSelectedDates[sortedSelectedDates.length - 1]}`,
      ''
    ]);
  }
  if (uiState.selectedProject !== 'ALL') {
    const pName =
      dataState.payload?.projects?.find((p) => p.key === uiState.selectedProject)?.name || uiState.selectedProject;
    filterPills.push(['project', `${en ? 'Project' : '项目'}: ${pName}`, '']);
  }
  if (uiState.selectedModel) {
    const dispModel =
      uiState.modelGroup === 'pool' && uiState.selectedModel === 'Claude' ? 'Claude & GPT' : uiState.selectedModel;
    filterPills.push(['model', `${en ? 'Model' : '模型'}: ${dispModel}`, '']);
  }
  if (uiState.selectedScenario) {
    filterPills.push(['scenario', `${en ? 'Scenario' : '场景'}: ${taGetScenarioLabel(uiState.selectedScenario)}`, '']);
  }

  const fBar = panel.querySelector('#ag-ta-filters-bar');
  const fWrap = panel.querySelector('#ag-ta-filter-pills');
  const fClear = panel.querySelector('#ag-ta-clear-filters');
  if (fBar && fWrap) {
    const hasFilters = filterPills.length > 0;
    fBar.setAttribute('data-active', hasFilters ? '1' : '0');
    if (fClear) {
      fClear.disabled = !hasFilters;
      fClear.tabIndex = hasFilters ? 0 : -1;
    }
    fWrap.innerHTML = hasFilters
      ? filterPills
          .map(
            ([k, lbl, extraDt]) =>
              `<button type="button" class="ag-ta-filter-pill" data-clear-filter="${k}"${extraDt ? ` data-clear-date="${esc(extraDt)}"` : ''}><span>${esc(lbl)}</span><span style="opacity:0.65;">×</span></button>`
          )
          .join('')
      : `<span class="ag-ta-filter-placeholder">${
          en
            ? 'No active filters (click any date, model, scenario, or project below to cross-filter)'
            : '暂无筛选条件（点击下方日期、模型、场景或项目即可联动过滤）'
        }</span>`;
  }

  const vm = getOrComputeViewModel();
  if (!vm) return;

  const { kpi } = vm;
  const metricLabels = en
    ? { weighted: 'Equiv. Cost', total: 'Total Tokens', billable: 'Net New Usage', calls: 'API Calls' }
    : { weighted: '等效成本', total: '总 Token 数', billable: '净增消耗', calls: '调用次数' };
  const ratePct = kpi.cacheRate !== null ? (kpi.cacheRate * 100).toFixed(1) : '--';
  const rateTone = kpi.cacheRate !== null ? (kpi.cacheRate >= 0.8 ? 'ok' : 'warn') : '';
  const peakText = kpi.peakDay ? `${kpi.peakDay.date.slice(5)} (${taFormatMetricVal(kpi.peakDay, uiState.metric)})` : '--';
  const kpiCostValStr = taFormatUsd(kpi.costUsd || 0, { mode: 'pill' });

  panel.querySelector('#ag-ta-kpi-grid').innerHTML =
    `<div class="ag-ta-card"><div class="ag-ta-kpi-top"><div class="ag-ta-kpi-main"><div class="ag-ta-kpi-lbl">${esc(metricLabels[uiState.metric])}</div><div class="ag-ta-kpi-val ag-ta-num-font">${esc(taFormatMetricVal(kpi, uiState.metric))}</div></div><div class="ag-ta-cost-pill" data-ag-tip-kind="kpi-cost"><span class="ag-ta-cost-pill-lbl">${en ? '≈ API' : '折算约'}</span><span class="ag-ta-cost-pill-val ag-ta-num-font">${esc(kpiCostValStr)}</span></div></div><div class="ag-ta-kpi-sub ag-ta-num-font">${
      en
        ? `In ${taFormatCompact(kpi.inTok)} · Cache ${taFormatCompact(kpi.cacheRead)} · Out ${taFormatCompact(kpi.outTok)}`
        : `新入 ${taFormatCompact(kpi.inTok)} · 缓读 ${taFormatCompact(kpi.cacheRead)} · 出 ${taFormatCompact(kpi.outTok)}`
    }</div></div>` +
    `<div class="ag-ta-card"><div class="ag-ta-kpi-lbl">${en ? 'Avg Cache Hit Rate' : '平均缓存命中率'}</div><div class="ag-ta-kpi-val ag-ta-num-font" data-tone="${rateTone}">${ratePct === '--' ? '--' : `${ratePct}%`}</div><div class="ag-ta-kpi-sub">${
      en
        ? `Total In <span class="ag-ta-num-font">${taFormatCompact(kpi.inTok + kpi.cacheRead)}</span> · Think <span class="ag-ta-num-font">${taFormatCompact(kpi.thinkTok)}</span>`
        : `总输入 <span class="ag-ta-num-font">${taFormatCompact(kpi.inTok + kpi.cacheRead)}</span> · 思考 <span class="ag-ta-num-font">${taFormatCompact(kpi.thinkTok)}</span>`
    }</div></div>` +
    `<div class="ag-ta-card"><div class="ag-ta-kpi-lbl">${en ? 'Active Days &amp; Peak' : '活跃天数 &amp; 单日峰值'}</div><div class="ag-ta-kpi-val ag-ta-num-font">${kpi.activeDays} <span style="font-size:12px;font-weight:400;color:var(--ta-muted);">/ ${kpi.windowDays}${en ? 'd' : ' 天'}</span></div><div class="ag-ta-kpi-sub ag-ta-num-font">${en ? 'Peak ' : '峰值 '}${esc(peakText)}</div></div>` +
    `<div class="ag-ta-card"><div class="ag-ta-kpi-lbl">${en ? 'Coverage Scope' : '归因覆盖范围'}</div><div class="ag-ta-kpi-val ag-ta-num-font">${kpi.mainSessions} <span style="font-size:12px;font-weight:400;color:var(--ta-muted);">${en ? 'sessions' : '主会话'}</span></div><div class="ag-ta-kpi-sub">${
      en
        ? `<span class="ag-ta-num-font">${kpi.projectCount}</span> projects · <span class="ag-ta-num-font">${kpi.subagentCount}</span> subagents`
        : `覆盖 <span class="ag-ta-num-font">${kpi.projectCount}</span> 个项目 · 含 <span class="ag-ta-num-font">${kpi.subagentCount}</span> 个子 Agent`
    }</div></div>`;

  hideHmTooltip();
  hmDayByDate.clear();
  const monthsHtml = [];
  const colsHtml = [];
  const enMonthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let lastMonth = -1;
  for (const wk of vm.heatmap.weeks) {
    const firstDay = wk.find(Boolean);
    let mTxt = '';
    if (firstDay && firstDay.month !== lastMonth) {
      lastMonth = firstDay.month;
      mTxt = en ? enMonthShort[(firstDay.month - 1) % 12] || `M${firstDay.month}` : `${firstDay.month}月`;
    }
    monthsHtml.push(`<div class="ag-ta-hm-mlbl">${mTxt}</div>`);
    const cells = wk.map((d) => {
      if (!d) return '<div class="ag-ta-hm-pad"></div>';
      hmDayByDate.set(d.date, d);
      const cls = `ag-ta-hm-cell${d.selected ? ' selected' : ''}${!d.inRange && sortedSelectedDates.length === 0 ? ' out-range' : ''}`;
      return `<div class="${cls}" data-lvl="${d.level}" data-hm-date="${esc(d.date)}"></div>`;
    });
    colsHtml.push(`<div class="ag-ta-hm-col">${cells.join('')}</div>`);
  }
  panel.querySelector('#ag-ta-hm-months').innerHTML = monthsHtml.join('');
  panel.querySelector('#ag-ta-hm-grid').innerHTML = colsHtml.join('');

  const last14 = vm.heatmap.last14;
  const max14 = Math.max(1, ...last14.map((d) => taGetMetricVal(d, uiState.metric)));
  panel.querySelector('#ag-ta-bars-chart').innerHTML = last14
    .map((d) => {
      const val = taGetMetricVal(d, uiState.metric);
      const hPct = Math.max(val > 0 ? 6 : 2, Math.round((val / max14) * 100));
      const sum = Math.max(1, d.total);
      const inP = (d.inTok / sum) * 100;
      const cP = (d.cacheRead / sum) * 100;
      const oP = Math.max(0, 100 - inP - cP);
      return `<div class="ag-ta-bar-col ag-ta-date-bar ${d.selected ? 'selected' : ''}" data-bar-date="${esc(d.date)}" title="${esc(d.date)}: ${esc(taFormatMetricVal(d, uiState.metric))}"><div class="ag-ta-bar-val ag-ta-num-font">${esc(taFormatMetricVal(d, uiState.metric))}</div><div class="ag-ta-bar-stack" style="height:${hPct}%;"><div class="ag-ta-seg-out" style="height:${oP}%;"></div><div class="ag-ta-seg-cache" style="height:${cP}%;"></div><div class="ag-ta-seg-in" style="height:${inP}%;"></div></div><div class="ag-ta-bar-dt ag-ta-num-font">${esc(d.date.slice(8))}</div></div>`;
    })
    .join('');

  const avgStr =
    uiState.metric === 'calls'
      ? en
        ? `${Math.round(vm.avgDaily)} calls/d`
        : `${Math.round(vm.avgDaily)} 次/日`
      : `${taFormatCompact(vm.avgDaily)}${en ? '/d' : '/日'}`;
  const multiDateFooterHtml =
    sortedSelectedDates.length === 0
      ? `<span class="ag-ta-date-multi-hint">${
          en
            ? 'Last 26 weeks · Click dates to multi-select (union)'
            : '展示近 26 周 · 点击日期可多选合并统计'
        }</span>`
      : sortedSelectedDates.length === 1
        ? `<span class="ag-ta-date-multi-hint">${
            en
              ? `Selected: ${esc(sortedSelectedDates[0])} (click more to union)`
              : `已选 1 天：${esc(sortedSelectedDates[0])}（继续点击可多选合并）`
          }<button type="button" class="ag-ta-clear-btn" data-clear-filter="dates" style="margin-left:6px;padding:1px 6px;font-size:11px;">${en ? 'Reset' : '清空'}</button></span>`
        : `<span class="ag-ta-date-multi-hint">${
            en
              ? `${sortedSelectedDates.length} dates unioned (${esc(sortedSelectedDates[0])} … ${esc(sortedSelectedDates[sortedSelectedDates.length - 1])})`
              : `已多选合并 ${sortedSelectedDates.length} 天（${esc(sortedSelectedDates[0])} … ${esc(sortedSelectedDates[sortedSelectedDates.length - 1])}）`
          }<button type="button" class="ag-ta-clear-btn" data-clear-filter="dates" style="margin-left:6px;padding:1px 6px;font-size:11px;">${en ? 'Reset' : '清空'}</button></span>`;
  panel.querySelector('#ag-ta-daily-footer').innerHTML =
    `<div style="display:flex;flex-wrap:wrap;gap:14px;"><span>${en ? 'Current streak: ' : '当前连续活跃：'}<strong class="ag-ta-num-font" style="color:var(--ta-fg);">${vm.heatmap.streak}${en ? 'd' : ' 天'}</strong></span><span>${en ? 'Active daily avg: ' : '窗口内活跃日均：'}<strong class="ag-ta-num-font" style="color:var(--ta-fg);">${avgStr}</strong></span></div>` +
    multiDateFooterHtml;

  const modelListEl = panel.querySelector('#ag-ta-model-list');
  if (modelListEl) {
    modelListEl.classList.toggle('ag-ta-list--model', uiState.modelGroup === 'model');
    modelListEl.classList.toggle('ag-ta-list--pool', uiState.modelGroup !== 'model');
    if (vm.models.length === 0) {
      modelListEl.innerHTML = `<div class="ag-ta-empty">${en ? 'No model records for current filters' : '当前筛选下无模型记录'}</div>`;
    } else {
      const mSum = Math.max(1, vm.models.reduce((acc, m) => acc + taGetMetricVal(m, uiState.metric), 0));
      const mMax = Math.max(1, ...vm.models.map((m) => taGetMetricVal(m, uiState.metric)));
      const isModelGroup = uiState.modelGroup === 'model';
      const claudePoolTip = en ? 'Claude & GPT shared quota pool' : 'Claude 与 GPT 共享配额池';
      modelListEl.innerHTML = vm.models
        .map((m) => {
          const val = taGetMetricVal(m, uiState.metric);
          const tot = Math.max(1, m.total);
          const inW = (m.inTok / tot) * 100;
          const cacheW = (m.cacheRead / tot) * 100;
          const thinkW = (m.thinkTok / tot) * 100;
          const respW = Math.max(0, 100 - inW - cacheW - thinkW);
          const rateStr = m.cacheRate !== null ? `${Math.round(m.cacheRate * 100)}%` : '--';
          const rowTitleText = !isModelGroup && m.key === 'Claude' ? 'Claude & GPT' : m.key;
          const rowHoverTip = !isModelGroup && m.key === 'Claude' ? claudePoolTip : rowTitleText;
          const poolBadgeLabel = m.pool === 'Claude' ? 'Claude/GPT' : m.pool;
          const poolBadgeTip = m.pool === 'Claude' ? claudePoolTip : m.pool;
          const callsCompact = m.calls >= 1000 ? `${Number((m.calls / 1000).toFixed(1))}k` : `${m.calls}`;
          const mCostStr = `≈${taFormatUsd(m.costUsd || 0, { mode: 'cell' })}`;
          return (
            `<div class="ag-ta-row-btn ${uiState.selectedModel === m.key ? 'active' : ''}" data-model-key="${esc(m.key)}">` +
            `<div class="ag-ta-row-top">` +
            `<div class="ag-ta-row-lead"><div class="ag-ta-row-name"><span title="${esc(rowHoverTip)}">${esc(rowTitleText)}</span></div><span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted ag-ta-row-calls">${en ? callsCompact : `${callsCompact}次`}</span></div>` +
            `<div class="ag-ta-row-nums">` +
            `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted">${rateStr}</span>` +
            `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-strong">${esc(taFormatMetricVal(m, uiState.metric))}</span>` +
            `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-cost-cell" data-ag-tip-kind="model-cost" data-ag-tip-key="${esc(m.key)}">${esc(mCostStr)}</span>` +
            `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted">${((val / mSum) * 100).toFixed(1)}%</span>` +
            (isModelGroup ? `<span class="ag-ta-badge ag-ta-pool-badge" title="${esc(poolBadgeTip)}">${esc(poolBadgeLabel)}</span>` : '') +
            `</div></div>` +
            `<div class="ag-ta-track"><div class="ag-ta-track-inner" style="width:${Math.max(4, (val / mMax) * 100)}%;"><div class="ag-ta-seg-in" style="width:${inW}%;"></div><div class="ag-ta-seg-cache" style="width:${cacheW}%;"></div><div class="ag-ta-seg-think" style="width:${thinkW}%;"></div><div class="ag-ta-seg-out" style="width:${respW}%;"></div></div></div></div>`
          );
        })
        .join('');
    }
  }

  const scenListEl = panel.querySelector('#ag-ta-scenario-list');
  if (scenListEl) {
    if (vm.scenarios.length === 0) {
      scenListEl.innerHTML = `<div class="ag-ta-empty">${en ? 'No scenario records for current filters' : '当前筛选下无场景记录'}</div>`;
    } else {
      const sSum = Math.max(1, vm.scenarios.reduce((acc, s) => acc + taGetMetricVal(s, uiState.metric), 0));
      const sMax = Math.max(1, ...vm.scenarios.map((s) => taGetMetricVal(s, uiState.metric)));
      scenListEl.innerHTML = vm.scenarios
        .map((s) => {
          const meta = TA_SCENARIO_META[s.key] || { color: 'var(--ta-c6)' };
          const scenLabel = taGetScenarioLabel(s.key);
          const scenDesc = taGetScenarioDesc(s.key);
          const val = taGetMetricVal(s, uiState.metric);
          const extra = s.subAgents.length > 0 ? ` (${s.subAgents.join(', ')})` : '';
          const sCallsCompact = s.calls >= 1000 ? `${Number((s.calls / 1000).toFixed(1))}k` : `${s.calls}`;
          return (
            `<div class="ag-ta-row-btn ${uiState.selectedScenario === s.key ? 'active' : ''}" data-scen-key="${esc(s.key)}">` +
            `<div class="ag-ta-row-top">` +
            `<div class="ag-ta-row-lead"><div class="ag-ta-row-name"><span class="ag-ta-swatch" style="background-color:${meta.color};"></span><span class="ag-ta-row-label" title="${esc(scenLabel + extra)}">${esc(scenLabel + extra)}</span></div><span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted ag-ta-row-calls">${en ? sCallsCompact : `${sCallsCompact}次`}</span></div>` +
            `<div class="ag-ta-row-nums">` +
            `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-strong">${esc(taFormatMetricVal(s, uiState.metric))}</span>` +
            `<span class="ag-ta-num-cell ag-ta-num-font ag-ta-num-muted">${((val / sSum) * 100).toFixed(1)}%</span>` +
            `</div></div>` +
            `<div class="ag-ta-track"><div class="ag-ta-track-inner" style="width:${Math.max(4, (val / sMax) * 100)}%;background-color:${meta.color};"></div></div>` +
            `<div class="ag-ta-row-desc">${esc(scenDesc)}</div></div>`
          );
        })
        .join('');
    }
  }

  renderExplorerSections(panel, vm);
}

// ============================================================================
// MCP App SDK Wiring (@modelcontextprotocol/ext-apps)
// ============================================================================

const app = new App(APP_INFO, {});

function applyHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (!uiState.userOverrodeLang && typeof ctx.locale === 'string' && ctx.locale.trim()) {
    const nextLang = /^en\b/i.test(ctx.locale.trim()) ? 'en' : 'zh';
    if (nextLang !== uiState.lang) {
      uiState.lang = nextLang;
      document.documentElement.lang = nextLang === 'en' ? 'en' : 'zh-CN';
      renderPanel();
    }
  }
}

function applyToolInputArgs(args) {
  if (!args || typeof args !== 'object') return false;
  let channelChanged = false;
  if (typeof args.days === 'number' && VALID_RANGES.has(args.days)) {
    uiState.rangeDays = args.days;
  }
  if (args.channel === 'stable' || args.channel === 'insiders') {
    if (args.channel !== uiState.channel) {
      uiState.channel = args.channel;
      channelChanged = true;
    }
  }
  if (args.lang === 'en' || args.lang === 'zh') {
    uiState.lang = args.lang;
    uiState.userOverrodeLang = true;
    document.documentElement.lang = args.lang === 'en' ? 'en' : 'zh-CN';
  }
  if (args.scope === 'all' || args.scope === 'app' || args.scope === 'cli') {
    uiState.scope = args.scope;
  }
  if (Array.isArray(args.dates)) {
    uiState.selectedDates = new Set(
      args.dates.map((d) => String(d || '').trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    );
  }
  return channelChanged;
}

function syncExtCliPollTimer() {
  if (extCliPollTimer) {
    clearInterval(extCliPollTimer);
    extCliPollTimer = null;
  }
  if ((dataState.extCli?.activeCount || 0) > 0) {
    extCliPollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchExtCliStatus();
      }
    }, 10000);
  }
}

async function fetchExtCliStatus() {
  if (!dataState.connected) return;
  try {
    const res = await app.callServerTool({ name: 'cli_status', arguments: {} });
    const snap = res?.structuredContent;
    if (snap && typeof snap === 'object' && Array.isArray(snap.workers)) {
      dataState.extCli = snap;
      const panel = getPanel();
      if (panel) renderExternalCliSection(panel);
      syncExtCliPollTimer();
    }
  } catch {
    // Graceful no-op if external CLI probe is unavailable
  }
}

async function fetchAnalytics(force = false) {
  if (!dataState.connected) return;
  if (dataState.loading && !force) return;
  dataState.loading = true;
  dataState.error = null;
  renderPanel();
  try {
    const res = await app.callServerTool({
      name: 'query_usage',
      arguments: {
        days: 365,
        force,
        channel: uiState.channel
      }
    });
    if (res?.isError) {
      const msg = res?.content?.[0]?.text || (isEn() ? 'Failed to load Token Analytics' : '加载 Token 统计失败');
      throw new Error(msg);
    }
    const payload = res?.structuredContent;
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.facts)) {
      throw new Error(isEn() ? 'Invalid analytics response payload' : '返回的统计数据格式无效');
    }
    dataState.payload = payload;
    const sc = payload?.stats?.storeCounts;
    const hasCli = Boolean(payload?.stats?.hasCliStore || (sc && sc.cli > 0));
    if (!hasCli && uiState.scope !== 'all') {
      uiState.scope = 'all';
    }
    dataState.userPricingEntries = parseUserPricingEntries(payload?.pricing?.overrides);
    dataState.pricingMemo = new Map();
    cachedBaseVm = { key: '', payloadRef: null, vm: null };
    dataState.fetchedAt = Date.now();
    lastFetchedChannel = uiState.channel;
  } catch (err) {
    dataState.error = String(err?.message || err || (isEn() ? 'Failed to fetch Token Analytics' : '获取 Token 统计失败'));
  } finally {
    dataState.loading = false;
    renderPanel();
  }
}

// Register all host event handlers BEFORE calling app.connect()
app.ontoolinput = (params) => {
  const channelChanged = applyToolInputArgs(params?.arguments);
  renderPanel();
  if (dataState.connected && channelChanged) {
    void fetchAnalytics(false);
  }
};

app.ontoolresult = (result) => {
  if (result?.structuredContent && typeof result.structuredContent === 'object') {
    dataState.summary = result.structuredContent;
    if (typeof result.structuredContent.rangeDays === 'number' && VALID_RANGES.has(result.structuredContent.rangeDays)) {
      uiState.rangeDays = result.structuredContent.rangeDays;
    }
  }
  renderPanel();
  if (dataState.connected && (!initialFetchStarted || lastFetchedChannel !== uiState.channel)) {
    initialFetchStarted = true;
    void fetchAnalytics(false);
    void fetchExtCliStatus();
  }
};

app.ontoolcancelled = () => {
  dataState.loading = false;
  renderPanel();
};

app.onhostcontextchanged = (ctx) => {
  applyHostContext(ctx);
};

async function boot() {
  renderPanel();
  try {
    await app.connect();
    dataState.connected = true;
    applyHostContext(app.getHostContext());
    if (!initialFetchStarted) {
      initialFetchStarted = true;
      void fetchAnalytics(false);
      void fetchExtCliStatus();
    }
  } catch (err) {
    dataState.error = String(err?.message || err || 'Failed to connect MCP App host');
    renderPanel();
  }
}

void boot();
