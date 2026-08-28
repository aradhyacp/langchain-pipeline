import { ChatOpenRouter } from "@langchain/openrouter";

const model = new ChatOpenRouter({
    model: process.env.MODEL,
    temperature: Number(process.env.TEMPERATURE ?? 0.5)
})

export default model