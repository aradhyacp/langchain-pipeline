import { billingPolicy } from "./billing.policy.js";
import { generalPolicy } from "./general.policy.js";
import { technicalPolicy } from "./technical.policy.js";

const selectPolicy = (classification) =>{
    if(classification === "Billing") return { name: "Billing Policy v3.2", text: billingPolicy}
    if(classification === "Technical") return { name: "Technical Policy v2.4", text: technicalPolicy}
    return {name: "General Policy v1.1", text: generalPolicy}
}

export{selectPolicy}