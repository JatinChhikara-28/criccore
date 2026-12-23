// Loaded only by the isolated browser-test process. No live email or OAuth requests.
const {generateKeyPairSync}=require("node:crypto");
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const original=globalThis.fetch;
const photos=new Map();
if(!process.send || process.env.RESEND_API_KEY!=="test-only") throw Error("Missing fixture environment");
globalThis.fetch=async (input,init)=>{
  const url=String(input.url??input);
  if(url.startsWith("https://api.cloudinary.com/")){
    if(!url.startsWith("https://api.cloudinary.com/v1_1/criccore-test/image/")) throw Error("Test cloud required");
    const form=init.body, id=form.get("public_id");
    if(!id.startsWith("criccore/avatars/") || form.get("type")!=="authenticated" ||
       form.get("api_key")!=="123" || !/^[a-f0-9]{64}$/.test(form.get("signature"))) throw Error("Invalid test upload");
    if(url.endsWith("/destroy")){
      photos.delete(id);
      return Response.json({result:"ok"});
    }
    photos.set(id,await form.get("file").arrayBuffer());
    return Response.json({public_id:id,type:"authenticated",
      secure_url:"https://res.cloudinary.com/criccore-test/image/authenticated/v1/"+id+".webp"});
  }
  if(url.startsWith("https://res.cloudinary.com/")){
    const key=new URL(url).pathname.match(/^\/criccore-test\/image\/authenticated\/s--[^/]+--\/(criccore\/avatars\/[a-f0-9-]+)\.webp$/)?.[1];
    if(!photos.has(key)) return new Response(null,{status:404});
    return new Response(photos.get(key),{headers:{"content-type":"image/webp"}});
  }
  if(url==="https://api.resend.com/emails"){
    const body=JSON.parse(init.body);
    if(!body.to[0].endsWith("@example.invalid")) throw Error("Only test recipients allowed");
    const code=body.text.match(/^\d{6}$/m)?.[0];
    if(!code || !body.html?.includes(">"+code+"<") || !body.from.startsWith("CricCore <") ||
       !body.attachments?.[0]?.content || !body.html.includes("cid:"+body.attachments[0].content_id))
      throw Error("Incomplete verification message");
    process.send({email:body.to[0],code});
    return Response.json({id:"test"});
  }
  if(url==="https://oauth2.googleapis.com/token"){
    const {SignJWT}=await import("jose");
    const [nonce,email]=init.body.get("code").split("|");
    if(["invalid_client","invalid_grant"].includes(nonce)) return Response.json({error:nonce},{status:400});
    const id_token=await new SignJWT({email,email_verified:true,nonce,hd:"example.invalid"})
      .setProtectedHeader({alg:"RS256",kid:"fixture"}).setIssuedAt().setExpirationTime("5m")
      .setIssuer("https://accounts.google.com").setAudience("test-client").setSubject("subject-"+email).sign(privateKey);
    return Response.json({id_token});
  }
  if(url==="https://www.googleapis.com/oauth2/v3/certs")
    return Response.json({keys:[{...publicKey.export({format:"jwk"}),alg:"RS256",kid:"fixture"}]});
  return original(input,init);
};
