import { Router } from "express";
import { classifyTicket } from "../chains/classify.chain.js";
import { analyzeUrgency } from "../chains/urgency.chain.js";
import { analyzeIntent } from "../chains/intent.chain.js";
import { processTicket } from "../services/ticket.service.js";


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

ticketsRouter.post("/process",async (req,res)=>{
    try {
        const {query} = req.body
        if (!query || typeof query !== "string") {
            return res.status(400).json({ error: "query must be a non-empty string" })
        }

        const result = await processTicket(query)
        return res.json(result)
    } catch (error) {
        console.error(error)
        return res.status(500).json({ error: "ticket processing failed" })
    }
})

export {ticketsRouter}