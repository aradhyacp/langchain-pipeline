import { processIncident } from "../chains/incident.chain.js";


const runIncident = async (query) =>{
    const startedAt = performance.now()
    const result = await processIncident.invoke(query)
    const total = Math.round(performance.now() - startedAt)

    return{
        ticket: query,
        facts: result.facts,
        diagnosis: result.diagnosis,
        plan: result.plan,
        internalResponse : result.team,
        customerResponse: result.customer,
        meta: {total,stages:5},
    }
}

export {runIncident}