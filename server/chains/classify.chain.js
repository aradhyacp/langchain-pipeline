import model from "../config/llm.js";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { classifySchema } from "../schemas/tickets.schemas.js";

const classifyPrompt = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You are a support ticket classifier.

    Classify the customer's message into exactly one category:
    - Billing: payment, subscription, refund, invoice, plan access
    - Technical: crashes, errors, bugs, login failures, broken features
    - Others: anything unrelated to the product's billing or technical support

    If it is not clearly Billing or Technical, choose Others.
`,
  ],
  [
    "human",
    `Customer message:
    {query}`,
  ],
]);

const classifyModel = model.withStructuredOutput(classifySchema, {
  name: "classify_ticket",
});

const classifyChain = classifyPrompt.pipe(classifyModel);

const classifyTicket = async (message) =>{
    return classifyChain.invoke({
        query: message
    })
}

export {classifyTicket}
