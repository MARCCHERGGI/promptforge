#!/usr/bin/env node
/**
 * PromptForge MCP server — exposes prompt-sharpening as a tool any MCP client can call.
 * The hook is the recommended surface (it fires automatically); this is for clients
 * where you want to sharpen a prompt on demand.
 *
 *   Tool: forge_prompt({ prompt })  ->  the sharpened brief + routing guidance
 *
 * Requires the MCP SDK:  npm install @modelcontextprotocol/sdk
 * Register in your MCP client config as:  node /path/to/promptforge/mcp/server.mjs
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

function forge(promptRaw) {
  const trimmed = (promptRaw || '').trim();
  if (!trimmed) return 'Empty prompt — nothing to sharpen.';
  const Lc = trimmed.toLowerCase();
  const wc = trimmed.split(/\s+/).length;
  const ambiguous =
    /\b(it|that|this|those|them|the thing|the one)\b/i.test(trimmed) ||
    /\b(fix|improve|better|smarter|optimi[sz]e|polish|tweak|handle)\b/i.test(trimmed) || wc <= 4;
  const concrete = /([\/\\][\w.-]+|\.\w{1,4}\b|:\d+|`[^`]+`)/.test(trimmed);

  const powers = [];
  if (/\b(build|create|implement|design|feature|page|system|refactor)\b/.test(Lc)) powers.push('plan first → implement → verify it runs');
  if (/\b(fix|debug|broken|error|failing|bug|not working)\b/.test(Lc)) powers.push('find the root cause, then verify the fix runs');
  if (/\b(should i|which|\bvs\b|decide|trade ?off|compare)\b/.test(Lc)) powers.push("weigh options explicitly, don't single-stream");
  if (/\b(research|latest|investigate|explore|survey|landscape)\b/.test(Lc)) powers.push('parallel research: several subagents in one message');
  if (/\b(force[- ]?push|rm -rf|drop table|prod|delete)\b/.test(Lc)) powers.push('⚠ hard to reverse — weigh blast radius before acting');

  if (!ambiguous && (concrete || wc > 28)) {
    return `SHARPENED ≈ "${trimmed}"\n\nThis prompt is already specific — act on it directly.${powers.length ? '\nFor this one: ' + powers[0] + '.' : ''} Complete it in one pass, then verify.`;
  }
  return [
    `RAW        | ${trimmed}`,
    `READS AS   | resolve typos + shorthand; bind every vague "it/that/the thing" to a concrete referent`,
    `GAPS       | name what's missing — audience · goal · success criteria · constraints — fill the obvious, ask only if blocked`,
    `SHARPENED  | <the tightened, testable version of the request — act on THIS, not the raw text>`,
    `ROUTE      | ${powers[0] || 'pick the execution path that fits, + the check that proves it worked'}`,
    powers.length > 1 ? `POWER      | ${powers.slice(0, 3).join(' · ')}` : null,
    `CHECK      | sharpen the intent, don't hijack it`,
  ].filter(Boolean).join('\n');
}

const server = new Server({ name: 'promptforge', version: '0.1.0' }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [{
    name: 'forge_prompt',
    description: 'Sharpen a rough prompt into a tight, testable brief with routing guidance before acting on it.',
    inputSchema: {
      type: 'object',
      properties: { prompt: { type: 'string', description: 'The rough prompt to sharpen.' } },
      required: ['prompt'],
    },
  }],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  if (req.params.name !== 'forge_prompt') throw new Error(`Unknown tool: ${req.params.name}`);
  return { content: [{ type: 'text', text: forge(req.params.arguments?.prompt) }] };
});

await server.connect(new StdioServerTransport());
