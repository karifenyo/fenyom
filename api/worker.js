const cors={
 "Access-Control-Allow-Origin":"*",
 "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
 "Access-Control-Allow-Headers":"Content-Type"
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...cors,"Cache-Control":"no-store"}})}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==="OPTIONS")return new Response(null,{headers:cors});
  if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"Fenyőm counter"});
  if(url.pathname==="/entry"&&request.method==="POST"){
   // Every successful evaluation is a new tree; do not deduplicate by browser.
   const entryId=crypto.randomUUID();
   await env.DB.prepare("INSERT INTO entries (number, visitor_id, created_at) SELECT COALESCE(MAX(number), 0) + 1, ?, CURRENT_TIMESTAMP FROM entries WHERE 1").bind(entryId).run();
   const row=await env.DB.prepare("SELECT number FROM entries WHERE visitor_id=?").bind(entryId).first();
   const total=await env.DB.prepare("SELECT COUNT(*) AS total FROM entries").first();
   return json({number:Number(row.number),total:Number(total.total)});
  }
  if(url.pathname==="/stats"&&request.method==="GET"){
   const row=await env.DB.prepare("SELECT COUNT(*) AS total FROM entries").first();
   return json({total:Number(row.total)});
  }
  return json({error:"Not found"},404);
 }
};
