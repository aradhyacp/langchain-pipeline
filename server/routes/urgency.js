import { Router } from "express";
import { analyzeUrgency } from "../chains/urgency.chain.js";

const urgencyRouter = Router()

urgencyRouter.post("/urgency",async (req, res)=>{
    const {query} = req.body;

    const response = await analyzeUrgency(query)
    return res.json(response)
})

export {urgencyRouter}