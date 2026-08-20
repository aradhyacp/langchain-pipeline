import { z } from "zod";

const classifySchema = z
  .object({
    classification: z
      .enum(["Billing", "Technical", "Others"])
      .describe("The classification of the user query"),
    reason: z
      .string()
      .describe("Why did you classify it as the category give reason"),
  })
  .describe(
    "Classify a customer support ticket into Billing, Technical or Others",
  );

const urgencySchema = z.object({
  priority: z
    .enum(["Low", "Medium", "High", "Crictical"])
    .describe(
      "How urgent is the ticket is for the support team, anything related to the billing will be critical, technical would in medium to up, others will be low",
    ),
  reason: z.string().describe("Why this priority was assigned."),
});

const responseSchema = z.object({
  response: z
    .string()
    .describe(
      "A polite, customer-facing reply that does not promise anything outside the allowed action and policy. Never reveal anything related to internal system.",
    ),
  requiresHumanReview: z
    .boolean()
    .describe(
      "True if the query requires a human intervention and if the query is out of the policy and no answer is available.",
    ),
  nextAction: z
    .string()
    .describe("The internal next step for the support team"),
});

export { classifySchema, urgencySchema, responseSchema };
