---
description: Sharpen a rough prompt into a tight, testable brief before acting on it — the on-demand version of the PromptForge hook.
---

You've been handed a rough request: **$ARGUMENTS**

Before doing anything, sharpen it. Open your reply with this block, then act on SHARPENED — never the raw text:

```
RAW        | the request verbatim
READS AS   | resolve typos + shorthand; bind every "it / that / the thing / the one" to a concrete referent from the last 2-3 turns or the current repo
GAPS       | what's missing to do this well: audience · goal · success criteria · constraints — name them, fill the obvious ones, ask only if truly blocked
SHARPENED  | the tightened, testable version with intent preserved — this is what you act on
ROUTE      | the best way to execute it: plan-first for builds · parallel subagents if it decomposes · root-cause→verify for bugs · weigh-options for decisions · + the concrete check that proves it worked
CHECK      | did I sharpen the intent or hijack it? if RAW was already crisp, say "SHARPENED ≈ RAW" and don't pad
```

Rules:
- **Scale to ambiguity, not length.** If the request is already crisp, collapse the whole thing to one line — `SHARPENED ≈ <restatement>` — and get to work. Don't pad a clear ask.
- **Bind, don't invent.** Resolve vague referents against real context. If you genuinely can't, name it in GAPS rather than guessing.
- **Then complete it in one pass** where you can — decompose, run the work, verify — instead of handing back a half-step that needs another prompt.

After the block, do the work.
