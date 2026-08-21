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
    .enum(["Low", "Medium", "High", "Critical"])
    .describe(
      "How urgently a human must handle this ticket, judged by customer impact",
    ),
  reason: z.string().describe("Why this priority was assigned."),
});

const intentSchema = z.object({
  primaryIntent: z
    .string()
    .describe("The single main thing the customer wants"),
  secondaryIntent: z
    .string()
    .describe("A fallback thing they want, or 'None' if nothing else"),
  customerSentiment: z
    .enum(["Calm", "Confused", "Frustrated", "Angry"])
    .describe("The emotional tone of the customer message"),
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

const policySchema = z.object({
    decision: z.enum(["AutoResolve","HumanReview","Reject"]).describe(""),
    action: z.string().describe(""),
    responseGuidance: z.string().describe(""),
    requiresHumanReview: z.boolean().describe(""),
    humanReviewReason: z.string().describe(""),
    salHours: z.number().describe(""),
    policyRefs: z.array(z.string()).describe("")
})

export { classifySchema, urgencySchema,intentSchema, responseSchema, policySchema };
