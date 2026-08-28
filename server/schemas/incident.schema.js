import { z } from "zod";

const factsSchema = z.object({
  product: z
    .string()
    .describe("The product or surface affected, for example 'Mobile app'"),
  symptom: z.string().describe("What the customer observes, in one sentence"),
  impact: z
    .enum(["SingleUser", "ManyUsers", "AllUsers"])
    .describe("How widely the problem is likely to be felt"),
  firstSeen: z
    .string()
    .describe("When it started, or 'Unknown' if the report does not say"),
});

const diagnosisSchema = z.object({
  cause: z.string().describe("The single most likely root cause"),
  confidence: z
    .number()
    .max(1.0)
    .min(0.0)
    .describe("Confidence in the cause, from 0 to 1"),
  evidence: z
    .array(z.string())
    .describe("Signals from the facts that support this cause"),
});

const planSchema = z.object({
  steps: z.array(z.string()).describe("Ordered, concrete remediation steps"),
  assignee: z
    .enum(["Support", "Engineering", "Billing"])
    .describe("The team that owns the fix"),
  etaHours: z
    .number()
    .describe("Estimated hours until the customer sees the fix"),
});

const teamResponse = z.object({
  subject: z
    .string()
    .describe("Short subject line, with issue faced and to be fixed"),
  body: z
    .string()
    .describe(
      "Internal Team to describe the issue with all details and with the relavant team assigned to solve this",
    ),
  assignee: z
    .enum(["Support", "Engineering", "Billing"])
    .describe("The team that owns the fix"),
});

const customerResponse = z.object({
  subject: z.string().describe("Short subject line, no internal detail"),
  body: z
    .string()
    .describe(
      "Customer-facing update, no internal detail, no invented promises",
    ),
});

export {
  factsSchema,
  diagnosisSchema,
  planSchema,
  teamResponse,
  customerResponse,
};
