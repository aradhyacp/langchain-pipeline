import { ChatOpenRouter } from "@langchain/openrouter";

const model = new ChatOpenRouter({
    model: "liquid/lfm-3-1.7b:free",
    temperature: 0.5
})

export default model