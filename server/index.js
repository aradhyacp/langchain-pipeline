import express from 'express'
import "dotenv/config"
import askRoute from './routes/ask.js';
import classifyRouter from "./routes/classify.js"
import { urgencyRouter } from './routes/urgency.js';
import { intentRouter } from './routes/intent.js';
import { ticketsRouter } from './routes/tickets.js';
import { incidentRouter } from './routes/incident.js';

const app = express();
app.use(express.json()); 
const PORT = 3000;

app.get('/health',(req,res)=>{
    res.json({message:"Server healthy, running good!"})
})

app.use("/api",askRoute)
app.use("/api",classifyRouter)
app.use("/api",urgencyRouter)
app.use("/api",intentRouter)
app.use("/api",ticketsRouter)
app.use("/api",incidentRouter)


app.listen(PORT,()=>{
    console.log(`SERVER IS UP ON http://localhost:${PORT}`);
})