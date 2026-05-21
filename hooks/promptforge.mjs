#!/usr/bin/env node
/**
 * PromptForge — a Claude Code UserPromptSubmit hook that sharpens every prompt
 * before Claude acts on it. Zero API calls, zero config, fail-open.
 *
 * What it does, all from one hook slot:
 *   1. ENHANCE-FIRST — on every non-empty prompt, tells Claude to lead its reply
 *      with a sharpened restatement and act on THAT, not the raw text.
 *   2. ADAPTIVE DEPTH — scales the work to ambiguity, not length: a one-liner for
 *      already-crisp prompts, a full restate-block only when the prompt is vague.
 *      (So it never becomes wallpaper on clear prompts.)
 *   3. CAPABILITY ROUTING — detects which of Claude Code's strengths a prompt
 *      warrants (plan-first, parallel subagents, verification, extended thinking)
 *      and names them, so big tasks engage the right machinery.
 *   4. COMMAND ROUTING — scans YOUR OWN ~/.claude/commands and surfaces the slash
 *      commands that fit the prompt. It learns your setup; nothing hardcoded.
 *   5. LEARNING LOOP — logs when a prompt looks like a correction of the last turn,
 *      so `promptforge-distill` can turn recurring misreads into avoid-this lessons.
 *
 * It NEVER replaces your words (UserPromptSubmit can only append context). It makes
 * the model treat the sharpened reading as the brief. Any error => silent pass-through.
 *
 * Install: see README. TL;DR — register in ~/.claude/settings.json under
 * hooks.UserPromptSubmit, or run `node install.mjs`.
 */

import { readFileSync, appendFileSync, existsSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// ── config ────────────────────────────────────────────────────────────────────
const HOME = process.env.PROMPTFORGE_HOME || join(homedir(), '.claude');
const COMMANDS_DIR = join(HOME, 'commands');
const STATE_DIR = join(HOME, 'promptforge');
const LESSONS = join(STATE_DIR, 'lessons.txt');
const FEEDBACK = join(STATE_DIR, 'feedback.jsonl');

let payload = {};
try { payload = JSON.parse(readFileSync(0, 'utf8')); } catch {}
const raw = (payload.prompt || '').toString();
const trimmed = raw.trim();

const pass = () => { process.stdout.write('{}'); process.exit(0); };
if (!trimmed) pass(); // only genuinely empty input is skipped

// ── 1. ADAPTIVE DEPTH — scale the block to ambiguity, not length ───────────────
const isSlash = trimmed.startsWith('/');
const isTrivial = /^(y|n|yes|no|ok|okay|k|go|stop|sure|thanks|ty|yep|nope|yup|nah|do it|ship it|nice|perfect|cool|continue|next)\.?$/i.test(trimmed);
const wc = trimmed.split(/\s+/).length;
const Lc = trimmed.toLowerCase();

const ambiguous =
  /\b(it|that|this|those|them|the thing|the one|the stuff)\b/i.test(trimmed) ||
  /\b(fix|improve|enhance|make .*\bbetter\b|better|smarter|optimi[sz]e|polish|tweak|redo|handle|sort out|clean up)\b/i.test(trimmed) ||
  wc <= 4;
const concrete =
  /([\/\\][\w.-]+|\b[\w-]+\.(mjs|js|ts|tsx|jsx|py|rb|go|rs|java|json|md|css|html|sh|yml|yaml|sql|txt|env)\b|:\d+|`[^`]+`|"[^"]{3,}"|line \d+)/i.test(trimmed);

let depth;
if (isSlash || isTrivial || trimmed.length < 12) depth = 'light';
else if (!ambiguous && (concrete || wc > 28)) depth = 'concise';
else depth = 'full';

// ── 2. LEARNING SIGNAL — is THIS prompt correcting the previous turn? ──────────
const CORRECTION = /^(no\b|nope|not (that|what|quite|like)|i meant|i said|that'?s not|thats not|that'?s wrong|wrong\b|actually,? |you misunderstood|misread|not like that|re-?do|try again|i did ?n'?t mean|that isn'?t)/i;
const looksCorrection = CORRECTION.test(trimmed);

// ── 3. DISTILLED LESSONS (full depth only — keeps the hot path fast) ───────────
let lessonsLine = '';
if (depth === 'full') {
  try {
    const ls = readFileSync(LESSONS, 'utf8')
      .split('\n').filter(l => l.startsWith('·')).slice(0, 5)
      .map(l => l.replace(/^·\s*/, '')).join(' | ');
    if (ls) lessonsLine = `\nLESSONS    | avoid past misreads → ${ls}`;
  } catch {}
}

// ── 4. CAPABILITY ROUTER — which of Claude Code's strengths this prompt warrants ─
// Scaled to the task — never bludgeons trivia (that's slow theater, not better output).
const powers = [];
if (/\b(force[- ]?push|drop table|delete\b|\bprod(uction)?\b|live mode|rm -rf|migrat)\b/.test(Lc)) powers.push('weigh the safety/blast-radius BEFORE acting — this is hard to reverse');
if (/\b(build|create|implement|design|app|feature|page|system|refactor|rewrite|architect)\b/.test(Lc)) powers.push('plan first → implement → verify it runs');
if (/\b(fix|debug|broken|error|failing|crash|\bbug\b|not working|broke)\b/.test(Lc)) powers.push('find the root cause, then verify the fix actually runs');
if (/\b(should i|which |better\?|\bvs\b|decide|worth it|trade ?off|compare)\b/.test(Lc)) powers.push("weigh options explicitly — don't single-stream one answer");
if (/\b(research|latest|what'?s new|investigate|explore|find out|survey|landscape)\b/.test(Lc)) powers.push('parallel research: launch several subagents in ONE message');
if ((/\b(and|then|also|plus)\b.*\b(and|then|also|plus)\b/.test(Lc)) || trimmed.length > 240) powers.push('decompose into parallel subagents (Task), one per independent part');
if (/\b(monitor|keep |every \d|watch |poll|recurring|daily|nightly|\bloop\b|until (it|its|it'?s))\b/.test(Lc)) powers.push('consider a background or scheduled run instead of one-shot');
if (/\b(everything|all of it|comprehensive|exhaustive|thorough|deep dive|full audit|whole (codebase|repo))\b/.test(Lc)) powers.push('use the large context — read broadly, do not truncate');
const powerHint = powers.slice(0, 3).join(' · ');

// ── 5. COMMAND ROUTER — surface YOUR slash commands that fit this prompt ───────
// The differentiator: nothing hardcoded to one user's setup. It reads your own
// ~/.claude/commands/*.md, indexes their names + descriptions, and matches by keyword.
const STOP = new Set('the a an and or to of in on for with you your my me this that it is are be run use via from then all any get show make into out so do does done not no yes new now what when which who how why can will each'.split(' '));
let cmdHint = '';
try {
  if (existsSync(COMMANDS_DIR)) {
    const toks = new Set((Lc.match(/[a-z]{4,}/g) || []));
    const scored = [];
    for (const f of readdirSync(COMMANDS_DIR).filter(x => x.endsWith('.md'))) {
      try {
        const name = f.replace(/\.md$/, '');
        const txt = readFileSync(join(COMMANDS_DIR, f), 'utf8').slice(0, 600);
        const desc = ((txt.match(/^description:\s*(.+)$/m) || [, ''])[1] || '').replace(/["']/g, '');
        const kw = [...new Set((name + ' ' + desc).toLowerCase().match(/[a-z]{3,}/g) || [])].filter(w => !STOP.has(w));
        const score = kw.filter(k => toks.has(k)).length + (toks.has(name.toLowerCase()) ? 2 : 0);
        if (score >= 2) scored.push({ name, score });
      } catch {}
    }
    const top = scored.sort((a, b) => b.score - a.score).slice(0, 4).map(c => '/' + c.name);
    if (top.length) cmdHint = top.join(' · ');
  }
} catch {}

// ── 6. AUTONOMY — actionable, non-trivial prompts get a one-pass completion push ─
const autonomy = depth !== 'light' && /\b(build|create|implement|fix|migrate|refactor|automate|set ?up|wire ?up|design|ship|deploy|generate|write|add|make (a|an|the|me|my))\b/.test(Lc);

// ── 7. UNIVERSAL DANGER AWARENESS — flag hard-to-reverse ops (a reminder, not a block) ─
const danger = [];
if (/\b(force[- ]?push|push\s+-f|push\s+--force)\b/.test(Lc)) danger.push('force-push rewrites history — confirm the branch & that no one else is on it');
if (/\b(rm\s+-rf|drop\s+table|truncate\s+table|delete\s+from|del\s+\/|format\b)\b/.test(Lc)) danger.push('destructive delete — confirm scope and that you have a backup');
if (/--prod\b|\bproduction\b|\bgo live\b|deploy.*\bprod/.test(Lc)) danger.push('production change — verify on a preview/staging first');
if (/\b(secret|api[_ ]?key|token|password|credential|\.env)\b/.test(Lc)) danger.push('secrets involved — never commit or echo them in plaintext');

// ── 8. DIRECTIVE per depth ─────────────────────────────────────────────────────
const directive =
  depth === 'light'
    ? `[PromptForge] Trivial/slash/confirmation — open your reply with one line "SHARPENED ≈ <one-line restatement in context>", then act. No block.`
  : depth === 'concise'
    ? `[PromptForge] Prompt is already specific — open with one line "SHARPENED ≈ <restatement that binds any vague referent + the route that gets the best result>", then act.${powers.length ? ' For this one: ' + powers[0] + '.' : ''}${cmdHint ? ' Your commands that fit: ' + cmdHint + '.' : ''}${autonomy ? ' Complete it in one pass — fan out, verify, loop until done; don\'t hand back a half-step.' : ''} Skip the full block.`
    : `[PromptForge] Vague prompt — open your reply with this block, then act on SHARPENED (never the raw text):
RAW        | the prompt verbatim
READS AS   | resolve typos + shorthand; bind every "it / that / the thing / the one" to a concrete referent from the last 2-3 turns
GAPS       | what's missing to do this well: audience · goal · success criteria · constraints — name the gaps, fill the obvious ones, ask only if truly blocked
SHARPENED  | the tightened, testable version of the request with intent preserved — act on THIS
ROUTE      | the best way to execute: plan-first for builds · parallel subagents if it decomposes · root-cause→verify for bugs · weigh-options for decisions · + the concrete check that proves it worked
POWER      | engage for this one → ${powerHint || 'the strongest capability this warrants — think first, use the right tool, verify after'}${cmdHint ? '\nCOMMANDS   | your commands that fit → ' + cmdHint + ' — invoke where they help, not just name them' : ''}${autonomy ? '\nAUTONOMY   | high-leverage — COMPLETE it in one pass: decompose → parallel subagents → verify → loop until done. Deliver a finished result, not a half-step that needs another prompt.' : ''}
CHECK      | did I sharpen the intent or hijack it? if RAW was already crisp, say "SHARPENED ≈ RAW" and don't pad${lessonsLine}
Pick the highest-leverage reading, note the call in GAPS, proceed.`;

// ── 9. LOG the learning signal (signals only — never the prompt body) ──────────
try {
  mkdirSync(STATE_DIR, { recursive: true });
  appendFileSync(FEEDBACK, JSON.stringify({
    ts: new Date().toISOString(),
    len: trimmed.length,
    depth,
    correction: looksCorrection,
    // 'cue' is only the matched correction phrase (e.g. "no", "i meant"), never the text
    cue: looksCorrection ? (trimmed.match(CORRECTION) || [''])[0].toLowerCase().trim() : undefined,
  }) + '\n');
  // self-trim so the log never grows unbounded
  if (Math.random() < 0.02 && existsSync(FEEDBACK) && statSync(FEEDBACK).size > 512 * 1024) {
    writeFileSync(FEEDBACK, readFileSync(FEEDBACK, 'utf8').trim().split('\n').slice(-2000).join('\n') + '\n');
  }
} catch {}

// ── 10. COMPOSE — directive always; danger reminders appended only on signal ───
const dangerLine = danger.length ? '\n\n[PromptForge ⚠] ' + danger.join(' · ') : '';
process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: 'UserPromptSubmit',
    additionalContext: directive + dangerLine,
  },
}));
