import { Router } from "express";
import { analyzeIntent } from "../chains/intent.chain.js";


const intentRouter = Router();

intentRouter.post("/intent",async (req,res)=>{
    const {query} = req.body;

    const response = await analyzeIntent(query)
    return res.json(response);
})

export {intentRouter}