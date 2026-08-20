import model from "../config/llm.js";
import { classifyTicket } from "../chains/classify.chain.js";

const askQuestion = async (question) =>{
    const response = await model.invoke(question)
    return response.content;
}

const classifyQuery = async (message) => {
    return classifyTicket(message);
}

export {askQuestion,classifyQuery}