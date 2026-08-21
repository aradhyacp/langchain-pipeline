import { ChatPromptTemplate } from "@langchain/core/prompts"
import model from "../config/llm.js"
import { intentSchema } from "../schemas/tickets.schemas.js"


const intentPrompt = ChatPromptTemplate.fromMessages([
    ["system",`You are a support analyst. Read the customer message and extract what they actually want done.

    Rules:
    - primaryIntent is the main request, written as an action, e.g. "Activate premium subscription"
    - secondaryIntent is the fallback request, or "None"
    - Do not invent requests the customer did not make
`],["human",`Customer message:
    {query}`]
])

const intentModel = model.withStructuredOutput(intentSchema,{
    name: "extract_intent",
})

const intentChain = intentPrompt.pipe(intentModel)

const analyzeIntent = async (message) =>{
    return intentChain.invoke({
        query: message
    })
}

export{analyzeIntent}