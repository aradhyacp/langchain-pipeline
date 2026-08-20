import model from "../config/llm.js";
import { PromptTemplate } from "@langchain/core/prompts";
import { z } from "zod";

const askQuestion = async (question) =>{
    const response = await model.invoke(question)
    return response.content;
}

const classifyTemplate = PromptTemplate.fromTemplate(
    `Based on the user query can you classify whether the question asked by the user lands in the following category: Billing, Technical, others
    if the question is not in Billing, technical, then its others and it will be rejected only support query related to billing technical works
    query by user {query}`
)

const classifySchema = z.object({
    classification: z
        .enum(["Billing", "Technical", "Others"])
        .describe("The classification of the user query"),
    reason: z
        .string()
        .describe("Why did you classify it as the category give reason for it."),
})

const classifyQuery = async (message) => {
    const structuredModel = model.withStructuredOutput(classifySchema);
    const chain = classifyTemplate.pipe(structuredModel)
    const response = await chain.invoke({
        query:message
    })
    return response
    
}
export {askQuestion,classifyQuery}