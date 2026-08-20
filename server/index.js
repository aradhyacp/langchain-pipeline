import express from 'express'
import "dotenv/config"
import askRoute from './routes/ask.js';

const app = express();
app.use(express.json()); 
const PORT = 3000;

app.get('/health',(req,res)=>{
    res.json({message:"Server healthy, running good!"})
})

app.use("/api",askRoute)

app.listen(PORT,()=>{
    console.log(`SERVER IS UP ON http://localhost:${PORT}`);
})