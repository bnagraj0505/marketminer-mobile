/* Market OB extras: zig-zag, FVG (session + instant mitigation), Nadaraya-Watson envelope, liquidity sweeps, volume. */
(function(){
"use strict";
const G="#089981",R="#f23645",K="mmob.plus";
const DEF={zig:1,fvg:1,sig:1,nwe:1,liq:1,vol:1,repaint:1,h:8,mult:3,len:5};
let on={...DEF};try{Object.assign(on,JSON.parse(localStorage.getItem(K)||"{}"))}catch(e){}
function nwe(c){
  const n=c.length,h=+on.h||8,W=c.map((_,i)=>Math.exp(-i*i/(2*h*h))),reach=Math.ceil(h*5),out=[],err=[];
  for(let i=0;i<n;i++){let s=0,w=0;for(let j=Math.max(0,i-reach);j<=(on.repaint?Math.min(n-1,i+reach):i);j++){const k=W[Math.abs(i-j)];s+=c[j].close*k;w+=k}out.push(s/w);err.push(Math.abs(c[i].close-s/w))}
  let sum=0;const all=err.reduce((a,b)=>a+b,0)/n;
  return out.map((y,i)=>{sum+=err[i];if(i>=500)sum-=err[i-500];const m=(on.repaint?all:sum/Math.min(i+1,500))*(+on.mult||3);return{y,u:y+m,l:y-m}});
}
function compute(c){                      // closed candles only
  const n=c.length,len=+on.len||5,sweeps=[],fvg=[],sig=[],trails=[];
  let lv=[];
  for(let i=0;i<n;i++){
    const b=c[i];
    lv=lv.filter(p=>{if(i-p.i>300)return false;const hi=p.hi;
      if(hi?b.close>p.v:b.close<p.v)return false;
      if(hi?b.high>p.v:b.low<p.v){sweeps.push({hi,v:p.v,x:hi?b.high:b.low,a:p.i,b:i});return false}return true});
    const m=i-len;
    if(m>=len){const w=c.slice(m-len,i+1);
      if(c[m].high>=Math.max(...w.map(x=>x.high)))lv.push({hi:true,v:c[m].high,i:m});
      if(c[m].low<=Math.min(...w.map(x=>x.low)))lv.push({hi:false,v:c[m].low,i:m})}
  }
  let day=null,had=false,tr=null;
  for(let i=2;i<n;i++){
    const d=Math.floor((c[i].time+19800)/86400);if(d!==day){day=d;had=false}
    const a=c[i-2],b=c[i],up=b.low>a.high,dn=b.high<a.low;
    if(!had&&(up||dn)&&Math.floor((a.time+19800)/86400)===d){had=true;let e=i;while(e+1<n&&Math.floor((c[e+1].time+19800)/86400)===d)e++;
      fvg.push({up,top:up?b.low:a.low,bot:up?a.high:b.high,a:i-2,b:e})}
    if(tr){const broke=tr.up?b.close<tr.v:b.close>tr.v;if(broke)tr=null;else{tr.v=tr.up?Math.max(tr.v,Math.min(b.low,c[i-1].low,a.low)):Math.min(tr.v,Math.max(b.high,c[i-1].high,a.high));tr.p.push([i,tr.v])}}
    if(i>=3){const x=c[i-3],m=c[i-1];let s=null;
      if(m.high<x.low&&b.close>x.low)s=true;else if(m.low>x.high&&b.close<x.high)s=false;
      if(s!==null){sig.push({up:s,i});const v=s?Math.min(b.low,m.low,a.low):Math.max(b.high,m.high,a.high);tr={up:s,v,p:[[i,v]]};trails.push(tr)}}
  }
  return{sweeps,fvg,sig,trails};
}
function attach(chart,series,o){
  const cv=document.createElement("canvas");cv.style.cssText="position:absolute;top:0;left:0;z-index:2;pointer-events:none";o.box.appendChild(cv);
  const line=c=>chart.addLineSeries({color:c,lineWidth:1,lineStyle:2,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
  const up=line(G),lo=line(R),vol=chart.addHistogramSeries({priceScaleId:"v",priceLineVisible:false,lastValueVisible:false,priceFormat:{type:"volume"}});
  chart.priceScale("v").applyOptions({scaleMargins:{top:.82,bottom:0}});
  let D=null,C=[],key="",alive=true;
  function set(c,tz){
    C=c.map(x=>({...x,time:x.time}));const closed=c.slice(0,-1);
    D={...compute(closed),tz};const e=on.nwe?nwe(on.repaint?c:closed):[];
    up.setData(e.map((p,i)=>({time:c[i].time+tz,value:p.u})));lo.setData(e.map((p,i)=>({time:c[i].time+tz,value:p.l})));
    vol.setData(on.vol?c.map(x=>({time:x.time+tz,value:x.volume||0,color:x.close>=x.open?"rgba(8,153,129,.35)":"rgba(242,54,69,.35)"})):[]);
    key="";
  }
  function paint(g){
    const ts=chart.timeScale(),X=i=>ts.timeToCoordinate(C[i].time+D.tz),Y=v=>series.priceToCoordinate(v);
    const seg=(pts,col,w)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();let s=false;pts.forEach(([x,y])=>{if(x==null||y==null){s=false;return}s?g.lineTo(x,y):g.moveTo(x,y);s=true});g.stroke()};
    const box=(a,b,t,l,col)=>{const x0=X(a),x1=X(b),y0=Y(t),y1=Y(l);if(x0==null||x1==null||y0==null||y1==null)return;g.fillStyle=col;g.fillRect(x0,y0,Math.max(2,x1-x0),Math.max(1,y1-y0))};
    if(on.fvg)D.fvg.forEach(f=>box(f.a,f.b,f.top,f.bot,f.up?"rgba(8,153,129,.16)":"rgba(242,54,69,.16)"));
    if(on.liq)D.sweeps.forEach(s=>{const col=s.hi?R:G;box(s.b,Math.min(C.length-1,s.b+10),Math.max(s.v,s.x),Math.min(s.v,s.x),s.hi?"rgba(242,54,69,.35)":"rgba(8,153,129,.35)");seg([[X(s.a),Y(s.v)],[X(s.b),Y(s.v)]],col,1.5)});
    if(on.sig){D.trails.forEach(t=>seg(t.p.map(([i,v])=>[X(i),Y(v)]),t.up?G:R,1.2));
      D.sig.forEach(s=>{const x=X(s.i),y=Y(s.up?C[s.i].low:C[s.i].high);if(x==null||y==null)return;const d=s.up?1:-1,t=y+d*5;g.fillStyle=s.up?G:R;g.beginPath();g.moveTo(x,t);g.lineTo(x-5,t+d*8);g.lineTo(x+5,t+d*8);g.fill()})}
    const P=(o.pivots()||[]);
    if(on.zig&&P.length){const pt=(t,v)=>[ts.timeToCoordinate(t+D.tz),Y(v)],pts=P.map(p=>pt(p.time,p.price)),last=P[P.length-1];
      let j=C.findIndex(x=>x.time>last.time);if(j>=0){const rest=C.slice(j),low=last.kind==="high",x=rest.reduce((a,b)=>(low?b.low<a.low:b.high>a.high)?b:a);pts.push(pt(x.time,low?x.low:x.high))}
      seg(pts,"#2962ff",1.5)}
  }
  function frame(){
    if(!alive)return;
    try{const W=o.plot.clientWidth,H=o.plot.clientHeight-chart.timeScale().height(),r=chart.timeScale().getVisibleLogicalRange(),P=o.pivots()||[];
      const k=[W,H,r&&r.from,r&&r.to,series.coordinateToPrice(0),series.coordinateToPrice(H),P.length,key===""].join();
      if(D&&k!==key){key=k;const q=window.devicePixelRatio||1;cv.width=W*q;cv.height=H*q;cv.style.width=W+"px";cv.style.height=H+"px";
        const g=cv.getContext("2d");g.scale(q,q);g.beginPath();g.rect(0,0,chart.timeScale().width(),H);g.clip();paint(g)}
    }catch(e){}
    requestAnimationFrame(frame);
  }
  function bar(el,redraw){
    const n={zig:"ZigZag",fvg:"FVG session",sig:"FVG signals",nwe:"NW envelope",liq:"Liq sweeps",vol:"Volume",repaint:"Repaint"};
    el.innerHTML=Object.entries(n).map(([k,l])=>`<label style="font:600 .66rem var(--mono);margin-right:8px;white-space:nowrap"><input type="checkbox" data-k="${k}" ${on[k]?"checked":""}> ${l}</label>`).join("")+
      "<br>"+[["h","NW bandwidth"],["mult","NW mult"],["len","Sweep swing"]].map(([k,l])=>`<label style="font:600 .66rem var(--mono);margin-right:8px">${l} <input type="number" min="1" data-k="${k}" value="${on[k]}" style="width:48px"></label>`).join("");
    el.querySelectorAll("[data-k]").forEach(i=>i.onchange=()=>{on[i.dataset.k]=i.type==="checkbox"?+i.checked:+i.value;try{localStorage.setItem(K,JSON.stringify(on))}catch(e){}redraw()});
  }
  requestAnimationFrame(frame);
  return{set,bar,detach(){alive=false;cv.remove()}};
}
window.MMOBX={attach,compute};
})();
