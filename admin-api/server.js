const express = require("express");
const crypto = require("crypto");
const app = express();
app.use(express.json({limit:"10kb"}));
const allowed = (process.env.ALLOWED_ORIGIN || "https://shreyasvarun456-png.github.io").split(",").map(x=>x.trim());
app.use((req,res,next)=>{
  const origin=req.headers.origin;
  if(origin && allowed.includes(origin)){res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");}
  res.setHeader("Access-Control-Allow-Methods","POST,GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type,Authorization");
  if(req.method==="OPTIONS") return res.sendStatus(204);
  next();
});
const password=process.env.ADMIN_PASSWORD;
const secret=process.env.ADMIN_TOKEN_SECRET || crypto.randomBytes(48).toString("hex");
function tokenFor(exp){return crypto.createHmac("sha256",secret).update("undertale-yellow-admin:"+exp).digest("hex");}
function validToken(token){
  if(!secret || typeof token!=="string") return false;
  const parts=token.split(".");
  if(parts.length!==2) return false;
  const exp=Number(parts[0]);
  if(!Number.isFinite(exp) || exp<Date.now()) return false;
  const expected=tokenFor(exp);
  const a=Buffer.from(parts[1]), b=Buffer.from(expected);
  return a.length===b.length && crypto.timingSafeEqual(a,b);
}
app.get("/healthz",(req,res)=>res.json({ok:true,service:"undertale-yellow-admin-auth"}));
app.post("/api/login",(req,res)=>{
  if(!password || !secret) return res.status(503).json({ok:false,error:"Admin login is not configured yet."});
  const supplied=String(req.body?.password||"");
  const a=Buffer.from(supplied), b=Buffer.from(password);
  const match=a.length===b.length && crypto.timingSafeEqual(a,b);
  if(!match) return res.status(401).json({ok:false,error:"Incorrect password."});
  const exp=Date.now()+8*60*60*1000;
  res.json({ok:true,token:exp+"."+tokenFor(exp),expiresAt:exp});
});
app.get("/api/verify",(req,res)=>{
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!validToken(token)) return res.status(401).json({ok:false});
  res.json({ok:true});
});
const port=process.env.PORT||3000;
app.listen(port,"0.0.0.0",()=>console.log("Admin auth listening on",port));
