import { Router } from "express"
import { runIncident } from "../services/incident.service.js"

const incidentRouter = Router()
incidentRouter.post("/incident", async (req, res) => {
    try {
      const { query } = req.body
      if (!query || typeof query !== "string") {
        return res.status(400).json({ error: "query must be a non-empty string" })
      }
  
      return res.json(await runIncident(query))
    } catch (error) {
      console.error(error)
      return res.status(500).json({ error: "incident pipeline failed" })
    }
  })

export {incidentRouter}