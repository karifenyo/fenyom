(()=>{"use strict";
const $=id=>document.getElementById(id),video=$("camera"),stage=$("cameraStage"),preview=$("resultPreview");
const state={stream:null,facing:"environment",sensor:false,roll:0,pitch:0,filteredRoll:null,filteredPitch:null,lastAt:0,beauty:null,timer:null,zoom:1,pointers:new Map(),pinchStart:0,pinchZoom:1,resultBlob:null,resultUrl:null,detectTimer:null,detectVotes:[],treeBox:null,treeDetected:false};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=v=>((v+180)%360+360)%360-180;
function toast(s){const e=$("toast");e.textContent=s;e.classList.add("show");clearTimeout(state.timer);state.timer=setTimeout(()=>e.classList.remove("show"),2600)}
function resize(){}
function setZoom(value){state.zoom=clamp(value,1,3.5);video.style.transform="scale("+state.zoom+")";$("zoomLevel").textContent="Nagyítás: "+state.zoom.toFixed(1)+"×"}
function pointerDown(e){if(!video.classList.contains("active"))return;stage.classList.add("zooming");stage.setPointerCapture?.(e.pointerId);state.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(state.pointers.size===2){const p=[...state.pointers.values()];state.pinchStart=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);state.pinchZoom=state.zoom}}
function pointerMove(e){if(!state.pointers.has(e.pointerId))return;state.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(state.pointers.size>=2){const p=[...state.pointers.values()].slice(0,2),distance=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);if(state.pinchStart>0)setZoom(state.pinchZoom*distance/state.pinchStart)}}
function pointerUp(e){state.pointers.delete(e.pointerId);if(state.pointers.size<2)state.pinchStart=0;if(!state.pointers.size)stage.classList.remove("zooming")}
function updateGauge(v){
 const angle=clamp(v,-15,15),rotation=angle*3;
 $("gaugeNeedle").style.transform="rotate("+rotation+"deg)";
 const circumference=214,portion=(angle+15)/30;
 $("gaugeActive").style.strokeDashoffset=String(circumference*(1-portion));
 $("angleValue").textContent=Math.abs(v).toFixed(1)+"°";
 $("directionValue").textContent=Math.abs(v)<.35?"Függőleges":v<0?"Balra dől":"Jobbra dől";
}
async function startCamera(){
 if(!navigator.mediaDevices?.getUserMedia){toast("Kamerához HTTPS és támogatott böngésző szükséges.");return}
 stopCamera();try{state.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:state.facing},width:{ideal:1920},height:{ideal:1080}}});video.srcObject=state.stream;await video.play();video.classList.add("active");preview.hidden=true;video.style.transform="scale("+state.zoom+")";$("cameraPlaceholder").hidden=true;$("cameraStatus").textContent="ÉLŐ KAMERA";startTreeDetection();$("startCamera").textContent="✓ Kamera aktív";$("startCamera").disabled=true;$("captureResult").disabled=false;resize();enableSensors()}catch(e){toast("A kamera nem indítható: "+e.message)}
}
function stopCamera(){clearInterval(state.detectTimer);state.detectTimer=null;if(state.stream)state.stream.getTracks().forEach(t=>t.stop());state.stream=null;video.srcObject=null;video.classList.remove("active")}
function enableSensors(){
 if(typeof DeviceOrientationEvent==="undefined"){toast("A készülék nem szolgáltat tájolási adatot.");return}
 const request=typeof DeviceOrientationEvent.requestPermission==="function"?DeviceOrientationEvent.requestPermission():Promise.resolve("granted");
 request.then(permission=>{if(permission!=="granted"){toast("A mozgásérzékelő engedélyezése szükséges.");return}window.addEventListener("deviceorientation",orientation,true);state.sensor=true;$("sensorStatus").textContent="◉ DŐLÉSSZENZOR AKTÍV"}).catch(()=>toast("A mozgásérzékelő nem engedélyezett."))
}
function orientation(e){
 if(!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
 const b=e.beta*Math.PI/180,g=e.gamma*Math.PI/180,screenAngle=(screen.orientation?.angle??window.orientation??0)*Math.PI/180;
 const gx=-Math.sin(g),gy=Math.sin(b)*Math.cos(g),gz=Math.cos(b)*Math.cos(g);
 const sx=gx*Math.cos(screenAngle)+gy*Math.sin(screenAngle),sy=-gx*Math.sin(screenAngle)+gy*Math.cos(screenAngle);
 const rawRoll=Math.atan2(sx,Math.max(1e-6,Math.abs(sy)))*180/Math.PI;
 const rawPitch=Math.atan2(gz,Math.hypot(sx,sy))*180/Math.PI;
 const now=performance.now(),dt=state.lastAt?Math.min((now-state.lastAt)/1000,.2):.05;state.lastAt=now;
 // Adaptive low-pass: stronger smoothing while still, quicker response to deliberate movement.
 const movement=state.filteredRoll===null?0:Math.abs(wrap(rawRoll-state.filteredRoll))+Math.abs(rawPitch-(state.filteredPitch??rawPitch));
 const tau=movement<1.2?.42:.20,alpha=1-Math.exp(-dt/tau);
 state.filteredRoll=state.filteredRoll===null?rawRoll:state.filteredRoll+wrap(rawRoll-state.filteredRoll)*alpha;
 state.filteredPitch=state.filteredPitch===null?rawPitch:state.filteredPitch+(rawPitch-state.filteredPitch)*alpha;
 state.roll=Math.abs(state.filteredRoll)<.2?0:state.filteredRoll;state.pitch=Math.abs(state.filteredPitch)<.2?0:state.filteredPitch;
 updateGauge(state.roll);$("horizontalValue").textContent=(state.roll<0?"Balra ":"Jobbra ")+Math.abs(state.roll).toFixed(1)+"°";$("verticalValue").textContent=(state.pitch<0?"Előre ":"Hátra ")+Math.abs(state.pitch).toFixed(1)+"°";
 $("sensorStatus").textContent="◉ DŐLÉSSZENZOR AKTÍV"
}
function detectChristmasTree(){
 // Shape-first live detector: green needles are a clue, not a hard gate.
 const W=240,H=300,c=document.createElement("canvas");c.width=W;c.height=H;
 const ctx=c.getContext("2d",{willReadFrequently:true}),sw=video.videoWidth,sh=video.videoHeight;
 if(!sw||!sh)return {ok:false,reason:"A kamerakép még nem olvasható."};
 const target=W/H,source=sw/sh;let cw=sw,ch=sh;if(source>target)cw=sh*target;else ch=sw/target;
 cw/=state.zoom;ch/=state.zoom;ctx.drawImage(video,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,W,H);
 const data=ctx.getImageData(0,0,W,H).data,mask=new Uint8Array(W*H);
 let count=0,minX=W,maxX=0,minY=H,maxY=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=(y*W+x)*4,R=data[i],G=data[i+1],B=data[i+2];
  const mx=Math.max(R,G,B),mn=Math.min(R,G,B),greenHue=G>=R*.99&&G>=B*.99&&(G-R)>-5;
  const needle=greenHue&&G>22&&((G-R)>3||(G-B)>5)&&mx-mn>5;
  if(needle){mask[y*W+x]=1;count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
 }
 // Evaluate silhouette by horizontal bands; allow gaps caused by ornaments and lights.
 const bands=12,rows=[];
 for(let b=0;b<bands;b++){
  const y0=Math.floor(H*(.08+b*.073)),y1=Math.floor(H*(.08+(b+1)*.073));
  let n=0,x0=W,x1=0;
  for(let y=y0;y<y1;y++)for(let x=0;x<W;x++)if(mask[y*W+x]){n++;x0=Math.min(x0,x);x1=Math.max(x1,x)}
  rows.push({n,w:n?x1-x0+1:0,cx:n?(x0+x1)/2:W/2});
 }
 const active=rows.filter(r=>r.n>=8&&r.w>=8),first=rows.findIndex(r=>r.n>=8&&r.w>=8),last=rows.map(r=>r.n>=8&&r.w>=8).lastIndexOf(true);
 const span=first<0?0:last-first+1;
 const top=rows.slice(0,4).filter(r=>r.w).map(r=>r.w),bottom=rows.slice(7).filter(r=>r.w).map(r=>r.w);
 const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
 const topW=avg(top),bottomW=avg(bottom);
 const taper=bottomW>topW*1.12 || rows.slice(2).some((r,i)=>r.w>0&&rows[Math.max(0,i)].w>0&&r.w>rows[Math.max(0,i)].w*1.05);
 const mid=rows.filter(r=>r.w).map(r=>r.cx),center=avg(mid);
 const tall=(maxY-minY)>H*.34,wide=(maxX-minX)>W*.12;
 const coverage=active.length/bands,greenDensity=count/(W*H);
 // Shape plus foliage evidence; no centering requirement and no strict green-pixel minimum.
 const score=(coverage*.42)+(tall?.20:0)+(taper?.18:0)+(wide?.10:0)+(greenDensity>.018?.10:0);
 const ok=active.length>=4&&span>=5&&tall&&wide&&score>=.42;
 const box=count?{x:minX/W,y:minY/H,w:(maxX-minX+1)/W,h:(maxY-minY+1)/H}:null;
 return {ok,confidence:score,box,reason:ok?"Karácsonyfa felismerve.":"A fa körvonalát még keresi a kamera."};
}
function updateTreeGuide(result){
 const guide=$("treeGuide"),label=$("treeGuideLabel");if(!guide)return;
 state.detectVotes.push(!!result.ok);if(state.detectVotes.length>5)state.detectVotes.shift();
 const stable=state.detectVotes.filter(Boolean).length>=3;
 state.treeDetected=stable;state.treeBox=result.box||state.treeBox;
 guide.classList.toggle("detected",stable);guide.classList.toggle("searching",!stable);
 label.textContent=stable?"Fenyőfa felismerve":"Fenyőfa keresése…";
 if(result.box){const b=result.box;guide.style.left=(b.x*100)+"%";guide.style.top=(b.y*100)+"%";guide.style.width=(b.w*100)+"%";guide.style.height=(b.h*100)+"%"}
 else {guide.style.left="20%";guide.style.top="10%";guide.style.width="60%";guide.style.height="80%"}
}
function startTreeDetection(){
 clearInterval(state.detectTimer);state.detectVotes=[];state.treeDetected=false;state.treeBox=null;
 updateTreeGuide({ok:false});
 state.detectTimer=setInterval(()=>{if(video.readyState>=2&&video.classList.contains("active"))updateTreeGuide(detectChristmasTree())},450);
}

function rateDecoration(){
 const w=160,h=160,c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(video,0,0,w,h);const data=x.getImageData(0,0,w,h).data;let colorful=0,bright=0,total=0;const bins=new Set(),q=[0,0,0,0];
 for(let y=8;y<h-8;y+=3)for(let xx=8;xx<w-8;xx+=3){const i=(y*w+xx)*4,R=data[i],G=data[i+1],B=data[i+2],mx=Math.max(R,G,B),mn=Math.min(R,G,B),sat=mx?(mx-mn)/mx:0;total++;if(sat>.34&&mx>65){colorful++;bins.add((R>>6)+":"+ (G>>6)+":"+(B>>6));q[(y>=h/2?2:0)+(xx>=w/2?1:0)]++}if((R+G+B)/3>175)bright++}
 const cr=colorful/total,br=bright/total,cov=q.filter(v=>v>4).length/4,div=Math.min(bins.size/18,1),score=clamp(Math.round(1+9*(.38*Math.min(cr/.22,1)+.22*Math.min(br/.18,1)+.22*cov+.18*div)),1,10);
 const reasons=[];reasons.push(cr>.12?"változatos színek":"visszafogott színvilág");reasons.push(br>.1?"fényes részletek":"kevés világos dís");reasons.push(cov>.5?"kiegyensúlyozott képi eloszlás":"a színek egyenetlenül oszlanak el");
 state.beauty={score,reason:reasons.join(" · ")};$("beautyScore").textContent=score;$("beautyLabel").textContent=["Visszafogott","Egyszerű","Letisztult","Kedves","Hangulatos","Ünnepi","Látványos","Gazdagon díszített","Ragyogó","Mesés"][score-1];$("beautyDetails").textContent=state.beauty.reason;return state.beauty
}
async function drawShareImage(){
 const rect=stage.getBoundingClientRect(),photoW=1032,photoH=photoW*rect.height/rect.width,footerY=photoH+48,out=document.createElement("canvas");
 out.width=1080;out.height=Math.ceil(footerY+246+24);const g=out.getContext("2d");
 g.fillStyle="#08251d";g.fillRect(0,0,out.width,out.height);
 const photo={x:24,y:24,w:photoW,h:photoH};
 g.save();g.beginPath();g.roundRect(photo.x,photo.y,photo.w,photo.h,24);g.clip();g.fillStyle="#020b08";g.fillRect(photo.x,photo.y,photo.w,photo.h);
 const vw=video.videoWidth,vh=video.videoHeight,fit=Math.min(rect.width/vw,rect.height/vh),dw=vw*fit*state.zoom,dh=vh*fit*state.zoom;
 // Render the same contain + centered pinch zoom composition visible in the live preview.
 const sx=photoW/rect.width,sy=photoH/rect.height;
 g.drawImage(video,photo.x+(rect.width-dw)/2*sx,photo.y+(rect.height-dh)/2*sy,dw*sx,dh*sy);
 g.strokeStyle="#f0cf69";g.lineWidth=2;g.shadowColor="#f0cf69aa";g.shadowBlur=5;g.beginPath();g.moveTo(photo.x+photoW/2,photo.y+photoH*.12);g.lineTo(photo.x+photoW/2,photo.y+photoH*.88);g.stroke();g.restore();
 g.strokeStyle="#d8b967";g.lineWidth=3;g.beginPath();g.roundRect(photo.x,photo.y,photo.w,photo.h,24);g.stroke();
 g.fillStyle="#102f25";g.beginPath();g.roundRect(24,footerY,1032,246,22);g.fill();
 const logo=new Image();logo.src="assets/fenyom-logo.png";try{await new Promise((resolve,reject)=>{logo.onload=resolve;logo.onerror=reject});g.drawImage(logo,52,footerY+22,118,118)}catch(_){}
 g.fillStyle="#c7d5c9";g.font="20px system-ui";g.fillText("KARÁCSONYFA ÉRTÉKELÉS",55,footerY+130);
 g.fillStyle="#e6c77b";g.font="bold 52px system-ui";g.textAlign="right";g.fillText((state.beauty?.score??"—")+"/10",1010,footerY+74);
 g.textAlign="left";g.fillStyle="#f5edda";g.font="bold 30px system-ui";g.fillText("Dőlés: "+Math.abs(state.roll).toFixed(1)+"°",55,footerY+167);
 g.fillStyle="#c7d5c9";g.font="24px system-ui";g.fillText((state.roll<-.25?"Balra":state.roll>.25?"Jobbra":"Függőleges")+" · "+(state.pitch<-.25?"Előre":state.pitch>.25?"Hátra":""),380,footerY+167);
 g.fillStyle="#b6c8bc";g.font="19px system-ui";g.fillText(state.beauty?.reason??"Játékos, képalapú díszítésértékelés",55,footerY+211);
 return new Promise(resolve=>out.toBlob(blob=>{const crop=document.createElement("canvas");crop.width=photoW;crop.height=Math.ceil(photoH);const cg=crop.getContext("2d");cg.drawImage(out,photo.x,photo.y,photo.w,photo.h,0,0,crop.width,crop.height);crop.toBlob(previewBlob=>resolve({blob,previewBlob}),"image/png")},"image/png"))
}
async function capture(){
 if(!video.classList.contains("active")||video.readyState<2){toast("Előbb indítsd el a kamerát.");return}
 try{const treeCheck=state.treeDetected?{ok:true}:detectChristmasTree();if(!treeCheck.ok){$("beautyScore").textContent="—";$("beautyLabel").textContent="Nem sikerült felismerni a karácsonyfát";$("beautyDetails").textContent=treeCheck.reason+" Igazítsd a fát a kép közepére, és próbáld újra.";toast("Karácsonyfa nem azonosítható biztosan. Kérlek, a fáról készíts képet.");return}rateDecoration();const result=await drawShareImage();if(!result?.blob||!result?.previewBlob){toast("A kép nem készíthető el.");return}
 state.resultBlob=result.blob;if(state.resultUrl)URL.revokeObjectURL(state.resultUrl);state.resultUrl=URL.createObjectURL(result.previewBlob);
 preview.src=state.resultUrl;preview.hidden=false;video.classList.remove("active");stopCamera();$("treeGuide").hidden=true;
 $("cameraPlaceholder").hidden=true;$("cameraStatus").textContent="ÉRTÉKELÉS ELKÉSZÜLT";$("sensorStatus").textContent="◉ KAMERA KIKAPCSOLVA";$("startCamera").disabled=false;$("startCamera").textContent="↻ Kamera újraindítása";
 $("cameraHint").textContent="Elkészült a megosztható eredménykép";$("captureResult").disabled=true;$("captureResult").textContent="✓ Értékelés elkészült";$("shareResult").hidden=false;
 window.removeEventListener("deviceorientation",orientation,true);state.sensor=false;
 }catch(e){toast("A rögzítés nem sikerült: "+e.message)}
}
async function shareResult(){if(!state.resultBlob)return;const file=new File([state.resultBlob],"fenyom-eredmeny.png",{type:"image/png"});try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:"Fenyőm – karácsonyfa értékelés",text:"A mi karácsonyfánk Fenyőm értékelése."});else{const a=document.createElement("a");a.href=state.resultUrl;a.download=file.name;a.click();toast("Az eredménykép letöltése elindult.")}}catch(e){if(e.name!=="AbortError")toast("A megosztás nem sikerült: "+e.message)}}
function newMeasurement(){if(state.resultUrl){URL.revokeObjectURL(state.resultUrl);state.resultUrl=null}state.resultBlob=null;preview.removeAttribute("src");preview.hidden=true;state.beauty=null;state.zoom=1;setZoom(1);$("beautyScore").textContent="—";$("beautyLabel").textContent="Még nincs értékelés";$("beautyDetails").textContent="A kép színvilága, fényessége és a díszítés eloszlása alapján.";$("startCamera").disabled=false;$("startCamera").textContent="▣ Új mérés indítása";$("captureResult").disabled=true;$("captureResult").textContent="✦ Értékelés és kép rögzítése";$("shareResult").hidden=true;$("cameraStatus").textContent="KAMERA KÉSZ";$("sensorStatus").textContent="◉ Érzékelőre vár";$("cameraPlaceholder").hidden=false;$("treeGuide").hidden=false;startCamera()}
$("startCamera").addEventListener("click",()=>{if(state.resultBlob)newMeasurement();else startCamera()});$("captureResult").addEventListener("click",capture);$("shareResult").addEventListener("click",shareResult);
$("flipCamera").addEventListener("click",async()=>{state.facing=state.facing==="environment"?"user":"environment";if(state.stream)await startCamera()});
window.addEventListener("beforeunload",stopCamera);stage.addEventListener("pointerdown",pointerDown);stage.addEventListener("pointermove",pointerMove);stage.addEventListener("pointerup",pointerUp);stage.addEventListener("pointercancel",pointerUp);
function initGauge(){const ticks=$("gaugeTicks");for(let i=0;i<=30;i+=5){const angle=(-90+i*6)*Math.PI/180,x1=90+Math.cos(angle)*58,y1=91+Math.sin(angle)*58,x2=90+Math.cos(angle)*65,y2=91+Math.sin(angle)*65;const line=document.createElementNS("http://www.w3.org/2000/svg","line");line.setAttribute("x1",x1);line.setAttribute("y1",y1);line.setAttribute("x2",x2);line.setAttribute("y2",y2);line.setAttribute("stroke","#e6c77b");line.setAttribute("stroke-width",i%10===0?2:1);ticks.appendChild(line)}}
initGauge();updateGauge(0)
})();