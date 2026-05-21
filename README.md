<div align="center">

# 🔨 PromptForge

### The Claude Code hook that sharpens every prompt before Claude acts on it.

No API keys. No latency. No config. One file, drop it in, done.

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Claude Code](https://img.shields.io/badge/Claude%20Code-hook-d97757.svg)](https://docs.claude.com/en/docs/claude-code)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)

</div>

---

You lose 2–3 round-trips a session to vague prompts. You type *"fix the thing,"* Claude guesses wrong, you correct it, it guesses again. PromptForge closes that gap **before** the first guess — it rewrites your prompt into a sharp, testable brief and tells Claude to act on *that*.

It doesn't ask you clarifying questions (that's still a round-trip). It doesn't call an external LLM (that's latency + a key). It's a local `UserPromptSubmit` hook that fires in milliseconds.

## See it

| You type | What PromptForge has Claude act on |
|---|---|
| `make the dashboard better` | A full **restate-block**: binds "the dashboard" to your recent files, names the gaps (which metric? whose view? what's "better"?), proposes plan→implement→verify, and asks only if truly blocked. |
| `fix the login bug` | Routes to **root-cause → verify the fix runs** — not a guess-and-check patch. Binds "the login bug" to the last thing you touched. |
| `should I use postgres or sqlite` | Flags it as a decision: **weigh both explicitly, don't single-stream** one answer. |
| `add a rate limiter to src/api.ts, 100 req/min` | Already crisp → one-line confirmation + *"complete it in one pass, then verify."* No nagging block. |
| `git push --force to main` | ⚠ **Danger reminder**: force-push rewrites history — confirm the branch and that no one else is on it. |
| `yes` | Passes through. Trivial input never gets a wall of text. |

The key move: **it scales to ambiguity, not length.** Crisp prompts get a one-liner. Vague ones get the full treatment. It never becomes wallpaper.

## Install (30 seconds)

```bash
git clone https://github.com/marcohergi/promptforge.git
cd promptforge
node install.mjs
```

That copies the hook to `~/.claude/hooks/` and registers it in `~/.claude/settings.json` (it backs the file up first and won't clobber your existing hooks). Restart Claude Code. Done.

Prefer to do it by hand? Add this to `~/.claude/settings.json`:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "node ~/.claude/hooks/promptforge.mjs" }] }
    ]
  }
}
```

## What it does

| | |
|---|---|
| **Adaptive depth** | Trivial → nothing. Crisp → one line. Vague → full restate-block. Scaled to ambiguity, not word count. |
| **Capability routing** | Detects when a prompt warrants planning, parallel subagents, root-cause debugging, or extended thinking — and names it, so big tasks engage the right machinery. |
| **Learns *your* commands** | Reads your own `~/.claude/commands/*.md` and surfaces the slash commands that fit the prompt. Nothing hardcoded — it adapts to your setup. |
| **Learning loop** | Logs when a prompt looks like a correction of the last turn. `promptforge-distill` turns recurring misreads into avoid-this-next-time lessons it injects automatically. |
| **Danger reminders** | Flags hard-to-reverse ops (force-push, `rm -rf`, prod deploys, plaintext secrets) — a heads-up, never a block. |

## Why not the alternatives?

The existing prompt tools either **ask you questions** (still a round-trip), only fire on **opt-in tags**, or call an **external API** (latency + a key you have to manage). None of them *rewrite adaptively + route to the right capability + learn from your corrections* in a single zero-config drop-in.

This is, more or less, the [`updatedPrompt` behavior the community asked Anthropic for](https://github.com/anthropics/claude-code/issues/27365) — shipped today via stdout context injection.

## Three ways to run it

- **Hook** (recommended) — always-on, every prompt. `node install.mjs`.
- **Slash command** — on-demand. Copy `skill/enhance.md` to `~/.claude/commands/enhance.md`, then `/enhance <your rough prompt>`.
- **MCP tool** — call `forge_prompt` from any MCP client. See [`mcp/`](mcp/).

## Customize

It's one readable file (`hooks/promptforge.mjs`), zero dependencies. The depth thresholds, capability patterns, and danger list are plain regex near the top — tune them to your workflow. Set `PROMPTFORGE_HOME` to point it at a non-default Claude dir.

## Run the tests

```bash
node examples/smoke-test.mjs   # 7 cases: vague, crisp, autonomy, decision, danger, trivial, empty
```

---

<div align="center">

Built by [Marco Hergi](https://marcohergi.com) · part of the [Shift AI](https://marcohergi.com) agent stack.

If PromptForge saves you a round-trip, a ⭐ helps others find it.

</div>
