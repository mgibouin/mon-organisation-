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
// HTTP headers. Require the exact application audience and owner in both modes.
// Keep the original strict signature verification as the separate JWT path.
export async function verifyNativeAccess(env,ctx){
  if(!["SANDBOX","PRODUCTION"].includes(env.BANK_MODE)||!ctx?.access)return null;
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
// Explicit, fixed diagnostic codes. Never expose token contents, identity,
// the configured values, or exceptions. The caller only shows codes in sandbox.
export async function checkJwtAccess(request,env){
  let issuer;
  try{issuer=config(env)}catch{return "CONFIG";}
  let h,c,header,claim,sig;
  try{
    const token=request.headers.get("Cf-Access-Jwt-Assertion");
    if(!token||token.length>16000)return "TOKEN";
    const parts=token.split(".");
    if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return "TOKEN";
    [header,claim,sig]=parts;h=decode(header);c=decode(claim);
    if(!h||!c||h.alg!=="RS256"||typeof h.kid!=="string"||!h.kid||h.kid.length>200||h.crit!==undefined||c.type!=="app")return "CLAIMS";
    if(c.iss!==issuer)return "ISSUER";
    if(!Array.isArray(c.aud)||!c.aud.includes(env.ACCESS_AUD))return "AUD";
    const now=Math.floor(Date.now()/1000);
    if(!Number.isSafeInteger(c.exp)||c.exp<=now||!Number.isSafeInteger(c.iat)||c.iat>now+30||
      (c.nbf!==undefined&&(!Number.isSafeInteger(c.nbf)||c.nbf>now+30)))return "TIME";
    if(typeof c.sub!=="string"||!c.sub||typeof c.email!=="string"||!c.email)return "IDENTITY";
  }catch{return "TOKEN";}
  let key;
  try{
    const match=k=>k.kid===h.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig");
    let list=await keys(issuer);key=list.find(match);
    // Refresh on rotation, at most once per minute.
    if(!key){const memo=cache.get(issuer);if(memo&&memo.expires-Date.now()>4*60000)return "KEY";list=await keys(issuer,true);key=list.find(match);}
    if(!key)return "KEY";
  }catch{return "KEYS";}
  try{
    // Use the Worker runtime's Web Crypto implementation directly.
    const publicKey=await crypto.subtle.importKey("jwk",{kty:"RSA",n:key.n,e:key.e,alg:"RS256",ext:true},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    const valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",publicKey,new Uint8Array(Buffer.from(sig,"base64url")),new TextEncoder().encode(header+"."+claim));
    if(!valid)return "SIGNATURE";
  }catch{return "CRYPTO";}
  if(c.email.toLowerCase()!==env.OWNER_EMAIL.trim().toLowerCase())return "OWNER";
  return "OK";
}
export async function verifyAccess(request,env){return await checkJwtAccess(request,env)==="OK";}
