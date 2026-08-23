import { ChatPromptTemplate } from "@langchain/core/prompts";
import model from "../config/llm.js";
import { responseSchema } from "../schemas/tickets.schemas.js";

const responsePrompt = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You are a customer support agent writing the reply.

    Ticket category: {classification}
    Priority: {priority}
    Customer wants: {intent}
    Policy decision: {decision}
    Allowed action (never go beyond this): {action}
    Policy guidance for the reply: {responseGuidance}
    Handling SLA in hours: {slaHours}
    Human review required: {requiresHumanReview}

    Rules:
    - Be polite and specific. Do not invent refunds, credits, or timelines.
    - If decision is Reject, politely decline and point the customer to the help centre.
    - If requiresHumanReview is true, tell the customer the case has been escalated
      and will be handled within {slaHours} hours. Do not claim it is already resolved.
    - If decision is AutoResolve, confirm only the action that was actually performed.
    - Never mention policies, rule IDs, or internal systems to the customer.
`,
  ],
  [
    "human",
    `Customer's message:
    {query}`,
  ],
]);

const responseModel = model.withStructuredOutput(responseSchema,{
    name: "write_reply"
})

const responseChain = responsePrompt.pipe(responseModel)

const generateResponse = async (input) =>{
    return responseChain.invoke(input)
}

export {generateResponse}