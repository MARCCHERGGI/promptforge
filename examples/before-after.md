# Before / After

Real prompts, and what PromptForge has Claude treat them as. Nothing here is hardcoded —
it's the hook's adaptive depth + capability routing + your-own-command scan in action.

---

### Vague → full restate-block

**You type:**
```
make the dashboard better
```
**PromptForge injects (Claude leads its reply with this, then acts on SHARPENED):**
```
RAW        | make the dashboard better
READS AS   | "the dashboard" = the analytics view in src/views/Dashboard.tsx (last file touched)
GAPS       | "better" undefined — load time? density? mobile? Assuming: perceived load speed + mobile layout.
SHARPENED  | Profile the dashboard's first paint, fix the top 2 bottlenecks, and make the card grid
             responsive below 640px. Success = LCP under 1.5s on throttled mobile.
ROUTE      | plan first → implement → verify with a Lighthouse run
POWER      | plan first → implement → verify it runs
CHECK      | sharpened toward a testable target, intent preserved
```

---

### Crisp → one line, no nagging

**You type:**
```
add a token-bucket rate limiter to src/api/server.ts at 100 req/min per IP
```
**PromptForge injects:**
```
SHARPENED ≈ add a per-IP token-bucket limiter (100 req/min) to src/api/server.ts.
For this one: plan first → implement → verify it runs. Complete it in one pass, then verify.
```
No wall of text. It recognized the prompt was already sharp.

---

### Decision → don't single-stream

**You type:**
```
should I use postgres or sqlite for this
```
**PromptForge injects:**
```
SHARPENED ≈ decide postgres vs sqlite for this project's storage.
For this one: weigh options explicitly — don't single-stream one answer.
```

---

### Danger → a heads-up, never a block

**You type:**
```
rm -rf the build folder and node_modules
```
**PromptForge appends:**
```
[PromptForge ⚠] destructive delete — confirm scope and that you have a backup
```
It still does what you asked. It just makes sure you meant it.

---

### Trivial → silence

**You type:**
```
yes
```
PromptForge passes it straight through. Confirmations never get a block.
