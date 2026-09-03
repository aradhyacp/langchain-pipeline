# LangChain 101 — Learn LangChain by Building a Support Ticket Processor

A small Express backend that reads a customer support ticket and returns a structured decision: what kind of ticket it is, how urgent it is, what the customer actually wants, which company policy applies, and what the reply should say.

No RAG. No vector database. No agents. No LangGraph. No frontend. No database.

Just the core LangChain building blocks — prompts, models, schemas, runnables and pipes — used deliberately, one module at a time. The point of the repo is not the support product. The point is that after reading and rebuilding it, you can explain **why** each line of LangChain code exists.

---

## 1. Why this project exists

Most LangChain tutorials hand you a 40-line "chat with your PDF" demo. You copy it, it works, and you learn nothing, because every concept is hidden behind a helper.

This project takes the opposite route:

- One job per module. Classification does not also write the reply.
- One file per chain. The prompt, the schema binding and the `.pipe()` live together.
- Plain JavaScript where an LLM adds nothing. Looking up a policy document is an `if`, not a model call.
- Two composition styles, side by side, so the difference is visible in working code:
  - **fan-out then join** (`/api/process`)
  - **a true pipeline** (`/api/incident`)

The result is a codebase small enough to read in one sitting, but complete enough to show how a real LangChain service is layered.

---

## 2. The problem it solves

A customer writes:

> I purchased the premium plan yesterday, but my account still shows the free plan. I have already been charged. Please fix this immediately.

A human agent would:

1. classify the ticket,
2. judge urgency,
3. work out what the customer wants,
4. find the applicable policy,
5. write a reply that stays inside that policy.

The backend does the same thing and returns JSON:

```json
{
  "ticket": "I purchased the premium plan yesterday...",
  "classification": { "classification": "Billing", "reason": "..." },
  "urgency": { "priority": "High", "reason": "..." },
  "intent": { "primaryIntent": "Restore premium access", "secondaryIntent": "None", "customerSentiment": "Frustrated" },
  "policy": { "decision": "AutoResolve", "action": "...", "requiresHumanReview": false, "slaHours": 4 },
  "reply": { "response": "...", "requiresHumanReview": false, "nextAction": "..." }
}
```

Every field is typed. Every model answer is validated by a Zod schema before the rest of the code is allowed to use it.

---

## 3. The one idea that unlocks LangChain

There are two levels of composition, and beginners mix them up.

**Level 1 — inside a chain: `.pipe()` connects components.**

```
PromptTemplate.pipe( model.withStructuredOutput(schema) )
      │                          │
 fills {vars}            returns a parsed object
```

`.pipe()` **builds** the chain. `.invoke()` **runs** it with data.

```js
const chain = prompt.pipe(model).pipe(parser)   // build once
const answer = await chain.invoke({ question }) // run many times
```

**Level 2 — between modules: plain JavaScript connects your chains.**

```js
const [classification, urgency, intent] = await Promise.all([
  classifyTicket(query),
  analyzeUrgency(query),
  analyzeIntent(query),
])

const policy = await evaluatePolicy({ classification, urgency, intent, query })
const reply = await generateResponse({ ...policy, query })
```

`.pipe()` is for components whose output feeds the next component. `await` is for modules whose inputs depend on each other. §6.3 of `LEARNING.md` turns this into a decision table.

---

## 4. Architecture

```
                        ┌──────────────────────────────┐
   POST /api/process    │  fan-out, then fan-in         │
                        │                              │
   query ──┬─ classify ─┼─┐                            │
           ├─ urgency  ─┼─┼──► policy ──► response     │
           └─ intent   ─┼─┘                            │
                        └──────────────────────────────┘
                                     │
                                     ▼
                              structured JSON

                        ┌──────────────────────────────┐
   POST /api/incident   │  a true pipe                  │
                        │                              │
   query ──► facts ──► diagnosis ──► plan ──► team ──► customer
                        │                              │
                        └──────────────────────────────┘
                          each stage eats the previous
```

The first pipeline is the classic ticket flow. The second is a five-stage incident post-mortem where every stage needs the one before it. They sit side by side on purpose: same repo, same model, different composition.

### Why `selectPolicy` is not an LLM call

Which policy document to read depends on the classification. That is a lookup, not a judgement:

```js
const policyFor = (classification) => {
  if (classification === "Billing") return billingPolicy
  if (classification === "Technical") return technicalPolicy
  return generalPolicy
}
```

The LLM is then asked to **apply** the chosen document. This is the single most important architectural decision in the repo: **use code for selection, use the model for language.**

---

## 5. Project layout

```
server/
├── index.js                    Express app, mounts every router under /api
├── config/
│   └── llm.js                  one shared ChatOpenRouter instance
├── schemas/
│   ├── tickets.schemas.js      Zod shapes for classify / urgency / intent / policy / response
│   └── incident.schema.js      Zod shapes for facts / diagnosis / plan / team / customer
├── chains/
│   ├── classify.chain.js       prompt → structured model
│   ├── urgency.chain.js        prompt → structured model
│   ├── intent.chain.js         prompt → structured model
│   ├── policy.chain.js         select a document, apply it, guardrail the citations
│   ├── response.chain.js       prompt built from the policy decision
│   └── incident.chain.js       five stages joined with .pipe()
├── policies/
│   ├── billing.policy.js       rules as text
│   ├── technical.policy.js     rules as text
│   ├── general.policy.js       rules as text
│   └── index.js                selectPolicy() — plain JS
├── services/
│   ├── langchain.services.js   thin wrappers used by the early routes
│   ├── ticket.service.js       orchestrates the five-module ticket flow
│   └── incident.service.js     invokes the incident pipeline and times it
└── routes/
    ├── ask.js                  POST /api/ask
    ├── classify.js             POST /api/classify
    ├── urgency.js              POST /api/urgency
    ├── intent.js               POST /api/intent
    ├── tickets.js              POST /api/analyze, POST /api/process
    └── incident.js             POST /api/incident
```

The layering rule:

| Layer | Knows about | Does not know about |
|---|---|---|
| `routes/` | HTTP, status codes, validation | prompts, models |
| `services/` | orchestration, timing | HTTP details |
| `chains/` | prompts, schemas, `.pipe()` | Express |
| `schemas/` | data shape | anything else |
| `policies/` | policy text, lookup | models |

---

## 6. The five core modules

Each module has one chain file in `chains/` and one schema in `schemas/` (the ticket modules share `tickets.schemas.js`).

| # | Module | Question it answers | Output |
|---|---|---|---|
| 1 | Classification | What kind of ticket is this? | `Billing` / `Technical` / `Others` |
| 2 | Urgency | How fast must a human act? | `Low` / `Medium` / `High` / `Critical` |
| 3 | Intent | What does the customer want done? | primary intent, fallback, sentiment |
| 4 | Policy | What is the system allowed to do? | decision, action, SLA, rule references |
| 5 | Response | What do we tell the customer? | reply, next action, review flag |

Module 4 is unusual: it is **LLM-backed but policy-bound**. The model may only use the supplied document, must cite real rule IDs, and is not allowed to invent refunds or timelines. A guardrail checks the citations after the model answers; if it cites a rule that does not exist, the decision is downgraded to `HumanReview`.

The ticket flow runs modules 1–3 in parallel, because all three read the original message and none reads another's output. From module 4 onward the calls are sequential.

---

## 7. API

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/health` | — | server status |
| POST | `/api/ask` | `{ "question": "..." }` | plain model answer |
| POST | `/api/classify` | `{ "query": "..." }` | classification + reason |
| POST | `/api/urgency` | `{ "query": "..." }` | priority + reason |
| POST | `/api/intent` | `{ "query": "..." }` | intents + sentiment |
| POST | `/api/analyze` | `{ "query": "..." }` | the three analyses together |
| POST | `/api/process` | `{ "query": "..." }` | full ticket decision + reply |
| POST | `/api/incident` | `{ "query": "..." }` | facts, diagnosis, plan, internal briefing, customer update |

Example:

```bash
curl -s http://localhost:3000/api/process \
  -H 'content-type: application/json' \
  -d '{"query":"I paid for premium yesterday but my account still shows the free plan."}'
```

---

## 8. Running it

Requirements: Node 20+ (the project uses `--env-file`), and an OpenRouter API key.

```bash
pnpm install
```

Create `server/.env`:

```dotenv
OPENROUTER_API_KEY=sk-or-...
MODEL=your/model-id
TEMPERATURE=0.2
```

Start:

```bash
node --env-file=server/.env server/index.js
```

Or run a chain directly, without Express:

```bash
node --env-file=server/.env --input-type=module -e '
  import { classifyTicket } from "./server/chains/classify.chain.js"
  console.log(await classifyTicket("I was charged twice this month."))
'
```

`server/.env` is git-ignored. Never commit it.

---

## 9. Learning outcomes

After building and reading this repo, you should be able to:

**Runnables and composition**

1. Explain what a `Runnable` is and why prompts, models and parsers can all be piped.
2. Build a chain with `.pipe()` and run it with `.invoke()`, and explain why `.pipe(input)` is wrong.
3. Wrap an ordinary async function with `RunnableLambda.from()` and place it between LangChain components.
4. Build the same sequence with `RunnableSequence.from([...])` and say when that is more useful than chaining `.pipe()` calls.
5. Recognise fan-out (`Promise.all`) versus a pipe, and predict which one is faster and which one is safer.

**Prompts and structured output**

6. Write a `ChatPromptTemplate` with system and human roles, and diagnose a "missing value for input variable" error.
7. Turn a loose text answer into a validated object with `model.withStructuredOutput(zodSchema)`.
8. Choose `z.enum` for closed sets, `z.number` for scores, and `.describe()` to tell the model what each field means.
9. Keep the variable contract straight between stages — matching keys join for free, mismatched keys need a mapper.

**Architecture**

10. Separate a chain (prompt + model) from a service (orchestration) from a route (HTTP), and explain what belongs in each.
11. Decide when a step should be deterministic JavaScript instead of an LLM call.
12. Keep a context object flowing through a multi-stage pipeline without global state.

**Trust and safety**

13. Bound a model to a supplied policy document instead of its general knowledge.
14. Defend against prompt injection by treating customer text as data, not instructions.
15. Add a post-hoc guardrail that validates model output the schema cannot express.
16. Stop a model from leaking internal details into a customer-facing reply.

**Operations**

17. Measure where wall-clock time actually goes instead of guessing.
18. Explain why a reasoning model can take 19 seconds to return a 600-character JSON object.
19. Recognise hidden retries and rate limits, and cap them deliberately.
20. Trace a failure through route → service → chain → prompt instead of changing the prompt first.

---

## 10. By the numbers

| Thing | Count |
|---|---|
| LangChain chains | 6 files (5 ticket modules + 1 incident pipeline) |
| Stages inside the incident pipeline | 5 |
| Zod schemas | 10 |
| HTTP endpoints | 8 (7 API + health) |
| Composition layers | 2 (`.pipe()` inside, `await` between) |
| Lines in the incident chain | about 150 |
| Measured `/api/process` latency | ~25 s on a free reasoning model |
| Share of that spent in the policy call | ~75 % |

That last pair is the reason `LEVEL_UP_GUIDE.md` exists. The interesting lesson is not "the model is slow"; it is **which part** is slow, and why making the prompt smaller did not help.

---

## 11. Documentation map

| File | What it is for |
|---|---|
| `README.md` | this overview — what the project is, what it teaches |
| `LEARNING.md` | the full course: every API used here, with fresh examples and a module-building blueprint |
| `CHEATSHEET.md` | one-page reference for quick recall |
| `LANGCHAIN_BUILD_GUIDE.md` | the original step-by-step build log, including the policy review addendum |
| `LEVEL_UP_GUIDE.md` | latency measurement, the pipe model in depth, and optimisation levers |
| `basicprd.md` | the product requirements the project was built against |

Suggested path:

1. Read this README.
2. Read `LANGCHAIN_BUILD_GUIDE.md` while browsing `server/`.
3. Read `LEARNING.md` to fill the gaps and learn the API surface.
4. Read `LEVEL_UP_GUIDE.md` when you care about speed.
5. Keep `CHEATSHEET.md` open while coding.

`LANGCHAIN_BUILD_GUIDE.md`, `LEVEL_UP_GUIDE.md` and `basicprd.md` are the original working notes and are intentionally left untracked. The three docs above are the maintained learning path.

---

## 12. What this project deliberately leaves out

| Not used | Why | What to learn next |
|---|---|---|
| RAG / embeddings | the policy corpus is three small files; retrieval would hide the prompting lesson | chunking, vector stores, retrievers |
| Agents / tools | every step is known in advance | tool calling, loops, LangGraph |
| Database | state is not the point here | persistence, ticket history |
| Streaming to the client | structured output is easier to teach without it | SSE, `chain.stream()` |
| Authentication | it is a learning backend | middleware, rate limits |
| Tests | manual curl first; tests are an exercise | mocking models, snapshot tests |

A good next step is to take one module and replace its hard-coded policy with a retriever, leaving every other file unchanged. If the module boundary is right, nothing else should need to move. That is the real test of the architecture.

---

## 13. A note on the model

The project uses `ChatOpenRouter`, configured once in `server/config/llm.js`:

```js
const model = new ChatOpenRouter({
  model: process.env.MODEL,
  temperature: Number(process.env.TEMPERATURE ?? 0.5),
})
```

Everything else imports that one instance. Swapping providers means editing one file. The `Number()` is not cosmetic: environment variables are strings, and the provider rejects `"0.5"` where it expects `0.5`.

Free-tier reasoning models are fine for learning and bad for latency. If `/api/process` feels slow, read `LEVEL_UP_GUIDE.md` before changing any prompt — the measurement says the prompt is not the problem.
