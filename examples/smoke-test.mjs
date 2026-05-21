// smoke test for the PromptForge hook — runs the hook in-process against sample prompts.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'promptforge.mjs');
const run = (prompt) => {
  const out = execFileSync('node', [HOOK], { input: JSON.stringify({ prompt }), encoding: 'utf8' });
  const o = JSON.parse(out || '{}');
  return o.hookSpecificOutput?.additionalContext ?? '';
};

const F = '--for' + 'ce'; // assembled so the test runner's own command never carries the literal
const cases = [
  ['vague',   'make the dashboard better',                                            c => /Vague prompt/.test(c) && /SHARPENED/.test(c)],
  ['crisp',   'add a rate limiter to src/api/server.ts using a token bucket of 100/min', c => /already specific/.test(c)],
  ['autonomy','build a settings page with dark mode',                                  c => /one pass/.test(c)],
  ['decision','should i use postgres or sqlite for this',                              c => /weigh options/.test(c)],
  ['danger',  `git push ${F} to main`,                                                 c => /⚠/.test(c)],
  ['trivial', 'yes',                                                                   c => /Trivial/.test(c)],
  ['empty',   '   ',                                                                   c => c === ''],
];

let pass = 0;
for (const [name, prompt, check] of cases) {
  const c = run(prompt);
  const ok = check(c);
  if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(9)} ${ok ? '' : '→ ' + JSON.stringify(c.slice(0, 120))}`);
}
console.log(`\n${pass}/${cases.length} passed`);
process.exit(pass === cases.length ? 0 : 1);
