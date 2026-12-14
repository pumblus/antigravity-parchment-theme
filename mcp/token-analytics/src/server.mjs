#!/usr/bin/env node
/**
 * Token Analytics & Usage MCP App Stdio Server (Source).
 * Bundled by scripts/build-mcp-app.mjs into mcp/token-analytics/server.mjs
 * with @modelcontextprotocol/sdk inlined and ./engine.mjs + node:* kept external.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js';
import {
  ENGINE_VERSION,
  buildAnalyticsSummary,
  createTokenAnalyticsEngine,
  taFormatUsd
} from './engine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const APP_RESOURCE_URI = 'ui://token-analytics/app.html';
export const APP_MIME_TYPE = 'text/html;profile=mcp-app';

function parseCliArgs(argv) {
  const opts = {
    dataDir: '',
    htmlPath: '',
    conversationsDir: '',
    cliConversationsDir: '',
    configPath: '',
    extCliStateFile: '',
    channel: 'stable'
  };
  const takeValue = (args, idx, prefix) => {
    const arg = args[idx];
    if (arg.startsWith(`${prefix}=`)) return { val: arg.slice(prefix.length + 1), step: 0 };
    if (arg === prefix && idx + 1 < args.length) return { val: args[idx + 1], step: 1 };
    return null;
  };
  for (let i = 0; i < argv.length; i += 1) {
    let m =
      takeValue(argv, i, '--data-dir') ||
      takeValue(argv, i, '--data_dir');
    if (m) {
      opts.dataDir = m.val;
      i += m.step;
      continue;
    }
    m = takeValue(argv, i, '--html');
    if (m) {
      opts.htmlPath = m.val;
      i += m.step;
      continue;
    }
    m = takeValue(argv, i, '--conversations-dir') || takeValue(argv, i, '--conversations_dir');
    if (m) {
      opts.conversationsDir = m.val;
      i += m.step;
      continue;
    }
    m = takeValue(argv, i, '--cli-conversations-dir') || takeValue(argv, i, '--cli_conversations_dir');
    if (m) {
      opts.cliConversationsDir = m.val;
      i += m.step;
      continue;
    }
    m = takeValue(argv, i, '--config-path');
    if (m) {
      opts.configPath = m.val;
      i += m.step;
      continue;
    }
    m = takeValue(argv, i, '--ext-cli-state');
    if (m) {
      opts.extCliStateFile = m.val;
      i += m.step;
      continue;
    }
    m = takeValue(argv, i, '--channel');
    if (m) {
      opts.channel = m.val === 'insiders' ? 'insiders' : 'stable';
      i += m.step;
    }
  }
  return opts;
}

function formatCompactTokens(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(Math.round(n));
}

function buildOpenSummaryText(summary) {
  const ws = summary.windowSummary || {};
  const rangeLabel = summary.rangeDays >= 365 ? 'All' : `${summary.rangeDays}d`;
  const cachePart = ws.cacheRatePct !== null && ws.cacheRatePct !== undefined ? `${ws.cacheRatePct}% cache hit` : 'no cache data';
  const costStr = ws.costFormatted || taFormatUsd(ws.costUsd || 0, { mode: 'pill' });
  return `Token Analytics (${rangeLabel}): ${ws.conversations || 0} conversations, ${ws.calls || 0} calls, ${formatCompactTokens(ws.total || 0)} total tokens (${cachePart}), est. API cost ≈ ${costStr}.`;
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const resolvedHtmlPath = cli.htmlPath
    ? path.resolve(cli.htmlPath)
    : process.env.TOKEN_ANALYTICS_APP_HTML
      ? path.resolve(process.env.TOKEN_ANALYTICS_APP_HTML)
      : path.join(__dirname, 'app.html');

  const engine = createTokenAnalyticsEngine({
    dataDir: cli.dataDir,
    conversationsDir: cli.conversationsDir,
    cliConversationsDir: cli.cliConversationsDir,
    channel: cli.channel,
    configPath: cli.configPath,
    extCliStateFile: cli.extCliStateFile
  });

  const server = new Server(
    {
      name: 'antigravity-token-analytics',
      version: ENGINE_VERSION
    },
    {
      capabilities: {
        resources: {},
        tools: {}
      }
    }
  );

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [
      {
        uri: APP_RESOURCE_URI,
        name: 'Token Analytics App',
        description: 'Interactive Token Analytics & Usage dashboard (local read-only SQLite analytics)',
        mimeType: APP_MIME_TYPE,
        _meta: {
          ui: {
            prefersBorder: false
          }
        }
      }
    ]
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const uri = request.params?.uri;
    if (uri !== APP_RESOURCE_URI) {
      throw new Error(`Unknown resource URI: ${uri}`);
    }
    const html = await fs.promises.readFile(resolvedHtmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_RESOURCE_URI,
          mimeType: APP_MIME_TYPE,
          text: html,
          _meta: {
            ui: {
              prefersBorder: false
            }
          }
        }
      ]
    };
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'open_usage',
        title: 'Token Analytics',
        description:
          'Open the Token Analytics & Usage dashboard (offline read-only local SQLite scan, API cost estimate, /btw side-question breakdown, and external CLI worker status). All arguments are optional.',
        inputSchema: {
          type: 'object',
          properties: {
            days: {
              type: 'integer',
              minimum: 1,
              maximum: 365,
              description: 'Initial time range in days (1, 7, 30, 90, or 365 for all). Defaults to 30.'
            },
            channel: {
              type: 'string',
              enum: ['stable', 'insiders'],
              description: 'Antigravity data channel (stable or insiders). Defaults to stable.'
            },
            lang: {
              type: 'string',
              enum: ['zh', 'en'],
              description: 'Optional initial UI language override.'
            },
            scope: {
              type: 'string',
              enum: ['all', 'app', 'cli'],
              description: 'Optional data store scope filter (all, app, or cli).'
            },
            dates: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional list of YYYY-MM-DD dates for union filtering.'
            }
          },
          additionalProperties: false
        },
        _meta: {
          ui: {
            resourceUri: APP_RESOURCE_URI
          },
          'com.google.antigravity/ui': {
            entrypoints: [
              { type: 'global', title: 'Token Analytics' },
              { type: 'aux_pane', title: 'Token Analytics' }
            ]
          }
        }
      },
      {
        name: 'query_usage',
        title: 'Query Token Analytics',
        description: 'App-only tool returning the full offline Token Analytics dataset from local SQLite conversation DBs.',
        inputSchema: {
          type: 'object',
          properties: {
            days: {
              type: 'integer',
              minimum: 1,
              maximum: 36500,
              description: 'Maximum days to include (default 365).'
            },
            force: {
              oneOf: [{ type: 'boolean' }, { type: 'string', enum: ['hard'] }],
              description: 'Pass true for incremental refresh or "hard" to bypass disk cache and recompute.'
            },
            channel: {
              type: 'string',
              enum: ['stable', 'insiders'],
              description: 'Antigravity channel (stable or insiders).'
            },
            scope: {
              type: 'string',
              enum: ['all', 'app', 'cli'],
              description: 'Optional data store scope filter (all, app, or cli).'
            },
            dates: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional list of YYYY-MM-DD dates for union filtering.'
            }
          },
          additionalProperties: false
        },
        _meta: {
          ui: {
            visibility: ['app']
          }
        }
      },
      {
        name: 'cli_status',
        title: 'Get External CLI Status',
        description: 'App-only tool returning read-only model-dispatch external CLI worker status.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false
        },
        _meta: {
          ui: {
            visibility: ['app']
          }
        }
      }
    ]
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params?.name;
    const args =
      request.params?.arguments && typeof request.params.arguments === 'object'
        ? request.params.arguments
        : {};

    try {
      if (name === 'open_usage') {
        const rangeDays = Number.isInteger(args.days) && args.days > 0 ? Math.min(365, args.days) : 30;
        const reqChannel = args.channel === 'insiders' ? 'insiders' : cli.channel;
        const payload = await engine.queryTokenAnalytics({
          maxDays: 365,
          force: false,
          channel: reqChannel,
          scope: args.scope,
          dates: args.dates
        });
        const summary = buildAnalyticsSummary(payload, {
          days: rangeDays,
          scope: args.scope,
          dates: args.dates
        });
        return {
          content: [{ type: 'text', text: buildOpenSummaryText(summary) }],
          structuredContent: summary
        };
      }

      if (name === 'query_usage') {
        const maxDays = Number.isInteger(args.days) && args.days > 0 ? args.days : 365;
        const force = args.force === 'hard' ? 'hard' : Boolean(args.force);
        const reqChannel = args.channel === 'insiders' ? 'insiders' : cli.channel;
        const payload = await engine.queryTokenAnalytics({
          maxDays,
          force,
          channel: reqChannel,
          scope: args.scope,
          dates: args.dates
        });
        return {
          content: [
            {
              type: 'text',
              text: `Scanned ${payload.stats.scannedDbs}/${payload.stats.dbCount} DBs (${payload.stats.totalCalls} calls) in ${payload.elapsedMs}ms.`
            }
          ],
          structuredContent: payload
        };
      }

      if (name === 'cli_status') {
        const snap = engine.getExternalCliStatus();
        return {
          content: [
            {
              type: 'text',
              text:
                snap.workers.length > 0
                  ? `External CLI: ${snap.activeCount} running, ${snap.workers.length} visible worker(s).`
                  : 'External CLI: idle (no active or recent workers).'
            }
          ],
          structuredContent: snap
        };
      }

      return {
        isError: true,
        content: [{ type: 'text', text: `Unknown tool: ${name}` }]
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: err?.message || String(err) }]
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`[token-analytics-mcp] fatal: ${err?.stack || err}\n`);
  process.exit(1);
});
