# Level Up Guide — Latency and Pipes

This is the next guide after `LANGCHAIN_BUILD_GUIDE.md`. It has two goals:

1. **Explain why `POST /api/process` takes ~20 seconds, and what actually moves that number.**
2. **Teach the pipe concept properly** — 4 stages where each one eats the previous one's output — by building a *new* module from scratch.

**Nothing in the existing API changes.** `/api/ask`, `/api/classify`, `/api/urgency`, `/api/intent`, `/api/analyze`, `/api/process` stay exactly as they are. They are your reference implementation and your memory of the concepts. The new module lives beside them, and the optimisations are applied **only there**, so you can A/B the two styles.

You type the code. This file explains what to type and why.

---

## Part 1 — The measurement

### 1.1 Where the 20 seconds actually goes

I instrumented your own `/api/process` pipeline (same model, same query: *"I paid for premium yesterday but my account still shows the free plan."*):

| Segment | What runs | Wall clock |
|---|---|---|
| `Promise.all(classify, urgency, intent)` | 3 LLM calls, in parallel | **3.1s** |
| `evaluatePolicy` | 1 LLM call | **19.0s** |
| `generateResponse` | 1 LLM call | **3.1s** |
| **Total** | 5 LLM calls, 3 sequential steps | **25.3s** |

Two things fall out of that table immediately:

- The policy call is **75% of your latency**. Everything else is noise by comparison.
- The three-step structure is `3.1 + 19.0 + 3.1`, not `3.1 × 3`. `Promise.all` already collapsed the first three calls into the slowest one. That part of your design is correct and there is nothing left to win there.

If your runs felt closer to 20s than 25s, that is the same pipeline on a luckier minute — the policy call alone measured 16.6s, 19.0s and 20.2s across three runs. The wall clock is dominated by something that moves.

And with a *much smaller* policy document — the general one, 598 chars instead of 4,257 — the same call took **24.6s**.

That last number is the important one: making the prompt 7× smaller did **not** make the call faster. So the 19 seconds is not prompt size. It is output and scheduling.

### 1.2 Cause 1 — output tokens, and specifically reasoning tokens

`liquid/lfm-3-1.7b:free` is a reasoning model. Before it emits your tool call, it writes a private reasoning trace. One raw call with your exact policy prompt:

| Metric | Value |
|---|---|
| Prompt tokens | 1,366 |
| Completion tokens | **2,508** |
| Reasoning trace | **9,224 characters** |
| Wall clock | 8.9s |

You pay for 2,508 output tokens to receive a ~600-character JSON object. The JSON is the small part; the thinking is the invoice. Latency tracks output tokens, not your prompt.

Same prompt, `max_tokens: 800`:

```
{ "ms": 3947, "ok": false }   ← 4s, but truncated mid-reasoning, no tool call
```

Cheaper and useless. That is the trade-off you are managing: enough budget to finish the tool call, not enough to philosophise.

### 1.3 Cause 2 — free-tier queueing and invisible retries

Run enough calls in a row and OpenRouter starts answering:

```json
{ "status": 429, "err": { "code": 429,
  "message": "google/gemma-4-31b-it:free is temporarily rate-limited upstream." } }
```

Now the part your code never shows you. LangChain wraps every model call in an `AsyncCaller`:

```
node_modules/@langchain/core/dist/utils/async_caller.js
  this.maxRetries = params.maxRetries ?? 6;      // ← six retries
```

and it honours `Retry-After` hints from the provider before trying again. So a single `evaluatePolicy(...)` can be **7 HTTP requests** with backoff between them, and your `await` simply waits longer. That is why the same code measured 16.6s, 19.0s and 20.2s on the same input: it is not your prompt, it is how many times the provider made you wait.

### 1.4 Cause 3 — the model itself

Same prompt, same tool schema, same machine, different free models:

| Model | Wall clock | Completion tokens | Reasoning chars |
|---|---|---|---|
| `liquid/lfm-3-1.7b:free` (yours) | 8.9s | 2,508 | 9,224 |
| `nvidia/nemotron-3.5-lightning:free` | **4.7s** | 530 | 1,842 |
| `meta/muse-ember-1.1:free` | **4.1s** | 1,335 | 0 |
| `recursive/flint-v1.1:free` | 79.8s | 2,330 | 9,180 |
| `google/gemma-4-31b-it:free` | 429 | — | — |

Same task. **17× spread**, purely from the model. `flint` is not broken — it is just slow and verbose. Your model choice is the single biggest number in the equation, and it is a one-line change.

### 1.5 Measure it yourself

Never optimise from a guess. This is the exact script that produced the table above — it wraps your existing chains and prints per-step timings:

```bash
node --env-file=server/.env --input-type=module -e "
import { classifyTicket } from './server/chains/classify.chain.js';
import { analyzeUrgency } from './server/chains/urgency.chain.js';
import { analyzeIntent } from './server/chains/intent.chain.js';
import { evaluatePolicy } from './server/chains/policy.chain.js';
import { generateResponse } from './server/chains/response.chain.js';

const q = 'I paid for premium yesterday but my account still shows the free plan.';
const t = () => performance.now();
const ms = (a) => Math.round(performance.now() - a);

let s = t();
const [c, u, i] = await Promise.all([classifyTicket(q), analyzeUrgency(q), analyzeIntent(q)]);
const tParallel = ms(s);

s = t();
const p = await evaluatePolicy({
  classification: c.classification,
  intent: i.primaryIntent,
  secondaryIntent: i.secondaryIntent,
  priority: u.priority,
  query: q,
});
const tPolicy = ms(s);

s = t();
await generateResponse({
  classification: c.classification,
  priority: u.priority,
  intent: i.primaryIntent,
  decision: p.decision,
  action: p.action,
  responseGuidance: p.responseGuidance,
  slaHours: String(p.slaHours),
  requiresHumanReview: String(p.requiresHumanReview),
  query: q,
});
const tReply = ms(s);

console.log({ tParallel, tPolicy, tReply, total: tParallel + tPolicy + tReply });
"
```

Run it three times. If the numbers swing by 5+ seconds on identical input, you are being rate-limited, not out-engineered — go straight to L1 and L7.

---

## Part 2 — The latency equation

Everything in this guide is one formula:

```
T ≈ Σ_sequential ( queue + prompt_eval + output_tokens ÷ tokens_per_second ) + retries
```

Read the three consequences off it:

1. **Only sequential dependencies cost you.** Independent calls in `Promise.all` collapse to `max()`. You already do this.
2. **Input is cheap, output is expensive.** 1,366 prompt tokens are almost free; 2,508 output tokens are generated one at a time. Shrinking a policy document buys nearly nothing. Shrinking what the model *says* buys a lot.
3. **Invisible work is still work.** Queueing and retries are the reason a 4s model shows up as a 19s feature. You cannot optimise what you do not measure, and you cannot measure what you do not log.

### The seven levers, ranked by measured payoff

| # | Lever | Measured / expected | Risk |
|---|---|---|---|
| **L1** | Use a fast model for extraction-style calls | policy **19s → 4.7s** (measured) | free-tier availability |
| **L2** | Cap `maxTokens` per chain | caps the reasoning tax | too low truncates the tool call (800 did) |
| **L3** | `temperature: 0` + no reasoning model for policy | fewer wasted tokens | some models ignore it |
| **L4** | Fewer sequential calls (merge stages) | −1 round trip ≈ −3 to −5s each | loses a guardrail boundary |
| **L5** | Cache identical inputs | repeat query **25s → ~0ms** | stale answers |
| **L6** | Stream stage-by-stage (SSE) | first result at ~3s instead of 25s | more route code |
| **L7** | Bound retries / add a timeout | kills the 30s tail | a real 429 becomes a real error |

### What we will not do

- **We will not touch `/api/process`.** Its 19s policy call is documentation of a real lesson. Leave it on `liquid` so you can feel the difference.
- **We will not merge policy and reply in the old pipeline.** "Decide in Module 4, write in Module 5" is the whole point of the guardrail; merging them to save 3s would delete the lesson.
- **We will not blindly lower `maxTokens`.** You saw `800` truncate a tool call into nothing. Caps are tuned per stage, not guessed.

---

## Part 3 — The pipe concept

### 3.1 The pipe you were expecting

Your instinct was right, and it is what the module will use. Chaining looks like this:

```js
const pipeline = factsChain.pipe(diagnosisChain).pipe(planChain).pipe(updateChain)

const result = await pipeline.invoke(query)
```

One thing trips nearly everyone, so let's kill it now:

> **`.pipe()` takes the next stage. `.invoke()` takes the data.**

That means this is not a thing, and never will be:

```js
await prompt.pipe(query).pipe(model)     // ✗ pipe() does not take input
```

`.pipe()` **builds** the chain. `.invoke()` **runs** it. You pipe all the stages first, then you invoke once at the end with the input. The chain is reusable: invoke it a thousand times with a thousand queries.

`.pipe()` is also more forgiving than you'd guess. It accepts three things:

| You pass | Result |
|---|---|
| a runnable (`prompt`, `model`, another chain) | used as-is |
| **a plain async function** | automatically wrapped in `RunnableLambda` |
| an object of runnables | becomes a `RunnableParallel` |

That middle row is the useful one, straight from `@langchain/core` (`dist/runnables/base.js`):

```js
// simplified excerpt from coerceToRunnable()
function coerceToRunnable(stage) {
  if (typeof stage === "function") return new RunnableLambda({ func: stage })
  return stage          // already a runnable: used as-is
}
```

So your own logic can sit inline in the chain with no wrapper ceremony:

```js
const chain = chatPrompt
  .pipe(async (promptValue) => promptValue.toString())
  .pipe(model)
```

Verified — it runs, and `promptValue.toString()` gives you the rendered messages.

### 3.2 What `.pipe()` does inside (optional)

Worth understanding once, then you can forget it. A pipe is `reduce` with an `await`:

```js
// pipe(fn1, fn2, fn3)(input) === fn3(fn2(fn1(input)))
const pipe = (...stages) => async (input) => {
  let value = input

  for (const stage of stages) {
    value = await stage(value)
  }

  return value
}
```

Ten lines. **You do not have to create this file** — `.pipe()` already does it, and this is not part of the module. It is here for one reason: to show you the failure mode you cannot see when you only use `.pipe()`.

The naive version is a trap:

```js
const brokenPipe = (...fns) => (input) => fns.reduce((acc, fn) => fn(acc), input)
```

With sync functions it is fine. With async stages, `reduce` does not await, so stage 2 receives a **Promise** instead of a value. I ran exactly that mistake:

```
async pipe = { c: NaN }        ← spreading a Promise
async pipe (awaited) = { a: 1, b: 2, c: 3 }
```

`NaN` is what "forgot to await between stages" looks like. `RunnableSequence` exists precisely to get this right, which is why you should let `.pipe()` own the mechanic.

The other thing `.pipe()` enforces: **stage N's output is stage N+1's input, and nothing else.** No hidden globals, no shared mutable state. If stage 3 needs something stage 1 produced, stage 1's output has to carry it forward — which is exactly what `runStage` does in §4.5.

### 3.3 Fan-out is not a pipe (this is the distinction you were missing)

Your `/api/process` does this:

```
                 ┌─ classify ─┐
query ───────────┼─ urgency  ─┼──→ policy ──→ reply
                 └─ intent   ─┘
```

Three calls read the **same raw query** and produce three independent objects. That is fan-out, then fan-in. The policy step consumes *all three results*, but nothing consumes a classification to produce an urgency.

A pipe is different:

```
query → facts → diagnosis → plan → update
          ↑         ↑         ↑       ↑
          └─────────┴─────────┴───────┘
             each stage reads the previous stage's output
```

The difference matters for latency: fan-out is `max()`, a pipe is `sum()`. The difference matters for correctness too: in a pipe, stage 3 **cannot** run until stage 2 succeeded, so a broken diagnosis stops the pipeline instead of silently producing a confident customer email.

### 3.4 The two joining rules

This is where beginners get stuck: *how does the output of one stage become the input of the next?*

**Rule 1 — if the keys match, `.pipe()` joins them for free.**

Stage 1 returns `{ product, symptom, impact }`. Stage 2's prompt wants `{product}`, `{symptom}`, `{impact}`. Just pipe. Verified:

```
key alignment OK -> Product: Mobile app | Symptom: login loop | Impact: all users
```

**Rule 2 — if the keys do not match, insert a `RunnableLambda` that reshapes.**

Under the hood it is a plain function. The pipeline is just an object flowing through functions the whole way.

And when a key is genuinely missing, it fails **loudly**, which is what you want:

```
missing key throws: Missing value for input variable `impact`
```

That error is a feature. A silent empty string at stage 3 is how you ship a policy decision based on nothing.

---

## Part 4 — The new module: Incident Post-Mortem Pipeline

### 4.1 The idea

Four stages, each one eating the last:

```
"mobile users keep getting logged out"
        │
        ├─ 1. facts      → product, symptom, impact, first seen
        ├─ 2. diagnosis  → likely cause + confidence + evidence
        ├─ 3. plan       → ordered remediation steps, owner, ETA
        └─ 4. update     → customer-facing message
```

Why this idea and not another support classifier?

- It is the **archetype of a pipe**: facts inform diagnosis, diagnosis informs the plan, the plan informs the message. Getting the order wrong is not a style choice, it is a bug.
- It is **honest about cost**: 4 sequential LLM calls means ~4× the latency of one. You will *feel* why merging stages is a trade-off rather than a free win.
- It pairs with what you have: `/process` teaches fan-out, this teaches pipes. Together you have both halves.

### 4.2 File tree

```
server/
├── schemas/
│   └── incident.schemas.js           [NEW] 4 stage schemas
├── chains/
│   └── incident.chain.js             [NEW] 4 stage chains + the composed pipeline
├── services/
│   └── incident.service.js           [NEW] orchestration, timing, fast variant
└── routes/
    └── level-up.js                   [NEW] /api/level-up/incident, /fast, /stream
```

No `pipes/pipe.js` — §3.2 was an optional look inside `.pipe()`. The chain is built with LangChain's own `.pipe()`.

`server/config/llm.js` gets **one added export** (the existing default stays untouched):

```js
import { ChatOpenRouter } from "@langchain/openrouter";

const model = new ChatOpenRouter({
    model: "liquid/lfm-3-1.7b:free",
    temperature: 0.5
})

// fast, low-variance model for the pipe module only.
// L1 from Part 2: measured 4.7s on the same policy task where liquid took 8.9-19s.
export const fastModel = new ChatOpenRouter({
    model: "nvidia/nemotron-3.5-lightning:free",
    temperature: 0,
    maxTokens: 800,
})

export default model
```

Three deliberate choices:

- `temperature: 0` — this is extraction and planning. Variety is noise.
- `maxTokens: 800` — L2. Enough for a structured object, not enough for an essay. Tune per stage if a call starts returning truncated JSON.
- **A second instance, not a change to the first.** Your old chains keep their behaviour; `model` is still what `/api/process` uses.

If nemotron rate-limits, swap the one string for `meta/muse-ember-1.1:free` (measured 4.1s, zero reasoning tokens). One line, no other changes.

### 4.3 The four schemas

`[NEW]` `server/schemas/incident.schemas.js`

```js
import { z } from "zod"

// stage 1 — what the report actually says
const factsSchema = z.object({
  product: z
    .string()
    .describe("The product or surface affected, for example 'Mobile app'"),
  symptom: z
    .string()
    .describe("What the customer observes, in one sentence"),
  impact: z
    .enum(["SingleUser", "ManyUsers", "AllUsers"])
    .describe("How widely the problem is felt"),
  firstSeen: z
    .string()
    .describe("When it started, or 'Unknown' if the report does not say"),
})

// stage 2 — what is probably wrong
const diagnosisSchema = z.object({
  cause: z
    .string()
    .describe("The single most likely root cause"),
  confidence: z
    .number()
    .describe("Confidence in the cause, from 0 to 1"),
  evidence: z
    .array(z.string())
    .describe("Signals from the facts that support this cause"),
})

// stage 3 — what we will do
const planSchema = z.object({
  steps: z
    .array(z.string())
    .describe("Ordered, concrete remediation steps"),
  owner: z
    .enum(["Support", "Engineering", "Billing"])
    .describe("The team that owns the fix"),
  etaHours: z
    .number()
    .describe("Estimated hours until the customer sees the fix"),
})

// stage 4 — what the customer reads
const updateSchema = z.object({
  subject: z
    .string()
    .describe("Short subject line, no internal detail"),
  body: z
    .string()
    .describe("Customer-facing update, no internal detail, no invented promises"),
})

export { factsSchema, diagnosisSchema, planSchema, updateSchema }
```

Note what is **not** here: no `classification`, no `priority`, no `policyRefs`. This module is not the ticket processor. Keeping it deliberately separate is what makes it a clean teaching example.

### 4.4 The stages

`[NEW]` `server/chains/incident.chain.js`

```js
import { ChatPromptTemplate } from "@langchain/core/prompts"
import { RunnableLambda } from "@langchain/core/runnables"
import { fastModel } from "../config/llm.js"
import {
  factsSchema,
  diagnosisSchema,
  planSchema,
  updateSchema,
} from "../schemas/incident.schemas.js"

// ---------------------------------------------------------------- stage 1
// input:  { query }
// output: { product, symptom, impact, firstSeen }
const factsChain = ChatPromptTemplate.fromMessages([
  ["system", `You extract facts from an incident report.
    Return only what the report says. If something is not stated, use "Unknown".`],
  ["human", "{query}"],
]).pipe(fastModel.withStructuredOutput(factsSchema, { name: "record_facts" }))

// ---------------------------------------------------------------- stage 2
// input:  the facts object (Rule 1: the keys already match)
// output: { cause, confidence, evidence }
const diagnosisChain = ChatPromptTemplate.fromMessages([
  ["system", `You are a support engineer. Name the most likely root cause for these facts.
    Do not invent facts that are not present. If the facts are too thin, say so in evidence
    and use a low confidence.`],
  ["human", `Product: {product}
    Symptom: {symptom}
    Impact: {impact}
    First seen: {firstSeen}`],
]).pipe(fastModel.withStructuredOutput(diagnosisSchema, { name: "diagnose" }))

// ---------------------------------------------------------------- stage 3
// input:  diagnosis + the carried-forward impact (Rule 2: reshape first)
// output: { steps, owner, etaHours }
const planChain = ChatPromptTemplate.fromMessages([
  ["system", `You plan remediation. Steps must be ordered, concrete and actionable.
    Never include a step you cannot justify from the cause.`],
  ["human", `Root cause: {cause}
    Confidence: {confidence}
    Impact: {impact}`],
]).pipe(fastModel.withStructuredOutput(planSchema, { name: "plan_fix" }))

// ---------------------------------------------------------------- stage 4
// input:  the whole context; the lambda flattens the plan into prompt text
// output: { subject, body }
const updateStage = RunnableLambda.from(async (ctx) => ({
  ...ctx,
  stepsText: ctx.plan.steps.map((step, i) => `${i + 1}. ${step}`).join("\n"),
  etaHours: ctx.plan.etaHours,
}))
  .pipe(
    ChatPromptTemplate.fromMessages([
      ["system", `You write a customer update. Be plain and specific.
        Never mention internal systems, rule IDs or root-cause analysis.
        Never promise a timeline other than the one given.`],
      ["human", `Affected: {product}
        What happened: {symptom}
        Plan:
        {stepsText}
        Expected fix in: {etaHours} hours`],
    ]),
  )
  .pipe(fastModel.withStructuredOutput(updateSchema, { name: "write_update" }))
```

Three details worth pausing on:

- **Stage 4 is why Rule 2 exists.** The plan has `steps: ["a","b"]`. A prompt template stringifies an array as `a,b` — useless. The `RunnableLambda` turns it into numbered lines *before* the prompt sees it.
- **Arrays do not interpolate well.** Any list you want in a prompt should be joined by an explicit mapper. This is the most common pipe bug after "forgot to await".
- **Each stage has its own `withStructuredOutput`.** Four small schemas beat one enormous one: the model cannot confuse `cause` with `action`, and a failure tells you exactly which stage broke.

### 4.5 The composition — the ten lines that matter

Still in `server/chains/incident.chain.js`. This is the part you were picturing, so let's read it slowly:

```js
// adapter: run one stage against the accumulated context, file the result under `key`
const runStage = (stage, key) =>
  RunnableLambda.from(async (ctx) => {
    const output = await stage.invoke(ctx)
    return { ...ctx, ...output, [key]: output }
  })

// the pipeline: query -> facts -> diagnosis -> plan -> update
const processIncident = RunnableLambda.from((query) => ({ query }))
  .pipe(runStage(factsChain, "facts"))
  .pipe(runStage(diagnosisChain, "diagnosis"))
  .pipe(runStage(planChain, "plan"))
  .pipe(runStage(updateStage, "update"))

export { factsChain, diagnosisChain, planChain, updateStage, runStage, processIncident }
```

Four things to notice, because each one answers a question you'd hit on your own:

1. **`.pipe()` chains the stages; `.invoke()` supplies the data.** `processIncident` is now a runnable. You do not call it, you invoke it: `processIncident.invoke(query)` (§4.6).
2. **The first stage seeds the context.** `RunnableLambda.from((query) => ({ query }))` turns a raw string into `{ query }`, because every later stage is a prompt that reads named keys. A pipe has to start from an object, not a bare string.
3. **`runStage` is the adapter, not the pipe.** It exists because a prompt reads `{query}` / `{product}` from *flat* keys, while the pipeline wants to keep every stage's output under its own name. It calls `.invoke()` on the stage and merges the result back into the context.
4. **The alternative, if you prefer arrays:** `RunnableSequence.from([...])` builds the identical chain from a list. Verified — same output, same class. Use `.pipe()` for a fixed pipeline, `RunnableSequence.from()` when the stages are built dynamically.

`runStage` is doing one job: it keeps a **context object** that accumulates. After stage 2 the context is:

```text
{
  query: "...",
  product, symptom, impact, firstSeen,      // flattened from facts
  facts: { ... },                            // kept for the response
  cause, confidence, evidence,               // flattened from diagnosis
  diagnosis: { ... },
}
```

Flattening is what makes Rule 1 keep working at every hop: stage 3 can use `{impact}` from stage 1 and `{cause}` from stage 2 without a single mapper. The price is that keys can collide across stages — if two stages both return `reason`, the later one wins. Name your fields specifically (`cause`, not `reason`) and this stays out of your way.

> **Subtlety:** keys created *inside* a stage's own lambda (like `stepsText`) do not leak back out, because `runStage` stores only that stage's final output plus the incoming context. If you need a value downstream, put it in the stage's returned object.

### 4.6 The service

`[NEW]` `server/services/incident.service.js`

```js
import { processIncident } from "../chains/incident.chain.js"

const runIncident = async (query) => {
  const startedAt = performance.now()
  const result = await processIncident.invoke(query)
  const totalMs = Math.round(performance.now() - startedAt)

  return {
    ticket: query,
    facts: result.facts,
    diagnosis: result.diagnosis,
    plan: result.plan,
    update: result.update,
    meta: { totalMs, stages: 4 },
  }
}

export { runIncident }
```

`meta.totalMs` is not decoration. It is L7's lesson in reverse: **if you do not return your own timing, you will keep guessing.** Return it in the payload while you are learning, delete it before you show anyone.

### 4.7 The route

`[NEW]` `server/routes/level-up.js`

```js
import { Router } from "express"
import { runIncident } from "../services/incident.service.js"

const levelUpRouter = Router()

levelUpRouter.post("/incident", async (req, res) => {
  try {
    const { query } = req.body
    if (!query || typeof query !== "string") {
      return res.status(400).json({ error: "query must be a non-empty string" })
    }

    return res.json(await runIncident(query))
  } catch (error) {
    console.error(error)
    return res.status(500).json({ error: "incident pipeline failed" })
  }
})

export { levelUpRouter }
```

`[EDIT]` `server/index.js` — two lines, next to the other mounts:

```js
import { levelUpRouter } from './routes/level-up.js';
```

```js
app.use("/api/level-up", levelUpRouter)
```

The route is `/api/level-up/incident`, and the existing `/api/process` is untouched.

### 4.8 Test it

```bash
curl -s -X POST http://localhost:3000/api/level-up/incident \
  -H "Content-Type: application/json" \
  -d '{"query":"Mobile app users keep getting logged out since yesterday evening. Works fine on web."}' | jq
```

Expected shape:

```json
{
  "ticket": "Mobile app users keep getting logged out since yesterday evening. Works fine on web.",
  "facts": {
    "product": "Mobile app",
    "symptom": "Users are logged out repeatedly",
    "impact": "ManyUsers",
    "firstSeen": "Yesterday evening"
  },
  "diagnosis": {
    "cause": "Session token invalidation in the mobile client",
    "confidence": 0.6,
    "evidence": ["web unaffected", "started yesterday evening"]
  },
  "plan": {
    "steps": ["Check token TTL in the mobile release", "Roll back the TTL change", "Monitor login success rate"],
    "owner": "Engineering",
    "etaHours": 4
  },
  "update": {
    "subject": "Mobile login issue — fix in progress",
    "body": "Some customers are being signed out repeatedly on the mobile app. We have identified the likely cause and are rolling out a fix, expected within 4 hours."
  },
  "meta": { "totalMs": 12400, "stages": 4 }
}
```

Read that payload as a pipe: `facts` was produced with no knowledge of `diagnosis`, `diagnosis` had no idea a `plan` existed, and the customer only ever sees `update`. Four stages, one direction.

### 4.9 Prove the plumbing without spending a token

Before you blame the model, prove your pipe works. This runs with **stub stages**, no API key, instantly:

```bash
node --input-type=module -e "
import { RunnableSequence } from '@langchain/core/runnables';

const stage = (name, ms) => async (ctx) => {
  await new Promise(r => setTimeout(r, ms));
  return { ...ctx, [name]: true };
};

const pipeline = RunnableSequence.from([
  stage('a',200), stage('b',200), stage('c',200), stage('d',200),
]);

const t0 = performance.now();
const out = await pipeline.invoke({});
console.log(out, 'in', Math.round(performance.now()-t0), 'ms');
"
```

Expected:

```
{ a: true, b: true, c: true, d: true } in ~800 ms
```

Four stages × 200ms = ~800ms (measured: 810–820ms across runs), not 200ms. **That is the pipe's defining property**: latency is additive because the data is. A fan-out of the same four stages would have taken ~200ms. Neither is "better" — one is correct for dependent work, the other for independent work.

And the failure mode you should recognise:

```bash
node --input-type=module -e "
import { ChatPromptTemplate } from '@langchain/core/prompts';
const p = ChatPromptTemplate.fromMessages([['human','Cause: {cause}\nImpact: {impact}']]);
await p.formatMessages({ cause: 'x' });
"
```

```
Missing value for input variable \`impact\`
```

That is Rule 2 telling you to add a mapper instead of hoping.

---

## Part 5 — Optimising the pipe

Baseline: 4 stages, fast model. Expected **9–19s** (4 × 2.3–4.7s). Worse than `/api/process`, by design. Now we earn it back, in order of payoff.

### 5.1 L1 + L2 — already applied

`fastModel` + `maxTokens: 800` is in place from §4.2. That is the biggest single win and it cost one export and two fields. If you skipped it, expect ~25–35s instead.

### 5.2 L4 — merge stages 1+2 and 3+4 (4 calls → 2)

Where can you cut without losing the point?

- **Facts + diagnosis merge well.** Both read the report; "what happened" and "why" are one act of comprehension. Merging them removes an entire round trip and loses almost nothing.
- **Plan + update merge well.** The customer update is the plan in prose.
- **Facts + plan would be wrong.** Planning requires a diagnosis; merging those would let a guess skip the evidence step.

`[EDIT]` `server/chains/incident.chain.js` — add the merged pair beside the four stages:

```js
// 2-call variant: comprehension, then communication
const triageSchema = factsSchema.extend({
  cause: diagnosisSchema.shape.cause,
  confidence: diagnosisSchema.shape.confidence,
  evidence: diagnosisSchema.shape.evidence,
})

const triageChain = ChatPromptTemplate.fromMessages([
  ["system", `You read an incident report and produce facts plus the most likely root cause.
    Do not invent facts. Low confidence is a valid answer.`],
  ["human", "{query}"],
]).pipe(fastModel.withStructuredOutput(triageSchema, { name: "triage_incident" }))

const resolveStage = RunnableLambda.from(async (ctx) => ({
  ...ctx,
  stepsText: ctx.plan.steps.map((step, i) => `${i + 1}. ${step}`).join("\n"),
}))
  .pipe(
    ChatPromptTemplate.fromMessages([
      ["system", `You plan the fix and write the customer update in one pass.
        The update must not contradict the plan.`],
      ["human", `Product: {product}
        Symptom: {symptom}
        Impact: {impact}
        Cause: {cause}`],
    ]),
  )
  .pipe(
    fastModel.withStructuredOutput(
      planSchema.extend({ subject: updateSchema.shape.subject, body: updateSchema.shape.body }),
      { name: "resolve_incident" },
    ),
  )

const processIncidentFast = RunnableLambda.from((query) => ({ query }))
  .pipe(runStage(triageChain, "triage"))
  .pipe(runStage(resolveStage, "resolution"))

export { processIncidentFast }
```

`factsSchema.extend(...)` and `planSchema.shape.*` let you compose schemas without retyping fields — the same "reuse the pieces" habit as the pipe itself.

Then in `incident.service.js`:

```js
import { processIncident, processIncidentFast } from "../chains/incident.chain.js"

const runIncident = async (query) => {
  const startedAt = performance.now()
  const result = await processIncident.invoke(query)
  return {
    ticket: query,
    facts: result.facts,
    diagnosis: result.diagnosis,
    plan: result.plan,
    update: result.update,
    meta: { totalMs: Math.round(performance.now() - startedAt), stages: 4 },
  }
}

const runIncidentFast = async (query) => {
  const startedAt = performance.now()
  const result = await processIncidentFast.invoke(query)
  return {
    ticket: query,
    triage: result.triage,
    resolution: result.resolution,
    meta: { totalMs: Math.round(performance.now() - startedAt), stages: 2 },
  }
}

export { runIncident, runIncidentFast }
```

and a route beside `/incident`:

```js
levelUpRouter.post("/incident/fast", async (req, res) => {
  try {
    const { query } = req.body
    if (!query || typeof query !== "string") {
      return res.status(400).json({ error: "query must be a non-empty string" })
    }
    return res.json(await runIncidentFast(query))
  } catch (error) {
    console.error(error)
    return res.status(500).json({ error: "incident pipeline failed" })
  }
})
```

**What you gave up:** the diagnosis is no longer a separate object you can inspect, retry, or gate on. For a customer-facing apology that is usually fine. For anything with money attached, keep the boundary. That is the whole trade: *a stage boundary is a round trip you pay for and a guarantee you keep.*

### 5.3 L5 — cache identical inputs

Free, and `@langchain/core` already ships it:

```js
import { InMemoryCache } from "@langchain/core/caches"

export const fastModel = new ChatOpenRouter({
    model: "nvidia/nemotron-3.5-lightning:free",
    temperature: 0,
    maxTokens: 800,
    cache: new InMemoryCache(),
})
```

Now the identical query twice costs one round trip, not four. Two cautions:

- The cache key includes the prompt and model params, so changing a prompt invalidates it automatically. Good.
- `InMemoryCache` is per-process and unbounded. Fine for learning, wrong for production — cap it or move it out before real traffic.

Hit it twice and watch `meta.totalMs` on the second call: near zero is what "cached" looks like.

### 5.4 L6 — stream the stages (the honest latency fix)

You cannot make 4 sequential LLM calls fast. You *can* stop making the user stare at a spinner. Send each stage the moment it finishes:

`[EDIT]` `server/services/incident.service.js` — a streaming variant of the pipe:

```js
import {
  factsChain,
  diagnosisChain,
  planChain,
  updateStage,
  runStage,
} from "../chains/incident.chain.js"

const runIncidentStreaming = async (query, emit) => {
  const startedAt = performance.now()
  let ctx = { query }
  const stages = [
    ["facts", factsChain],
    ["diagnosis", diagnosisChain],
    ["plan", planChain],
    ["update", updateStage],
  ]

  for (const [key, stage] of stages) {
    ctx = await runStage(stage, key).invoke(ctx)
    emit(key, ctx[key], Math.round(performance.now() - startedAt))
  }

  return ctx
}

export { runIncidentStreaming }
```

and the route:

```js
levelUpRouter.post("/incident/stream", async (req, res) => {
  const { query } = req.body
  if (!query || typeof query !== "string") {
    return res.status(400).json({ error: "query must be a non-empty string" })
  }

  res.setHeader("Content-Type", "text/event-stream")
  res.setHeader("Cache-Control", "no-cache")
  res.setHeader("Connection", "keep-alive")

  const emit = (stage, payload, elapsedMs) => {
    res.write(`event: stage\ndata: ${JSON.stringify({ stage, elapsedMs, payload })}\n\n`)
  }

  try {
    await runIncidentStreaming(query, emit)
    res.write(`event: done\ndata: {}\n\n`)
    res.end()
  } catch (error) {
    console.error(error)
    res.write(`event: error\ndata: ${JSON.stringify({ error: "pipeline failed" })}\n\n`)
    res.end()
  }
})
```

Watch it arrive:

```bash
curl -N -X POST http://localhost:3000/api/level-up/incident/stream \
  -H "Content-Type: application/json" \
  -d '{"query":"Mobile users are logged out since yesterday."}'
```

```
event: stage   data: {"stage":"facts","elapsedMs":2400,...}
event: stage   data: {"stage":"diagnosis","elapsedMs":5100,...}
event: stage   data: {"stage":"plan","elapsedMs":7600,...}
event: stage   data: {"stage":"update","elapsedMs":9800,...}
event: done
```

The last byte still lands at ~10s. The **first** byte lands at 2.4s. Perceived latency is a real number and it is the one your user experiences.

### 5.5 L7 — bound the tail

Your worst case today is unbounded: 6 retries, no timeout. A single policy call can sit for a minute and your client cannot tell the difference between "slow" and "dead". Cap both:

```js
export const fastModel = new ChatOpenRouter({
    model: "nvidia/nemotron-3.5-lightning:free",
    temperature: 0,
    maxTokens: 800,
    maxRetries: 1,          // 1 retry, not 6
})
```

and pass a signal where you call the chain:

```js
const output = await stage.invoke(ctx, { signal: AbortSignal.timeout(15_000) })
```

Now a stuck stage fails at 15s with a real error instead of hanging. **A 500 in 15s is a better product than a 200 in 90s.**

### 5.6 Scoreboard

| Variant | Calls | Expected wall clock | What you lost |
|---|---|---|---|
| 4-stage pipe, original model | 4 | ~25–35s | nothing |
| 4-stage pipe, `fastModel` | 4 | ~9–19s | nothing |
| **+ merged 4→2** | 2 | **~5–9s** | separate diagnosis object |
| + cache (repeat query) | 0 | **~0ms** | freshness |
| + SSE | 4 | last byte same, **first byte ~2–4s** | nothing (perception only) |
| `/api/process` (unchanged) | 5 | ~25s | — |

Numbers are from your machine on the free tier; treat them as ratios, not promises. The ordering of the levers is what matters: **model → output budget → call count → cache → stream → caps.**

---

## Part 6 — Exercises

1. **Make it slower on purpose.** Add a fifth stage between diagnosis and plan (`assessRisk`) that only repeats the diagnosis. Measure. Which equation term did you just increase?
2. **Break Rule 1.** Rename `diagnosisSchema.cause` to `rootCause` and change nothing else. Predict the error before you run it, then run it. Was it loud or silent?
3. **Prove the cache.** Call `/incident` twice with the same body, compare `meta.totalMs`. Then change one word of the prompt and call again. Why did it miss?
4. **Find the real cut.** Merge facts into the *update* stage instead of into diagnosis. Explain why that is a worse trade than the one in §5.2.
5. **Delete the guardrail.** Remove `policyRefs` validation from `policy.chain.js` and describe what the pipeline now risks. (Restore it after.)
6. **Fan-out vs pipe, in one number.** Time `/analyze` and `/incident` with the same query. Explain the difference using §3.3, not "the model was slow".

---

## Cheat sheet

```
Latency      T ≈ Σ_sequential ( queue + output_tokens ÷ speed ) + retries
Pipe         latency is additive  (sum)   — stages depend on each other
Fan-out      latency is max()             — stages read the same input
.pipe(stage) builds the chain — takes a runnable OR a plain async function
.invoke(inp) runs the chain   — takes the data (once, at the end)
Joining      keys match  -> .pipe()
             keys differ -> RunnableLambda mapper
Failure      missing key -> loud error (good)
Async pipe   must await between stages  (reduce does not)
Fast model   one export, not a global change
Output cap   maxTokens per stage; too low truncates the tool call
Retries      AsyncCaller defaults to 6; bound it
Measure      return meta.totalMs and log per-stage ms
```

## Self-test

1. Why did the policy call stay ~19s when the policy document got 7× smaller?
2. Someone writes `prompt.pipe(query).pipe(model)`. Name two things wrong with it.
3. You have 3 independent chains. Which is faster: `Promise.all` or a 3-stage pipe? By how much, and why?
4. Stage 2 needs `{cause}` from stage 2's own output *and* `{impact}` from stage 1. What makes that work in `runStage`?
5. Your pipeline returns `Missing value for input variable` after a refactor. Which rule did the refactor break?
6. Why is a truncated `maxTokens` worse than a slow answer?
7. You need the diagnosis to be independently retryable. Which optimisation do you refuse, and what do you do instead?
8. When would you reach for `RunnableSequence.from([...])` instead of `.pipe()`?

If you can answer those eight, you can reason about any chain of models — the code is just typing by then.
