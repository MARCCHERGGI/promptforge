#!/usr/bin/env node
/**
 * promptforge-distill — the learning loop. Reads the feedback log the hook writes and
 * distills it into a tiny lessons file the hook injects on vague prompts.
 *
 * Run it on a schedule (cron / Task Scheduler) or by hand:  node promptforge-distill.mjs
 *
 * It computes your ONE-SHOT RATE — the share of substantive prompts that did NOT trigger
 * a correction next turn. That's the real signal: fewer corrections = fewer round-trips.
 * Curated "·" lessons are PRESERVED; only the stats header is refreshed. To teach it a
 * lesson, add a "· <short avoid-this note>" line to lessons.txt yourself.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const STATE = process.env.PROMPTFORGE_HOME
  ? join(process.env.PROMPTFORGE_HOME, 'promptforge')
  : join(homedir(), '.claude', 'promptforge');
const FEEDBACK = join(STATE, 'feedback.jsonl');
const LESSONS = join(STATE, 'lessons.txt');
mkdirSync(STATE, { recursive: true });

let total = 0, subTotal = 0, subMiss = 0;
const cues = {};
const depth = { light: 0, concise: 0, full: 0 };
const recent = [];
if (existsSync(FEEDBACK)) {
  const rows = readFileSync(FEEDBACK, 'utf8').trim().split('\n').filter(Boolean);
  for (const ln of rows) {
    try {
      const o = JSON.parse(ln);
      total++;
      if (depth[o.depth] != null) depth[o.depth]++;
      const sub = o.depth === 'concise' || o.depth === 'full';
      if (sub) subTotal++;
      if (o.correction) { if (sub) subMiss++; if (o.cue) cues[o.cue] = (cues[o.cue] || 0) + 1; }
    } catch {}
  }
  for (const ln of rows.slice(-120)) {
    try { const o = JSON.parse(ln); if (o.depth === 'concise' || o.depth === 'full') recent.push(!!o.correction); } catch {}
  }
}
const oneShot = subTotal ? ((1 - subMiss / subTotal) * 100).toFixed(0) : '—';
const rec = recent.slice(-40);
const oneShotRecent = rec.length ? ((1 - rec.filter(Boolean).length / rec.length) * 100).toFixed(0) : '—';
const topCues = Object.entries(cues).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => `"${c}" ×${n}`);

// preserve curated lessons, refresh only the header
let curated = [];
if (existsSync(LESSONS)) curated = readFileSync(LESSONS, 'utf8').split('\n').filter(l => l.trim().startsWith('·'));
const header = `# promptforge lessons · ${new Date().toISOString().slice(0, 16)} · 1-shot ${oneShot}% (recent ${oneShotRecent}%) over ${subTotal} substantive prompts · depth L${depth.light}/C${depth.concise}/F${depth.full}` + (topCues.length ? ` · top correction cues ${topCues.join(', ')}` : '');
writeFileSync(LESSONS, header + '\n' + (curated.join('\n') || '· (add your own avoid-this-misread lessons here, one per line, starting with ·)') + '\n');

console.log(`promptforge-distill: ${total} prompts · 1-shot ${oneShot}% (recent ${oneShotRecent}%) · ${curated.length} curated lessons kept`);
