import { Router } from "express";
import { classifyTicket } from "../chains/classify.chain.js";
import { analyzeUrgency } from "../chains/urgency.chain.js";
import { analyzeIntent } from "../chains/intent.chain.js";


const ticketsRouter = Router()

ticketsRouter.post("/analyze",async (req,res)=>{
    try {
        const {query} = req.body
        const [classification,urgency,intent] = await Promise.all([
            classifyTicket(query),
            analyzeUrgency(query),
            analyzeIntent(query),
        ])

        return res.json({classification,urgency,intent})
    } catch (error) {
        return res.json({error: "failed"})
    }
})

export {ticketsRouter}