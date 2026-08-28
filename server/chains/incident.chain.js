import { ChatPromptTemplate } from "@langchain/core/prompts";
import model from "../config/llm.js";
import {
  customerResponse,
  diagnosisSchema,
  factsSchema,
  planSchema,
  teamResponse,
} from "../schemas/incident.schema.js";
import { RunnableLambda } from "@langchain/core/runnables";

const factChain = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You extract facts from an incident report.
    Return only what the report says. If something is not stated, use "Unknown".`,
  ],
  ["human", `{query}`],
]).pipe(
  model.withStructuredOutput(factsSchema, {
    name: "record_facts",
  }),
);

const diagnosisChain = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You are a support engineer. Name the most likely root cause for these facts.
        Do not invent facts that are not present. If the facts are too thin, say so in evidence
        and use a low confidence.`,
  ],
  [
    "human",
    `Product: {product}
        Symptom: {symptom}
        Impact: {impact}
        First seen: {firstSeen}`,
  ],
]).pipe(model.withStructuredOutput(diagnosisSchema, { name: "diagnose" }));

const planChain = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You plan remediation. Steps must be ordered, concrete and actionable.
        Never include a step you cannot justify from the cause.`,
  ],
  [
    "human",
    `Root cause: {cause}
        Confidence: {confidence}
        Impact: {impact}`,
  ],
]).pipe(model.withStructuredOutput(planSchema, { name: "plan_fix" }));

const teamChain = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You write an internal incident briefing for the support team.
    This is never shown to the customer, so it can be technical and blunt.

    Rules:
    - Use only the facts, diagnosis and plan given below. Do not invent details.
    - If confidence is below 0.5, say the cause is unconfirmed and must be verified
      before anyone promises a fix to a customer.
    - Steps and evidence may arrive as comma separated or JSON lists. Rewrite them
      as a numbered list in your body, in the order they must be executed.
    - The assignee you return must be the team that owns the plan.
    - Include what is still unknown, and what the team should check first.`,
  ],
  [
    "human",
    `Original report: {query}

    Product: {product}
    Symptom: {symptom}
    Impact: {impact}
    First seen: {firstSeen}

    Likely cause: {cause}
    Confidence: {confidence}
    Evidence: {evidence}

    Remediation plan: {steps}
    Owning team: {assignee}
    Estimated hours until the customer sees a fix: {etaHours}`,
  ],
]).pipe(
  model.withStructuredOutput(teamResponse, { name: "internal_team_response" }),
);

const customerChain = RunnableLambda.from(async (ctx) => ({
  ...ctx,
  stepsText: ctx.plan.steps.map((step, i) => `${i + 1}. ${step}`).join("\n"),
  etaHours: ctx.plan.etaHours,
}))
  .pipe(
    ChatPromptTemplate.fromMessages([
      [
        "system",
        `You write the customer-facing update. Be plain, calm and specific.

        Rules:
        - Describe only what the customer experiences and what happens next.
        - Never mention internal systems, team names, rule IDs, root causes or confidence.
        - Never quote internal step names verbatim; translate the plan into customer language.
        - Never promise a timeline other than the one given.
        - If the fix is not finished, say it is in progress. Never claim it is resolved.`,
      ],
      [
        "human",
        `Affected: {product}
        What happened: {symptom}
        Internal plan, for context only:
        {stepsText}
        Expected fix in: {etaHours} hours`,
      ],
    ]),
  )
  .pipe(
    model.withStructuredOutput(customerResponse, {
      name: "customer_end_response",
    }),
  );

const runStage = (stage, key) =>
  RunnableLambda.from(async (ctx) => {
    const output = await stage.invoke(ctx);
    return { ...ctx, ...output, [key]: output };
  });

const processIncident = RunnableLambda.from((query) => ({ query }))
  .pipe(runStage(factChain, "facts"))
  .pipe(runStage(diagnosisChain, "diagnosis"))
  .pipe(runStage(planChain, "plan"))
  .pipe(runStage(teamChain, "team"))
  .pipe(runStage(customerChain, "customer"));

export {
  factChain,
  diagnosisChain,
  planChain,
  teamChain,
  customerChain,
  runStage,
  processIncident,
};

