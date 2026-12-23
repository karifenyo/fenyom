(()=>{"use strict";
const $=id=>document.getElementById(id),video=$("camera"),stage=$("cameraStage"),preview=$("resultPreview");

const state={entryNumber:null,entryTotal:null,shareCounted:false,stream:null,facing:"environment",sensor:false,roll:0,pitch:0,filteredRoll:null,filteredPitch:null,lastAt:0,beauty:null,timer:null,zoom:1,pointers:new Map(),pinchStart:0,pinchZoom:1,resultBlob:null,resultUrl:null,detectTimer:null,detectVotes:[],treeBox:null,treeDetected:false,detectMisses:0,trackMisses:0};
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
 stopCamera();try{state.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:state.facing},width:{ideal:1920},height:{ideal:1080}}});video.srcObject=state.stream;await video.play();video.classList.add("active");$("treeGuide").hidden=false;preview.hidden=true;video.style.transform="scale("+state.zoom+")";$("cameraPlaceholder").hidden=true;$("cameraStatus").textContent="ÉLŐ KAMERA";startTreeDetection();$("startCamera").textContent="✓ Kamera aktív";$("startCamera").disabled=true;$("captureResult").disabled=false;resize();enableSensors()}catch(e){toast("A kamera nem indítható: "+e.message)}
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
 const gx=Math.sin(g),gy=Math.sin(b)*Math.cos(g),gz=Math.cos(b)*Math.cos(g);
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
 updateGauge(state.roll);$("horizontalValue").textContent=(state.roll<0?"Balra ":"Jobbra ")+Math.abs(state.roll).toFixed(1)+"°";
 $("sensorStatus").textContent="◉ DŐLÉSSZENZOR AKTÍV"
}
function detectChristmasTree(){
 // Shape-first conifer detector: green pixels are only candidate material.
 // A candidate must form one coherent, centered silhouette that widens
 // progressively from a narrow crown to a broad lower canopy.
 const W=112,H=144,c=document.createElement("canvas");c.width=W;c.height=H;
 const ctx=c.getContext("2d",{willReadFrequently:true}),sw=video.videoWidth,sh=video.videoHeight;
 if(!sw||!sh)return {ok:false,reason:"A kamerakép még nem olvasható.",box:null};
 const target=W/H,source=sw/sh;let cw=sw,ch=sh;
 if(source>target)cw=sh*target;else ch=sw/target;
 cw/=state.zoom;ch/=state.zoom;
 ctx.drawImage(video,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,W,H);
 const d=ctx.getImageData(0,0,W,H).data;
 let rx0=0,ry0=0,rx1=W,ry1=H;
 const prev=state.treeBox;
 if(prev&&state.trackMisses<2){
  const px=prev.x*W,py=prev.y*H,pw=prev.w*W,ph=prev.h*H;
  const padX=Math.max(16,pw*.7),padY=Math.max(14,ph*.32);
  rx0=Math.max(0,Math.floor(px-padX));rx1=Math.min(W,Math.ceil(px+pw+padX));
  ry0=Math.max(0,Math.floor(py-padY));ry1=Math.min(H,Math.ceil(py+ph+padY));
 }
 const bands=14,rows=[];let minX=W,maxX=0,minY=H,maxY=0,total=0;
 for(let band=0;band<bands;band++){
  const y0=ry0+Math.floor(band*(ry1-ry0)/bands),y1=ry0+Math.floor((band+1)*(ry1-ry0)/bands);
  let lo=W,hi=-1,count=0,sx=0;
  for(let y=y0;y<y1;y+=2)for(let x=rx0;x<rx1;x+=2){
   const i=(y*W+x)*4,R=d[i],G=d[i+1],B=d[i+2];
   const green=(G>R*1.12&&G>B*1.08&&G>34)||(G>R*1.04&&G>B*1.16&&G>48&&G<170&&R<125&&B<145);
   if(green){count++;sx+=x;lo=Math.min(lo,x);hi=Math.max(hi,x)}
  }
  rows.push({lo,hi,count,cx:count?sx/count:null,width:count?hi-lo+1:0,y0,y1});
  if(count>=5){minX=Math.min(minX,lo);maxX=Math.max(maxX,hi);minY=Math.min(minY,y0);maxY=Math.max(maxY,y1-1);total+=count}
 }
 const valid=rows.filter(r=>r.count>=5);
 if(valid.length<11||valid[0].y0>ry0+(ry1-ry0)*.24||valid[valid.length-1].y1<ry0+(ry1-ry0)*.76)
  return {ok:false,reason:"Fenyőfa teljes sziluettjének keresése.",box:null};
 // Reject fragmented detections and gaps: foliage must span almost the full height.
 let longest=0,run=0;
 for(const r of rows){run=r.count>=5?run+1:0;longest=Math.max(longest,run)}
 if(longest<11)return {ok:false,reason:"Nem folytonos fenyőfa-alakzat.",box:null};
 const widths=rows.map(r=>r.width),centers=rows.filter(r=>r.count>=5).map(r=>r.cx);
 const top=widths.slice(0,4).filter(Boolean),middle=widths.slice(5,10).filter(Boolean),bottom=widths.slice(10).filter(Boolean);
 const median=a=>{const z=[...a].sort((x,y)=>x-y);return z[Math.floor(z.length/2)]||0};
 const topW=median(top),midW=median(middle),bottomW=median(bottom);
 const overallW=maxX-minX+1,bh=maxY-minY+1;
 // Count meaningful widening steps down the silhouette; a broad green rectangle
 // or a cluster of unrelated green objects does not satisfy this profile.
 let widening=0,shrinking=0,last=0;
 for(const w of widths){if(!w)continue;if(last){if(w>=last*.88)widening++;else if(w<last*.72)shrinking++}last=w}
 const center=centers.reduce((a,b)=>a+b,0)/centers.length;
 const centerSpread=Math.max(...centers)-Math.min(...centers);
 const centered=Math.abs(center-(rx0+rx1)/2)<(rx1-rx0)*.22&&centerSpread<(rx1-rx0)*.34;
 const tapered=topW>0&&bottomW>topW*1.65&&midW>=topW*1.12&&bottomW>midW*.92;
 const proportions=bh>=Math.max(48,(ry1-ry0)*.48)&&overallW>=16&&bh/overallW>=.85&&bh/overallW<=4.2;
 if(!centered||!tapered||widening<8||shrinking>3||!proportions||total<42)
  return {ok:false,reason:"A felismert forma nem eléggé hasonlít egy teljes karácsonyfára.",box:null};
 const box={x:Math.max(0,minX/W-.025),y:Math.max(0,minY/H-.025),w:Math.min(1,(maxX-minX+1)/W+.05),h:Math.min(1,(maxY-minY+1)/H+.05)};
 return {ok:true,confidence:.86,box,reason:"Fenyőfa sziluett felismerve."};
}
function updateTreeGuide(result){
 const guide=$("treeGuide"),label=$("treeGuideLabel");if(!guide)return;
 guide.hidden=false;
 state.detectVotes.push(!!result.ok);
 if(state.detectVotes.length>3)state.detectVotes.shift();
 if(result.ok){
  state.detectMisses=0;state.trackMisses=0;
  if(state.treeBox){
   const old=state.treeBox,b=result.box,k=.32;
   state.treeBox={x:old.x+(b.x-old.x)*k,y:old.y+(b.y-old.y)*k,w:old.w+(b.w-old.w)*k,h:old.h+(b.h-old.h)*k};
  }else if(state.detectVotes.filter(Boolean).length>=3)state.treeBox={...result.box};
 }else{
  state.detectMisses=(state.detectMisses||0)+1;state.trackMisses=(state.trackMisses||0)+1;
  if(state.detectMisses>=2)state.treeBox=null;
 }
 const stable=state.detectVotes.length===3&&state.detectVotes.every(Boolean)&&!!state.treeBox;
 state.treeDetected=stable;
 guide.classList.toggle("detected",stable);guide.classList.toggle("searching",!stable);
 label.textContent=stable?"Fenyőfa felismerve":"Fenyőfa keresése…";
 const b=stable?state.treeBox:null;
 if(b){guide.style.left=(b.x*100)+"%";guide.style.top=(b.y*100)+"%";guide.style.width=(b.w*100)+"%";guide.style.height=(b.h*100)+"%"}
 else {guide.style.left="18%";guide.style.top="8%";guide.style.width="64%";guide.style.height="84%"}
}
function startTreeDetection(){
 $("treeGuide").hidden=false;clearInterval(state.detectTimer);state.detectVotes=[];state.treeDetected=false;state.treeBox=null;state.detectMisses=0;state.trackMisses=0;
 updateTreeGuide({ok:false});
 state.detectTimer=setInterval(()=>{if(video.readyState>=2&&video.classList.contains("active"))updateTreeGuide(detectChristmasTree())},220);
}

function rateDecoration(){
 const w=160,h=160,c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(video,0,0,w,h);const data=x.getImageData(0,0,w,h).data;let colorful=0,bright=0,total=0;const bins=new Set(),q=[0,0,0,0];
 for(let y=8;y<h-8;y+=3)for(let xx=8;xx<w-8;xx+=3){const i=(y*w+xx)*4,R=data[i],G=data[i+1],B=data[i+2],mx=Math.max(R,G,B),mn=Math.min(R,G,B),sat=mx?(mx-mn)/mx:0;total++;if(sat>.34&&mx>65){colorful++;bins.add((R>>6)+":"+ (G>>6)+":"+(B>>6));q[(y>=h/2?2:0)+(xx>=w/2?1:0)]++}if((R+G+B)/3>175)bright++}
 const cr=colorful/total,br=bright/total,cov=q.filter(v=>v>4).length/4,div=Math.min(bins.size/18,1),score=clamp(Math.round(1+9*(.38*Math.min(cr/.22,1)+.22*Math.min(br/.18,1)+.22*cov+.18*div)),1,10);
 const reasons=[];reasons.push(cr>.12?"változatos színek":"visszafogott színvilág");reasons.push(br>.1?"fényes részletek":"kevés világos dís");reasons.push(cov>.5?"kiegyensúlyozott képi eloszlás":"a színek egyenetlenül oszlanak el");
 state.beauty={score,reason:reasons.join(" · ")};$("beautyScore").textContent=score;$("beautyLabel").textContent=["Visszafogott","Egyszerű","Letisztult","Kedves","Hangulatos","Ünnepi","Látványos","Gazdagon díszített","Ragyogó","Mesés"][score-1];$("beautyDetails").textContent=state.beauty.reason;return state.beauty
}
// Read the approximate community share-click total for the next result image.
async function loadShareCount(){
 const endpoint=window.FENYOM_COUNTER_API,key=window.FENYOM_COUNTER_KEY;
 if(!endpoint||!key){state.entryNumber=null;return null}
 try{
  const response=await fetch(endpoint.replace(/\/$/,"")+"/get/"+encodeURIComponent(key),{cache:"no-store"});
  if(response.status===404){state.entryNumber=0;return 0}
  if(!response.ok)throw new Error("HTTP "+response.status);
  const data=await response.json(),total=Number(data.value);
  if(!Number.isSafeInteger(total)||total<0)throw new Error("Érvénytelen számláló-válasz");
  state.entryNumber=total;return total;
 }catch(error){console.warn("Fenyőm közös kattintásszámláló nem érhető el:",error);state.entryNumber=null;return null}
}
function recordShareClick(){
 const endpoint=window.FENYOM_COUNTER_API,key=window.FENYOM_COUNTER_KEY;
 if(state.shareCounted)return;
 state.shareCounted=true;
 $("shareResult").disabled=true;
 $("shareResult").textContent="✓ Megosztás elindítva";
 if(!endpoint||!key)return;
 fetch(endpoint.replace(/\/$/,"")+"/hit/"+encodeURIComponent(key),{method:"GET",cache:"no-store",keepalive:true})
  .then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json()})
  .then(data=>{const total=Number(data.value);if(Number.isSafeInteger(total)&&total>=0)state.entryNumber=total})
  .catch(error=>console.warn("A megosztáskattintás számlálása nem sikerült:",error));
}
async function drawShareImage(snapshot){
 const rect=stage.getBoundingClientRect(),sourceRatio=rect.height/rect.width;
 // Cap result image to about 1.15 megapixels on mobile while preserving portrait ratio.
 const photoW=Math.min(1280,Math.round(Math.sqrt(1800000/sourceRatio)));
 const photoH=Math.round(photoW*sourceRatio),out=document.createElement("canvas");
 out.width=photoW;out.height=photoH;const g=out.getContext("2d");
 const vw=snapshot.width,vh=snapshot.height,fit=Math.min(rect.width/vw,rect.height/vh),dw=vw*fit*state.zoom,dh=vh*fit*state.zoom;
 const sx=photoW/rect.width,sy=photoH/rect.height;
 g.fillStyle="#020b08";g.fillRect(0,0,out.width,out.height);
 g.save();g.beginPath();g.rect(0,0,photoW,photoH);g.clip();
 g.drawImage(snapshot,(rect.width-dw)/2*sx,(rect.height-dh)/2*sy,dw*sx,dh*sy);
 g.restore();
 // Draw the Fenyőm wordmark directly on the canvas: no external SVG/image load race.
 g.save();
 g.fillStyle="rgba(3,20,15,.62)";g.beginPath();g.roundRect(20,18,250,82,18);g.fill();
 g.shadowColor="rgba(244,204,105,.18)";g.shadowBlur=1;
 g.textAlign="left";g.textBaseline="alphabetic";
 g.font="italic 700 58px Georgia, 'Times New Roman', serif";
 g.lineJoin="round";g.lineWidth=1.1;g.strokeStyle="#76501b";g.strokeText("Fenyőm",34,79);
 const wordGold=g.createLinearGradient(0,27,0,82);
 wordGold.addColorStop(0,"#fff4c4");wordGold.addColorStop(.42,"#f1d17a");wordGold.addColorStop(1,"#c18a2e");
 g.fillStyle=wordGold;g.fillText("Fenyőm",34,79);
 g.restore();
 // Keskeny, áttetsző karácsonyfa alakú értékelőpanel a fotó felső sarkában.
 // A felső elhelyezés és a lefelé szélesedő forma kevésbé takarja a fa törzsét/alsó ágait.
 const panelW=258,panelH=326,panelX=photoW-panelW-22,panelY=Math.round(photoH*.075);
 const cx=panelX+panelW/2;
 const treePath=()=>{
  g.beginPath();
  g.moveTo(cx,panelY+8);
  g.lineTo(cx+27,panelY+48);g.lineTo(cx+17,panelY+48);
  g.lineTo(cx+51,panelY+101);g.lineTo(cx+36,panelY+101);
  g.lineTo(cx+76,panelY+160);g.lineTo(cx+56,panelY+160);
  g.lineTo(cx+99,panelY+220);g.lineTo(cx+70,panelY+220);
  g.lineTo(cx+70,panelY+276);g.lineTo(cx-70,panelY+276);
  g.lineTo(cx-70,panelY+220);g.lineTo(cx-99,panelY+220);
  g.lineTo(cx-56,panelY+160);g.lineTo(cx-76,panelY+160);
  g.lineTo(cx-36,panelY+101);g.lineTo(cx-51,panelY+101);
  g.lineTo(cx-17,panelY+48);g.lineTo(cx-27,panelY+48);
  g.closePath();
 };
 g.save();g.shadowColor="rgba(0,0,0,.24)";g.shadowBlur=15;
 g.fillStyle="rgba(4,29,21,.49)";treePath();g.fill();
 g.shadowBlur=0;g.strokeStyle="rgba(235,199,111,.58)";g.lineWidth=1.8;treePath();g.stroke();
 // Small gold star crowns the tree-shaped glass panel.
 g.save();g.translate(cx,panelY+18);g.fillStyle="rgba(244,212,126,.88)";g.shadowColor="#f4d47e";g.shadowBlur=8;
 g.beginPath();for(let i=0;i<10;i++){const r=i%2?5:11,ang=-Math.PI/2+i*Math.PI/5;const px=Math.cos(ang)*r,py=Math.sin(ang)*r;i?g.lineTo(px,py):g.moveTo(px,py)}g.closePath();g.fill();g.restore();
 g.textAlign="center";g.fillStyle="rgba(255,244,218,.96)";g.font="bold 13px system-ui";
 g.fillText("FENYŐM ÉRTÉKELÉSE",cx,panelY+112);
 g.fillStyle="rgba(241,210,127,.98)";g.font="bold 43px system-ui";
 g.fillText((state.beauty?.score??"—")+"/10",cx,panelY+169);
 g.strokeStyle="rgba(255,255,255,.25)";g.lineWidth=1;g.beginPath();g.moveTo(cx-55,panelY+188);g.lineTo(cx+55,panelY+188);g.stroke();
 g.fillStyle="rgba(255,248,235,.96)";g.font="bold 15px system-ui";g.fillText("DŐLÉS",cx,panelY+219);
 g.fillStyle="rgba(233,207,139,.98)";g.font="bold 25px system-ui";g.fillText(Math.abs(state.roll).toFixed(1)+"°",cx,panelY+251);
 g.fillStyle="rgba(255,244,226,.96)";g.font="14px system-ui";g.fillText(state.roll<-.25?"Balra dől":state.roll>.25?"Jobbra dől":"Függőleges",cx,panelY+273);
 g.fillStyle="rgba(230,239,229,.96)";g.font="bold 13px system-ui";
 const communityText=Number.isInteger(state.entryNumber)?"Ez a "+state.entryNumber+". csodálatos fa!":"";
 if(communityText)g.fillText(communityText,cx,panelY+300);
 g.restore();
 // Richer festive gold frame: layered rails, engraved scrollwork, beadwork and ornaments.
 g.save();
 const gold="#f4d58b",light="#fff0bd",deep="#a87327";
 g.shadowColor="rgba(246,205,111,.62)";g.shadowBlur=9;
 g.strokeStyle="rgba(224,183,91,.98)";g.lineWidth=4;
 g.beginPath();g.roundRect(3,3,photoW-6,photoH-6,25);g.stroke();
 g.shadowBlur=0;
 g.strokeStyle="rgba(255,239,190,.94)";g.lineWidth=1.35;
 g.beginPath();g.roundRect(10,10,photoW-20,photoH-20,21);g.stroke();
 g.strokeStyle="rgba(193,143,54,.9)";g.lineWidth=1;
 g.beginPath();g.roundRect(17,17,photoW-34,photoH-34,17);g.stroke();
 // Fine beaded inner rail.
 g.fillStyle=gold;
 for(let x=34;x<photoW-30;x+=17){g.beginPath();g.arc(x,22,1.7,0,Math.PI*2);g.fill();g.beginPath();g.arc(x,photoH-22,1.7,0,Math.PI*2);g.fill()}
 for(let y=39;y<photoH-34;y+=17){g.beginPath();g.arc(22,y,1.7,0,Math.PI*2);g.fill();g.beginPath();g.arc(photoW-22,y,1.7,0,Math.PI*2);g.fill()}
 // Ornate mirrored corner scrolls with leaves and diamond settings.
 const corner=(x,y,sx,sy)=>{
  g.save();g.translate(x,y);g.scale(sx,sy);
  g.lineCap="round";g.strokeStyle=gold;g.lineWidth=2.4;
  g.beginPath();g.moveTo(0,66);g.bezierCurveTo(0,25,20,0,66,0);g.stroke();
  g.beginPath();g.moveTo(9,48);g.bezierCurveTo(18,30,31,17,49,9);g.stroke();
  g.beginPath();g.moveTo(17,55);g.bezierCurveTo(25,42,37,35,51,32);g.stroke();
  g.beginPath();g.moveTo(34,17);g.bezierCurveTo(47,19,51,29,44,37);g.bezierCurveTo(38,42,31,36,35,31);g.stroke();
  g.fillStyle="rgba(244,213,139,.95)";
  const leaf=(x,y,angle)=>{g.save();g.translate(x,y);g.rotate(angle);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(13,-13,19,0);g.quadraticCurveTo(10,12,0,0);g.fill();g.restore()};
  leaf(14,39,-.7);leaf(29,23,.5);leaf(45,12,-.2);leaf(39,48,.8);
  g.fillStyle=light;g.strokeStyle=deep;g.lineWidth=1;
  g.beginPath();g.moveTo(55,0);g.lineTo(62,7);g.lineTo(55,14);g.lineTo(48,7);g.closePath();g.fill();g.stroke();
  g.restore();
 };
 // Leave the upper-left corner clear so the Fenyőm wordmark has its own space.
 corner(photoW-19,19,-1,1);corner(19,photoH-19,1,-1);corner(photoW-19,photoH-19,-1,-1);
 // Centerpiece medallions on each side.
 const medallion=(x,y,rot=0)=>{
  g.save();g.translate(x,y);g.rotate(rot);
  g.fillStyle="rgba(9,34,25,.86)";g.strokeStyle=gold;g.lineWidth=1.8;
  g.beginPath();g.arc(0,0,13,0,Math.PI*2);g.fill();g.stroke();
  g.strokeStyle=light;g.lineWidth=1;
  g.beginPath();g.arc(0,0,9,0,Math.PI*2);g.stroke();
  g.fillStyle=gold;g.beginPath();for(let i=0;i<8;i++){const rr=i%2?3:7,a=-Math.PI/2+i*Math.PI/4,px=Math.cos(a)*rr,py=Math.sin(a)*rr;i?g.lineTo(px,py):g.moveTo(px,py)}g.closePath();g.fill();
  g.restore();
 };
 medallion(photoW/2,11);medallion(photoW/2,photoH-11);medallion(11,photoH/2,Math.PI/2);medallion(photoW-11,photoH/2,Math.PI/2);
 // Tiny hanging baubles tucked into the upper side rails.
 for(const x of [photoW*.42,photoW*.68]){
  g.strokeStyle=gold;g.lineWidth=1.4;g.beginPath();g.moveTo(x,18);g.lineTo(x,35);g.stroke();
  g.fillStyle="rgba(9,34,25,.9)";g.strokeStyle=light;g.lineWidth=1.5;
  g.beginPath();g.arc(x,42,6,0,Math.PI*2);g.fill();g.stroke();
  g.fillStyle=gold;g.beginPath();g.arc(x-2,40,1.5,0,Math.PI*2);g.fill();
 }
 g.restore(); g.restore();
 return new Promise((resolve,reject)=>out.toBlob(blob=>blob?resolve({blob,previewBlob:blob}):reject(new Error("JPEG-kódolás sikertelen")),"image/jpeg",.84));
}
async function capture(){
 if(!video.classList.contains("active")||video.readyState<2){toast("Előbb indítsd el a kamerát.");return}
 const captureButton=$("captureResult");
 if(captureButton.disabled)return;
 captureButton.disabled=true;captureButton.textContent="Kép készítése…";
 try{
  const treeCheck=detectChristmasTree();
  if(!state.treeDetected||!treeCheck.ok){$("beautyScore").textContent="—";$("beautyLabel").textContent="Nem sikerült felismerni a karácsonyfát";$("beautyDetails").textContent=treeCheck.reason+" Igazítsd a fát a kép közepére, és próbáld újra.";toast("Karácsonyfa nem azonosítható biztosan. Kérlek, a fáról készíts képet.");captureButton.disabled=false;captureButton.textContent="✦ Értékelés és kép rögzítése";return}
  // Stop the frequent image-analysis loop immediately; it must not compete with image encoding on mobile.
  if(state.detectTimer){clearInterval(state.detectTimer);state.detectTimer=null}
  // Freeze the exact camera frame synchronously at the tap.
  const snapshot=document.createElement("canvas");
  const captureScale=Math.min(1,1280/video.videoWidth);snapshot.width=Math.round(video.videoWidth*captureScale);snapshot.height=Math.round(video.videoHeight*captureScale);
  snapshot.getContext("2d").drawImage(video,0,0,snapshot.width,snapshot.height);
  rateDecoration();
  // Show the frozen photo immediately instead of leaving the live camera visible while the result is composed.
  preview.src=snapshot.toDataURL("image/jpeg",.88);preview.hidden=false;
  video.pause();video.classList.remove("active");stopCamera();
  $("cameraStatus").textContent="KÉP FELDOLGOZÁSA";
  $("cameraHint").textContent="A rögzített kép kiértékelése folyamatban…";
  state.shareCounted=false;$("shareResult").disabled=false;$("shareResult").textContent="↗ Megosztás a Fenyőm csoportban";await loadShareCount();const result=await drawShareImage(snapshot);if(!result?.blob||!result?.previewBlob){toast("A kép nem készíthető el.");captureButton.disabled=false;captureButton.textContent="✦ Értékelés és kép rögzítése";return}
 state.resultBlob=result.blob;if(state.resultUrl)URL.revokeObjectURL(state.resultUrl);state.resultUrl=URL.createObjectURL(result.previewBlob);
 preview.src=state.resultUrl;preview.hidden=false;video.classList.remove("active");stopCamera();$("treeGuide").hidden=true;
 $("cameraPlaceholder").hidden=true;$("cameraStatus").textContent="ÉRTÉKELÉS ELKÉSZÜLT";$("sensorStatus").textContent="◉ KAMERA KIKAPCSOLVA";$("startCamera").disabled=false;$("startCamera").textContent="↻ Kamera újraindítása";
 $("cameraHint").textContent="Elkészült a megosztható eredménykép";$("captureResult").disabled=true;$("captureResult").textContent="✓ Értékelés elkészült";$("shareResult").hidden=false;
 window.removeEventListener("deviceorientation",orientation,true);state.sensor=false;
 }catch(e){captureButton.disabled=false;captureButton.textContent="✦ Értékelés és kép rögzítése";toast("A rögzítés nem sikerült: "+e.message)}
}
function fallbackShare(groupUrl,message){
 // Explicit fallback: save the image locally, then take the user to the Fenyőm group.
 const a=document.createElement("a");
 a.href=state.resultUrl;
 a.download="fenyom-eredmeny.jpg";
 a.hidden=true;
 document.body.appendChild(a);
 a.click();
 a.remove();
 toast(message);
 // Navigate in the same tab so popup blockers cannot silently prevent the group from opening.
 window.location.assign(groupUrl);
}
function shareResult(){
 if(!state.resultBlob||state.shareCounted)return;
 recordShareClick();
 const groupUrl="https://www.facebook.com/share/g/1EpkGKMq37/";
 let file;
 try{
  file=new File([state.resultBlob],"fenyom-eredmeny.jpg",{type:"image/jpeg"});
 }catch(e){
  fallbackShare(groupUrl,"A közvetlen képtovábbítás nem támogatott. A kép mentése után megnyitjuk a Fenyőm csoportot.");
  return;
 }
 const payload={
  files:[file],
  title:"Fenyőm – karácsonyfa értékelés",
  text:"A mi karácsonyfánk Fenyőm értékelése.\nCsatlakozz a Fenyőm csoporthoz: "+groupUrl
 };
 // Web Share must be invoked synchronously from this button gesture.
 if(typeof navigator.share!=="function"||typeof navigator.canShare!=="function"||!navigator.canShare({files:[file]})){
  fallbackShare(groupUrl,"A telefon nem támogatja a közvetlen képfájl-megosztást. A kép mentése után megnyitjuk a Fenyőm csoportot.");
  return;
 }
 try{
  const sharing=navigator.share(payload);
  sharing.then(()=>toast("A kép átadása sikerült. A közzétételt a Facebookon te hagyhatod jóvá."))
   .catch(error=>{
    if(error&&error.name==="AbortError")return;
    fallbackShare(groupUrl,"A Facebookos képtovábbítás nem sikerült. A képet elmentjük, és megnyitjuk a Fenyőm csoportot.");
   });
 }catch(error){
  if(error&&error.name==="AbortError")return;
  fallbackShare(groupUrl,"A közvetlen megosztás nem indult el. A kép mentése után megnyitjuk a Fenyőm csoportot.");
 }
}
function newMeasurement(){state.shareCounted=false;$("shareResult").disabled=false;$("shareResult").textContent="↗ Megosztás a Fenyőm csoportban";if(state.resultUrl){URL.revokeObjectURL(state.resultUrl);state.resultUrl=null}state.resultBlob=null;preview.removeAttribute("src");preview.hidden=true;state.beauty=null;state.zoom=1;setZoom(1);$("beautyScore").textContent="—";$("beautyLabel").textContent="Még nincs értékelés";$("beautyDetails").textContent="A kép színvilága, fényessége és a díszítés eloszlása alapján.";$("startCamera").disabled=false;$("startCamera").textContent="▣ Új mérés indítása";$("captureResult").disabled=true;$("captureResult").textContent="✦ Értékelés és kép rögzítése";$("shareResult").hidden=true;state.shareCounted=false;$("shareResult").disabled=false;$("shareResult").textContent="↗ Megosztás a Fenyőm csoportban";$("cameraStatus").textContent="KAMERA KÉSZ";$("sensorStatus").textContent="◉ Érzékelőre vár";$("cameraPlaceholder").hidden=false;$("treeGuide").hidden=false;startCamera()}
$("startCamera").addEventListener("click",()=>{if(state.resultBlob)newMeasurement();else startCamera()});$("captureResult").addEventListener("click",capture);$("shareResult").addEventListener("click",shareResult);
$("flipCamera").addEventListener("click",async()=>{state.facing=state.facing==="environment"?"user":"environment";if(state.stream)await startCamera()});
window.addEventListener("beforeunload",stopCamera);stage.addEventListener("pointerdown",pointerDown);stage.addEventListener("pointermove",pointerMove);stage.addEventListener("pointerup",pointerUp);stage.addEventListener("pointercancel",pointerUp);
function initGauge(){const ticks=$("gaugeTicks");for(let i=0;i<=30;i+=5){const angle=(-90+i*6)*Math.PI/180,x1=90+Math.cos(angle)*58,y1=91+Math.sin(angle)*58,x2=90+Math.cos(angle)*65,y2=91+Math.sin(angle)*65;const line=document.createElementNS("http://www.w3.org/2000/svg","line");line.setAttribute("x1",x1);line.setAttribute("y1",y1);line.setAttribute("x2",x2);line.setAttribute("y2",y2);line.setAttribute("stroke","#e6c77b");line.setAttribute("stroke-width",i%10===0?2:1);ticks.appendChild(line)}}
initGauge();updateGauge(0)
})();