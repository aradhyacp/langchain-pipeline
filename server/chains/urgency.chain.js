import model from "../config/llm.js";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { urgencySchema } from "../schemas/tickets.schemas.js";

const urgencyPrompt = ChatPromptTemplate.fromMessages([
    ["system",`You are a support triage assistant. Decide how urgently a human agent must handle this ticket.

    Priority levels:
    - Critical: customer cannot use a paid service at all, or money was taken with no access
    - High: paid customer blocked, or duplicate charge / security problem
    - Medium: real product problem with a workaround
    - Low: question, cosmetic issue, feature request

    Judge by impact on the customer, not by how angry they sound.`],
    ["human",`Customer message:
    {query}`]
])

const urgencyModel = model.withStructuredOutput(urgencySchema,{
    name: "assess_urgency",
})

const urgencyChain = urgencyPrompt.pipe(urgencyModel)

const analyzeUrgency = async (message) =>{
    return urgencyChain.invoke({
        query: message
    })
}

export {analyzeUrgency}