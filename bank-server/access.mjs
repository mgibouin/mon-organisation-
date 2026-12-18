import { createPublicKey, verify } from "node:crypto";

// Strict, fail-closed validation of Cloudflare Access application JWTs.
// No key URL, issuer, algorithm or identity is taken from untrusted claims.
const cache=new Map();
const decode=s=>JSON.parse(Buffer.from(s,"base64url").toString("utf8"));
function config(env){
  const u=new URL(env.ACCESS_TEAM_URL);
  if(u.protocol!=="https:"||!/^[-a-z0-9]+\.cloudflareaccess\.com$/.test(u.hostname)||u.username||u.password||u.port||u.pathname!=="/"||u.search||u.hash)throw Error("Invalid Access configuration");
  if(typeof env.ACCESS_AUD!=="string"||!env.ACCESS_AUD||typeof env.OWNER_EMAIL!=="string"||!env.OWNER_EMAIL.includes("@"))throw Error("Invalid Access configuration");
  return u.origin;
}
// Cloudflare Workers' native Access context is supplied by the runtime, not by
// HTTP headers. Use this documented verified identity path only in SANDBOX.
// Keep the original strict signature verification as the separate JWT path.
export async function verifyNativeAccess(env,ctx){
  if(env.BANK_MODE!=="SANDBOX"||!ctx?.access)return null;
  try{config(env)}catch{return "CONFIG";}
  try{
    if(ctx.access.aud!==env.ACCESS_AUD)return "AUD";
    const identity=await ctx.access.getIdentity();
    if(typeof identity?.email!=="string"||!identity.email)return "IDENTITY";
    if(identity.email.toLowerCase()!==env.OWNER_EMAIL.trim().toLowerCase())return "OWNER";
    return "OK";
  }catch{return "IDENTITY";}
}
async function keys(issuer,refresh=false){
  const memo=cache.get(issuer);if(!refresh&&memo&&memo.expires>Date.now())return memo.keys;
  const response=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"error",signal:AbortSignal.timeout(8000),headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("Could not verify access");
  const data=await response.json();
  if(!Array.isArray(data.keys)||!data.keys.length||data.keys.length>30)throw Error("Invalid Access verification keys");
  cache.set(issuer,{keys:data.keys,expires:Date.now()+5*60*1000});
  return data.keys;
}
export async function verifyAccess(request,env){
  try{
    const issuer=config(env),token=request.headers.get("Cf-Access-Jwt-Assertion");
    if(!token||token.length>16000)return false;
    const parts=token.split(".");
    if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return false;
    const [header,claim,sig]=parts, h=decode(header), c=decode(claim);
    const now=Math.floor(Date.now()/1000);
    if(h.alg!=="RS256"||typeof h.kid!=="string"||h.kid.length>200||h.crit!==undefined||c.type!=="app"||c.iss!==issuer||
      !Array.isArray(c.aud)||!c.aud.includes(env.ACCESS_AUD)||
      !Number.isSafeInteger(c.exp)||c.exp<=now||!Number.isSafeInteger(c.iat)||c.iat>now+30||
      (c.nbf!==undefined&&(!Number.isSafeInteger(c.nbf)||c.nbf>now+30))||
      typeof c.sub!=="string"||!c.sub||typeof c.email!=="string"||c.email.toLowerCase()!==env.OWNER_EMAIL.trim().toLowerCase())return false;
    let list=await keys(issuer), key=list.find(k=>k.kid===h.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig"));
    // Refresh on rotation, at most once per minute to avoid uncontrolled key lookups.
    if(!key){const memo=cache.get(issuer);if(memo&&memo.expires-Date.now()>4*60000)return false;list=await keys(issuer,true);key=list.find(k=>k.kid===h.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig"));}
    if(!key)return false;
    return verify("RSA-SHA256",Buffer.from(header+"."+claim),createPublicKey({key,format:"jwk"}),Buffer.from(sig,"base64url"));
  }catch{return false;}
}
