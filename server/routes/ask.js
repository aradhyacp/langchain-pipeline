import {askQuestion} from "../services/langchain.services.js";
import { Router } from "express";
const askRoute = Router();

askRoute.post("/ask",async(req,res)=>{
    try {
        const {question} = req.body;

        if(!question){
            return res.json({error: "question not sent"});
        }

        const answer = await askQuestion(question);
        res.json({aiAnswer : answer})
    } catch (error) {
        res.json({error:"something went error"})
        
    }
})

export default askRoute