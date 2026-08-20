import { Router } from "express";
import { classifyQuery } from "../services/langchain.services.js"

const classifyRouter = Router()

classifyRouter.post("/classify", async (req, res) => {
    try {
        const { query } = req.body

        if (!query) {
            return res.status(400).json({ error: "query not sent" })
        }

        const result = await classifyQuery(query)
        return res.json(result)
    } catch (error) {
        console.error(error)
        return res.status(500).json({ error: "something went wrong" })
    }
})

export default classifyRouter
