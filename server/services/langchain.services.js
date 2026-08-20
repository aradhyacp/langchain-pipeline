import model from "../config/llm.js";

const askQuestion = async (question) =>{
    const response = await model.invoke(question)
    return response.content;
}

export default askQuestion