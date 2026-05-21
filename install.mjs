#!/usr/bin/env node
/**
 * PromptForge installer — copies the hook into ~/.claude/hooks and registers it in
 * ~/.claude/settings.json under UserPromptSubmit. Idempotent, backs up settings first,
 * and APPENDS (never clobbers an existing hook chain).
 *
 *   node install.mjs            # install
 *   node install.mjs --uninstall  # remove
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLAUDE = process.env.PROMPTFORGE_HOME || join(homedir(), '.claude');
const HOOKS_DIR = join(CLAUDE, 'hooks');
const SETTINGS = join(CLAUDE, 'settings.json');
const SRC = join(HERE, 'hooks', 'promptforge.mjs');
const DEST = join(HOOKS_DIR, 'promptforge.mjs');
const CMD = `node ${DEST.replace(/\\/g, '/')}`;
const uninstall = process.argv.includes('--uninstall');

if (!existsSync(CLAUDE)) {
  console.error(`✗ ${CLAUDE} not found. Is Claude Code installed for this user?`);
  process.exit(1);
}

// load (or seed) settings
let settings = {};
if (existsSync(SETTINGS)) {
  try { settings = JSON.parse(readFileSync(SETTINGS, 'utf8')); }
  catch { console.error(`✗ ${SETTINGS} is not valid JSON — fix it first, won't touch it.`); process.exit(1); }
  writeFileSync(SETTINGS + '.promptforge.bak', JSON.stringify(settings, null, 2));
}
settings.hooks ??= {};
settings.hooks.UserPromptSubmit ??= [];

// is PromptForge already registered anywhere in the chain?
const has = (groups) => groups.some(g => (g.hooks || []).some(h => /promptforge\.mjs/.test(h.command || '')));

if (uninstall) {
  settings.hooks.UserPromptSubmit = settings.hooks.UserPromptSubmit
    .map(g => ({ ...g, hooks: (g.hooks || []).filter(h => !/promptforge\.mjs/.test(h.command || '')) }))
    .filter(g => (g.hooks || []).length);
  writeFileSync(SETTINGS, JSON.stringify(settings, null, 2));
  console.log('✓ PromptForge unregistered. (Hook file left in place; delete ~/.claude/hooks/promptforge.mjs to fully remove.)');
  process.exit(0);
}

// copy hook
mkdirSync(HOOKS_DIR, { recursive: true });
copyFileSync(SRC, DEST);
console.log(`✓ hook → ${DEST}`);

// register (append, don't clobber)
if (has(settings.hooks.UserPromptSubmit)) {
  console.log('✓ already registered in settings.json — left as-is');
} else {
  settings.hooks.UserPromptSubmit.push({ hooks: [{ type: 'command', command: CMD }] });
  writeFileSync(SETTINGS, JSON.stringify(settings, null, 2));
  console.log(`✓ registered in ${SETTINGS} (backup at settings.json.promptforge.bak)`);
}

console.log('\n🔨 PromptForge installed. Restart Claude Code and your next prompt gets sharpened.');
