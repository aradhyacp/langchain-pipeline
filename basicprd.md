
# Project PRD: AI Customer Support Ticket Processor

Beginner-friendly Normal LangChain application 5 processing chains

## 1. What exactly are we building?

We're building an AI-powered customer support backend.

Imagine a company has an application. Its customers sometimes face problems:

- They paid for a subscription but didn't receive premium access.
- Their application keeps crashing.
- They cannot log into their account.
- They want a refund.
- They ask unrelated questions.

Normally, a customer support employee has to read every ticket, understand the problem, decide its priority, check company policies and write a response.

Our backend will automate the initial processing of these tickets using LangChain.

A customer submits a message, and our backend processes it through multiple AI and normal-code stages before returning a structured result.

For now:

- No RAG.
- No vector databases.
- No embeddings.
- No agents.
- No LangGraph.
- No frontend required.
- No database required initially.

Just Express + TypeScript/JavaScript + LangChain.

## 2. What should the application do?

A customer submits this ticket:

> I purchased your premium plan yesterday, but my account still shows the free plan. I have already been charged. Please fix this immediately.

Our application should:

1. Identify what type of ticket it is.
2. Determine how urgent it is.
3. Understand what the customer actually wants.
4. Check the company's predefined support policies.
5. Generate a suitable response.
6. Return everything in structured JSON.

That's our entire project.

# 3. The most important part: Our 5 LangChain pipelines

This is the architecture I want you to understand before writing another line of code.

We're going to create five separate processing modules (chains).

Each module performs one job.

INPUTCustomer submits a ticket

"I paid for premium but my account is still free."

PIPE 1Ticket Classification Chain

- Prompt Template
- Structured Model
- Zod Schema

Output: Billing / Technical / Others

PIPE 2Urgency Analysis Chain

- Prompt Template
- Structured Model
- Zod Schema

Output: Low / Medium / High / Critical

PIPE 3Customer Intent Analysis Chain

- Prompt Template
- Structured Model
- Zod Schema

Output: What does the customer want?

PIPE 4Policy Evaluation

- Normal JavaScript logic
- Predefined company policies
- Conditional processing

Output: What action is allowed or recommended?

PIPE 5Response Generation Chain

- Prompt Template
- Structured Model
- Zod Schema

Output: Customer-friendly response in structured JSON

FINAL OUTPUTComplete processed support ticket

Notice something important:

We have five processing modules, but only four are LLM-based chains.

Pipe 4 is normal JavaScript business logic.

That's intentional. We don't need an LLM to check a simple predefined policy.

Also, when I say five pipes here, I mean five processing stages in our overall application. Each LangChain chain can itself contain multiple Runnables connected using `.pipe()`.

# 4. What exactly does each module do?

Let's understand the responsibilities of each module.

## Module 1: Classification

Already started by youQuestion this module answers: What type of problem is the customer facing?

Input:

text

```text
I paid for premium but my account is still free.
```

Processing:

text

```text
User message
    ↓
PromptTemplate
    ↓
Structured Model
    ↓
Zod Schema
    ↓
Classification result
```

Output:

json

```json
{
  "classification": "Billing",
  "reason": "Customer reports a subscription payment issue."
}
```

LangChain concepts you learn:

- `PromptTemplate`
- `withStructuredOutput()`
- Zod
- `.pipe()`
- `.invoke()`

What you already have: Your `classifyQuery()` function does this job.

You do not need to rebuild it from scratch.

Your first milestone is simply to make sure this module works correctly.

## Module 2: Urgency Analysis

Question this module answers: How urgent is this ticket?

Imagine these two messages:

Message A:

> How can I change my profile picture?

Message B:

> My account was charged twice and I cannot access the premium service I paid for.

They shouldn't receive the same priority.

Our urgency chain will analyze the message and classify it.

Processing:

text

```text
Ticket message
    ↓
Urgency PromptTemplate
    ↓
Structured Model
    ↓
Zod Schema
    ↓
Urgency result
```

Output:

json

```json
{
  "priority": "High",
  "reason": "Customer has paid but cannot access the purchased service."
}
```

What will you learn?

- Creating another Prompt Template.
- Creating another Zod schema.
- Creating another structured model.
- Creating another Runnable chain.
- Reusing your existing LLM configuration.

Connection to Module 1:

Module 2 receives the original customer message, just like Module 1.

It does not need the classification result yet.

We will combine both outputs in the main service later.

## Module 3: Customer Intent Analysis

Question this module answers: What does the customer actually want us to do?

Classification and intent are different.

For example:

> I paid for premium but still have free access. Please activate my subscription or refund me.

Classification:

json

```json
{
  "classification": "Billing"
}
```

Intent:

json

```json
{
  "primaryIntent": "Activate premium subscription",
  "secondaryIntent": "Request refund if activation fails",
  "customerSentiment": "Frustrated"
}
```

Why do we need this?

Because knowing that something is a billing issue isn't enough.

We also need to understand what the customer expects.

Processing:

text

```text
Ticket message
    ↓
Intent PromptTemplate
    ↓
Structured Model
    ↓
Zod Schema
    ↓
Intent result
```

What you learn:

- Multiple prompt templates in one application.
- Multiple independent chains.
- Structured data.
- Reusing the same model configuration.

Connection to previous modules:

It uses the same original ticket, not the output of Module 2.

This is important: not every chain must directly consume the previous chain's output.

## Module 4: Policy Evaluation

Question this module answers: What should the company do according to its rules?

This module will be different.

We will not use an LLM here.

Imagine our company has these predefined policies:

| Situation | Policy |
| --- | --- |
| Payment successful, premium inactive | Verify payment and activate access |
| Duplicate payment | Escalate for billing review |
| Technical bug | Request error details |
| Unrelated question | Reject support request |

We'll write these as normal JavaScript logic.

For example:

js

```js
const evaluatePolicy = ({
    classification,
    intent,
    priority
}) => {

    if (classification === "Others") {
        return {
            eligible: false,
            action: "Reject unrelated request"
        };
    }

    if (
        classification === "Billing" &&
        intent === "Activate premium subscription"
    ) {
        return {
            eligible: true,
            action: "Verify payment and activate access"
        };
    }

    return {
        eligible: true,
        action: "Forward to support team"
    };
};
```

This is just an illustrative starting point. We'll build the actual rules to match our intent schema.

What do you learn?

- Conditional processing.
- Passing data between modules.
- JavaScript business logic.
- Combining AI outputs with normal application logic.

Connection to Modules 1, 2 and 3:

Unlike the first three modules, this module consumes their outputs.

text

```text
Classification ──┐
                 │
Urgency ─────────┼──> Policy Evaluation
                 │
Intent ──────────┘
```

This is where your previously independent chains start working together.

## Module 5: Response Generation

Question this module answers: What should we tell the customer?

Now we have all the information we need:

json

```json
{
  "classification": "Billing",
  "priority": "High",
  "intent": "Activate premium subscription",
  "policy": {
    "eligible": true,
    "action": "Verify payment and activate access"
  }
}
```

We pass this information into another prompt.

Processing:

text

```text
Previous module outputs
        ↓
Response PromptTemplate
        ↓
Structured Model
        ↓
Zod Schema
        ↓
Final response
```

Output:

json

```json
{
  "response": "We apologize for the inconvenience. Our team will verify your payment and help activate your premium subscription.",
  "requiresHumanReview": true,
  "nextAction": "Verify payment"
}
```

What you learn:

- Passing multiple variables into a prompt.
- Combining outputs from different chains.
- Structured output.
- Creating the final processing chain.

And now you have completed your entire five-module AI support processor\!

# 5. How do these five modules connect?

This is probably the most important diagram in this entire explanation.

There are two different concepts:

1. A chain is an individual processing unit.
2. The main service is responsible for orchestrating all the chains.

Our overall workflow will look like this:

Express route

Receives customer ticket

Main ticket service

Controls the overall workflow

Chain 1

Classify

Chain 2

Urgency

Chain 3

Intent

Module 4: Policy evaluation

Combines previous results

Chain 5: Response generation

Return final JSON

Notice that Chains 1, 2 and 3 can run independently because they all analyze the original ticket.

We can even run them concurrently later using `Promise.all()`.

Then we pass their results into policy evaluation.

Finally, the response chain uses all the information.

This is the mental model I want you to remember.

The `.pipe()` inside an individual chain connects its LangChain components. Your main service connects the five business-processing modules.

We don't have to force everything into one enormous `.pipe()` expression.

# 6. How many API routes will we build?

Let's keep the API simple.

We'll have three main routes.

| Route | Responsibility |
| --- | --- |
| `POST /api/tickets/classify` | Test classification independently |
| `POST /api/tickets/analyze` | Test urgency and intent independently |
| `POST /api/tickets/process` | Execute the complete five-module workflow |

Why have separate testing routes?

Because when something breaks, you can test individual modules without executing the entire application.

Your existing `/api/classify` route can be retained initially and later renamed to `/api/tickets/classify`.

Eventually, `/api/tickets/process` becomes the main endpoint.
