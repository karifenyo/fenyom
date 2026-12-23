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
  if(url.pathname==="/share-click"&&request.method==="POST"){
   // One increment per explicit share-button action; frontend also locks the button per result.
   const row=await env.DB.prepare("UPDATE counter SET total=total+1 WHERE id=1 RETURNING total").first();
   return json({total:Number(row?.total??0)});
  }
  if(url.pathname==="/stats"&&request.method==="GET"){
   const row=await env.DB.prepare("SELECT total FROM counter WHERE id=1").first();
   return json({total:Number(row?.total??0)});
  }
  return json({error:"Not found"},404);
 }
};
