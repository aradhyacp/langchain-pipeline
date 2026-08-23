import { classifyTicket } from "../chains/classify.chain.js"
import { analyzeIntent } from "../chains/intent.chain.js"
import { evaluatePolicy } from "../chains/policy.chain.js"
import { generateResponse } from "../chains/response.chain.js"
import { analyzeUrgency } from "../chains/urgency.chain.js"

const processTicket = async (query) =>{
    const [classification,urgency,intent]= await Promise.all([
        classifyTicket(query),
        analyzeUrgency(query),
        analyzeIntent(query)
    ])

    const policy = await evaluatePolicy({
        classification: classification.classification,
        intent: intent.primaryIntent,
        priority: urgency.priority,
        secondaryIntent: intent.secondaryIntent,
        query
    })

    const reply = await generateResponse({
        classification:classification.classification,
        priority:urgency.priority,
        intent: intent.primaryIntent,
        decision: policy.decision,
        action: policy.action,
        responseGuidance: policy.responseGuidance,
        slaHours: String(policy.slaHours),
        requiresHumanReview: String(policy.requiresHumanReview),
        query
    })

    return {
        ticket: query,
        classification,
        urgency,
        intent,
        policy,
        reply: { ...reply, requiresHumanReview: policy.requiresHumanReview },
    }
}

export {processTicket}