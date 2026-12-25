/* Look back: the drawing, the story player and the saved pictures.
 *
 * Loaded by index.html the first time it is wanted (ensureReview), so nobody pays for it
 * on the way to the Summary. The figures come from yearReview() in calc.js; this file only
 * draws them, and it draws them once: the story, the cards on the tab and the pictures for
 * Instagram are the same function at a different time and size. A saved picture is the
 * story's last frame, so there is no second layout to drift from the first.
 *
 * Every card is laid out in a 1080 x 1350 box, which is Instagram's portrait post. A story
 * is 1080 x 1920 with that box in the middle and the card's ground carried to the edges:
 * the 285px above and below are where Instagram lays its own name and reply bar.
 *
 * The colours are fixed rather than themed. A picture saved at night should not be a
 * different picture.
 */
const RV_W=1080,RV_BOX=1350,RV_FMT={post:1350,story:1920},RV_P=84,RV_CW=RV_W-2*RV_P;
const RV_INK='#121214',RV_PAPER='#f7f7f7',RV_PINK='#ff385c';
const RV_SPORT={Ride:'#0a46b9',Virtual:'#b180fc',Run:'#d33a3c',Walk:'#d7a10c',Swim:'#1790a3',Other:'#94a3b8'};
const RV_NAME={Ride:'Riding',Virtual:'Riding indoors',Run:'Running',Walk:'Walking',Swim:'Swimming',Other:'Everything else'};
const RV_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const RV_DOW=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const RV_SEC=5.2;                 // how long a card holds in the story
const RV_DONE=1e6;                // a time by which everything has arrived
// The routes take longer than the rest, to arrive and to hold.
const rvSec=c=>c.sec||RV_SEC,rvRun=c=>c.run||3.4;

const rvClamp=v=>v<0?0:v>1?1:v;
const rvOut=v=>1-Math.pow(1-rvClamp(v),3);
const rvInt=n=>Math.round(n).toLocaleString('en-GB');
const rvDay=(iso,withYear)=>{const[y,m,d]=iso.split('-');return `${+d} ${RV_MONTHS[+m-1]}${withYear?' '+y:''}`;};
const rvDist=mi=>unit==='km'?mi*1.60934:mi;
const rvDistUnit=()=>unit==='km'?'km':'miles';
const rvElv=ft=>unit==='km'?ft*.3048:ft;
const rvElvUnit=()=>unit==='km'?'m':'ft';
const rvShort=mi=>{const v=rvDist(mi);return v>=100?rvInt(v):String(+v.toFixed(1));};
const rvHm=sec=>{const t=Math.round(sec/60),h=Math.floor(t/60),m=t%60;return h?`${rvInt(h)}h ${String(m).padStart(2,'0')}m`:`${m}m`;};
const rvHour=h=>h===0?'midnight':h===12?'noon':(h%12)+(h<12?'am':'pm');
const rvTh=n=>n+(n%100>=11&&n%100<=13?'th':['th','st','nd','rd'][n%10]||'th');
const rvPlural=(n,one,many)=>`${rvInt(n)} ${n===1?one:many}`;

/* ── DRAWING ──
 * `p` is what a card draws with: the context, its ink, and `at(start,length)`, which is
 * how far through a movement it is, 0 to 1. Nothing here keeps state between frames. */
function rvPen(c,t,ink,H){
  const p={c,t,ink,H,at:(s,d)=>rvOut((t-s)/(d||.6)),raw:(s,d)=>rvClamp((t-s)/(d||.6))};
  p.font=(size,w,fig)=>{c.font=`${w||500} ${size}px ${fig?"'Sora'":"'Plus Jakarta Sans'"},-apple-system,BlinkMacSystemFont,sans-serif`;};
  // Text in one line, shrunk to `max` rather than cut, and cut only past 60% of its size
  // (`min` for a note that is small to begin with).
  p.text=(s,x,y,o)=>{
    o=o||{};s=String(s);let size=o.size||34;const k=o.k==null?1:o.k;if(k<=0)return 0;
    p.font(size,o.w,o.fig);let w=c.measureText(s).width;
    if(o.max&&w>o.max){size=Math.max(size*(o.min||.6),size*o.max/w);p.font(size,o.w,o.fig);w=c.measureText(s).width;
      if(w>o.max){while(s.length>1&&c.measureText(s+'…').width>o.max)s=[...s].slice(0,-1).join('');s=s.trimEnd()+'…';w=c.measureText(s).width;}}
    c.save();c.globalAlpha*=(o.a==null?1:o.a)*k;c.fillStyle=o.c||ink;c.textAlign=o.align||'left';c.textBaseline='alphabetic';
    c.fillText(s,x,y+(1-k)*(o.rise==null?18:o.rise));c.restore();return w;
  };
  p.lines=(s,x,y,o)=>{
    p.font(o.size,o.w,o.fig);const out=[''];
    String(s).split(/[ \n]+/).forEach(w=>{const l=out[out.length-1],n=l?l+' '+w:w;if(l&&c.measureText(n).width>o.max)out.push(w);else out[out.length-1]=n;});
    const keep=out.slice(0,o.lines||3);if(out.length>keep.length)keep[keep.length-1]+='…';
    keep.forEach((l,i)=>p.text(l,x,y+i*(o.lh||o.size*1.2),{...o,k:o.k==null?1:rvClamp(o.k*1.3-i*.15)}));
    return y+(keep.length-1)*(o.lh||o.size*1.2);
  };
  // A figure whose digits rise into place, one behind the other, as they do on the page.
  p.fig=(s,x,y,o)=>{
    o=o||{};s=String(s);let size=o.size||240;p.font(size,o.w||500,true);
    const track=()=>-size*.045,width=()=>[...s].reduce((a,ch)=>a+c.measureText(ch).width+track(),0)-track();
    if(o.max&&width()>o.max){size=Math.floor(size*o.max/width());p.font(size,o.w||500,true);}
    const w=width();let cx=o.align==='center'?x-w/2:o.align==='right'?x-w:x;const n=s.length,k=o.k==null?1:o.k;
    c.save();c.fillStyle=o.c||ink;c.textBaseline='alphabetic';c.textAlign='left';
    c.beginPath();c.rect(-RV_W,y-size*.86,RV_W*3,size*1.06);c.clip();
    [...s].forEach((ch,i)=>{const q=rvOut(k*(1+.09*n)-.09*i);if(q>0)c.fillText(ch,cx,y+(1-q)*size*1.05);cx+=c.measureText(ch).width+track();});
    c.restore();return{w,size};
  };
  p.rect=(x,y,w,h,col,a)=>{if(w<=0||h<=0)return;c.save();if(a!=null)c.globalAlpha*=a;c.fillStyle=col||ink;c.fillRect(x,y,w,h);c.restore();};
  p.line=(x1,y1,x2,y2,a,w)=>{c.save();c.globalAlpha*=a==null?.22:a;c.strokeStyle=ink;c.lineWidth=w||2;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.restore();};
  // A route, drawn from its start to `k` of the way round.
  p.route=(pts,x,y,w,h,k,o)=>{
    if(!pts.length||k<=0)return null;o=o||{};let n=pts.reduce((s,r)=>s+r.length,0)*k,last=null;
    c.save();c.strokeStyle=o.c||ink;c.lineWidth=o.w||3;c.lineJoin=c.lineCap='round';if(o.a!=null)c.globalAlpha*=o.a;c.beginPath();
    for(const r of pts){if(n<=0)break;
      for(let i=0;i<r.length&&i<=n;i++){let q=r[i];if(i+1>n&&i>0){const f=n-Math.floor(n);q=[r[i-1][0]+(r[i][0]-r[i-1][0])*f,r[i-1][1]+(r[i][1]-r[i-1][1])*f];}
        last=[x+q[0]*w,y+q[1]*h];i?c.lineTo(...last):c.moveTo(...last);}
      n-=r.length;}
    c.stroke();c.restore();return last;
  };
  return p;
}
// A route's shape in a unit box, north up, and nothing about where it is.
const _rvShapes=new WeakMap();
function rvShape(a,ratio){
  let held=_rvShapes.get(a);if(held&&held.ratio===ratio)return held.pts;
  const rs=routePaths(a,220).filter(r=>r.length>1);let pts=[];
  if(rs.length){
    let a0=90,a1=-90,b0=180,b1=-180;rs.forEach(r=>r.forEach(q=>{a0=Math.min(a0,q[0]);a1=Math.max(a1,q[0]);b0=Math.min(b0,q[1]);b1=Math.max(b1,q[1]);}));
    const k=Math.cos((a0+a1)/2*Math.PI/180),W=Math.max((b1-b0)*k,1e-6),H=Math.max(a1-a0,1e-6),s=Math.min(ratio/W,1/H);
    pts=rs.map(r=>r.map(q=>[((q[1]-b0)*k*s+(ratio-W*s)/2)/ratio,(a1-q[0])*s+(1-H*s)/2]));
  }
  _rvShapes.set(a,{ratio,pts});return pts;
}
/* ── EVERY ROUTE ──
 * All of them on top of each other, in the order they were done. Each is turned into the same
 * size of circle, north up: a lap of the block and a day in the hills count the same, and
 * nothing in the picture says where any of it was. */
const RV_PILE=10;                 // fewer than this is a few lines, not a pile
const _rvRounds=new WeakMap();
function rvRound(a){
  let got=_rvRounds.get(a);if(got)return got;got=[];
  const rs=routePaths(a,160);
  if(rs.length){
    const k=Math.cos(rs[0][0][0]*Math.PI/180),ps=rs.map(r=>r.map(q=>[q[1]*k,-q[0]])),all=ps.flat();
    // The smallest circle round it: start in the middle and step towards whatever is furthest
    // out, by less each time.
    let x=0,y=0,far=0;all.forEach(q=>{x+=q[0]/all.length;y+=q[1]/all.length;});
    for(let i=1;i<=90;i++){let f=all[0];far=0;for(const q of all){const d=(q[0]-x)**2+(q[1]-y)**2;if(d>far){far=d;f=q;}}
      if(i<90){x+=(f[0]-x)/(i+1);y+=(f[1]-y)/(i+1);}}
    const R=Math.sqrt(far);
    // Forty metres across is a watch left running in one place.
    // Points closer than two pixels of the finished picture are left out.
    if(R>.0002)got=ps.map(r=>{const o=[];r.forEach((q,i)=>{const u=(q[0]-x)/R,v=(q[1]-y)/R,z=o[o.length-1];if(!z||i===r.length-1||(u-z[0])**2+(v-z[1])**2>2.5e-5)o.push([u,v]);});return o;});
  }
  _rvRounds.set(a,got);return got;
}
// Decoding every route there is takes a moment, so the page gets a breath now and then.
async function rvPiled(acts){
  const out=[];let t=performance.now();
  for(const a of acts){const pts=rvRound(a);if(pts.length)out.push({a,pts,g:RV_SPORT[typeGroup(a.type)]?typeGroup(a.type):'Other'});
    if(performance.now()-t>24){await new Promise(ok=>setTimeout(ok,0));t=performance.now();}}
  return out;
}
/* Finished routes stay on a sheet the size of the canvas, one for each colour, and only the
 * moving ones are drawn each frame, or the last second would draw four thousand of them thirty
 * times. The sheets are thrown away whenever they do not fit what is asked: another card, another
 * size, or an earlier time. */
const _rvSheets=new WeakMap();
function rvSheet(c,list,n,line,order){
  const cv=c.canvas,m=c.getTransform();let s=_rvSheets.get(cv);
  if(!s||s.list!==list||s.n>n||s.w!==cv.width||s.h!==cv.height)_rvSheets.set(cv,s={list,n:0,w:cv.width,h:cv.height,by:{}});
  for(;s.n<n;s.n++){const o=list[s.n];let q=s.by[o.k];
    if(!q){const e=document.createElement('canvas');e.width=s.w;e.height=s.h;q=s.by[o.k]=e.getContext('2d');q.setTransform(m);}
    line(q,o,1,0);}
  c.save();c.setTransform(1,0,0,1,0,0);order.forEach(k=>{if(s.by[k])c.drawImage(s.by[k].canvas,0,0);});c.restore();
}
// All in one colour, or each in its sport's. The app's own blue is too dark for a hairline on black.
let _rvBySport=false;try{_rvBySport=localStorage.getItem('fitness_routes_sport')==='1';}catch(e){}
const RV_LINE={...RV_SPORT,Ride:'#3f7bf0',Run:'#ff4a4c',Walk:'#e8b21a',Swim:'#22b8cf'};
const RV_ROUTES={Ride:['ride','rides'],Virtual:['indoor ride','indoor rides'],Run:['run','runs'],Walk:['walk','walks'],Swim:['swim','swims'],Other:['other','others']};
function rvPileCard(r){
  const by=_rvBySport&&!r.only,num={},list=r.pile.map(o=>{const k=by?o.g:'x';num[k]=(num[k]||0)+1;return{...o,k};});
  // Laps of the same few Zwift roads go underneath, then the walks, or either would bury the rest.
  const under=['Virtual','Walk','Run','Ride','Other','Swim'],order=Object.keys(num).sort((a,b)=>under.indexOf(a)-under.indexOf(b));
  const most=Object.keys(num).sort((a,b)=>(a==='Other')-(b==='Other')||num[b]-num[a]),n=list.length,X=RV_W/2,Y=566,R=432;
  // The more there are the fainter each is, so where they repeat still shows.
  const wide=n<80?2.6:n<1500?1.6:1.2,faint={};order.forEach(k=>{faint[k]=Math.min(by?.45:.85,(by?11:22)/Math.pow(num[k],.75));});
  // Slowly at first, one you can follow, and then all of them. No more than twenty or so move at once.
  const run=5+5*Math.min(1,Math.sqrt(n/4000)),at=i=>.45+(run-1.5)*Math.pow(i/n,1/1.9),took=i=>Math.max(.05,Math.min(.95,18*(at(i+1)-at(i))));
  const line=(c,o,k,hot)=>{
    let left=o.pts.reduce((s,p)=>s+p.length,0)*k;const a=faint[o.k];
    c.save();c.lineJoin=c.lineCap='round';c.strokeStyle=by?RV_LINE[o.g]:RV_PINK;c.globalAlpha*=a+(1-a)*hot;c.lineWidth=wide+hot*1.8;c.beginPath();
    for(const p of o.pts){if(left<=0)break;const m=Math.min(p.length,Math.ceil(left));for(let i=0;i<m;i++)i?c.lineTo(X+p[i][0]*R,Y+p[i][1]*R):c.moveTo(X+p[i][0]*R,Y+p[i][1]*R);left-=p.length;}
    c.stroke();c.restore();
  };
  // How far the totals had got by each route, so the figures climb with the drawing.
  const sum=[{mi:0,sec:0,ft:0,by:{}}];list.forEach(({a,g})=>{const z=sum[sum.length-1];sum.push({mi:z.mi+(a.dist_mi||0),sec:z.sec+(a.mt||0),ft:z.ft+(a.elv||0),by:{...z.by,[g]:(z.by[g]||0)+1}});});
  const end=sum[n],so=(k,i)=>i>=n?r[k]:sum[i][k]/(end[k]||1)*r[k];
  const cells=i=>by?most.map(k=>{const v=sum[i].by[k]||0;return[rvInt(v),RV_ROUTES[k][v===1?0:1],RV_LINE[k]];})
    :[[rvInt(rvDist(so('mi',i))),rvDistUnit()],[rvInt(so('sec',i)/3600),'hours'],[rvInt(rvElv(so('ft',i))),rvElvUnit()+' climbed']];
  return{key:'routes',kicker:'Every route',bg:by?RV_INK:RV_PAPER,ink:by?RV_PAPER:RV_INK,run,sec:run+2.4,video:true,
    alt:`${rvInt(n)} routes, all drawn on top of each other${by?': '+cells(n).map(([v,l])=>`${v} ${l}`).join(', '):`: ${rvInt(rvDist(r.mi))} ${rvDistUnit()}`}.`,draw(p){
      let done=0;while(done<n&&p.t>=at(done)+took(done))done++;let on=done;while(on<n&&p.t>=at(on))on++;
      rvSheet(p.c,list,done,line,order);
      // Drawn for the first two thirds of its time, and fading into the rest for the last.
      for(let i=done;i<on;i++){const u=rvClamp((p.t-at(i))/took(i));line(p.c,list[i],rvClamp(u/.68),1-rvClamp((u-.68)/.32));}
      const f=p.fig(rvInt(on),RV_P-8,1158,{size:168,max:560,k:p.raw(.1,.6)}),lx=RV_P+f.w+22,day=on&&on<n?list[on-1].a.date:'';
      p.text(on===1?'route':'routes',lx,1104,{size:44,w:600,k:p.at(.35)});
      p.text(day?`by ${r.all?day.slice(0,4):rvDay(day)}`:'on top of each other',lx,1156,{size:44,w:600,a:day?.65:1,max:RV_W-RV_P-lx,k:p.at(.45)});
      const c=cells(on),last=cells(n),big=c.length>5?46:60,size=c.length>4?27:32,dx=by?size+3:0;
      // Spaced by how wide each will be at the end, so nothing shifts as they climb.
      const wd=last.map(([v,l])=>{p.font(big,400,true);const a=p.c.measureText(v).width;p.font(size,500);return Math.max(a,dx+p.c.measureText(l).width);}),gap=Math.min(by?56:80,(RV_CW-wd.reduce((s,v)=>s+v,0))/Math.max(1,wd.length-1));
      let x=RV_P;c.forEach(([v,l,col],i)=>{const k=p.at(.5+i*.1);p.text(v,x-2,1252,{size:big,w:400,fig:true,k});
        if(col)p.rect(x,1296-size*.7,size*.7,size*.7,col,k);p.text(l,x+dx,1296,{size,w:500,a:.75,k});x+=wd[i]+gap;});
    }};
}
function rvDraw(ctx,card,t,fmt,r){
  const H=RV_FMT[fmt],ink=card.ink||onFill(card.bg);
  ctx.save();ctx.fillStyle=card.bg;ctx.fillRect(0,0,RV_W,H);ctx.translate(0,(H-RV_BOX)/2);
  const p=rvPen(ctx,t,ink,H);
  p.bleed=(H-RV_BOX)/2;
  p.rect(RV_P,64,24,24,card.bg===RV_PINK?RV_INK:card.bg===RV_SPORT.Run?'#ffffff':RV_PINK);
  p.text(card.kicker||'',RV_P+42,87,{size:32,w:600});
  const only=r.only?r.only[0].toUpperCase()+r.only.slice(1)+', ':'';
  p.text(r.roll?only+rvDates(r):r.all?`${only}${r.from} to ${r.to}`:only?`${only}${r.year}${r.partial?' so far':''}`:r.partial?`${r.year}, to ${rvDay(todayISO())}`:r.year,RV_W-RV_P,87,{size:32,w:500,a:.75,align:'right'});
  card.draw(p);
  ctx.restore();
}

/* ── WHAT TO CALL IT ──
 * The figure a stretch goes by, its name in a sentence, and the dates it covers. */
const rvBig=r=>r.all?`${r.from}–${r.to.slice(2)}`:r.year==='12m'?'12 months':r.roll?`${r.len} days`:r.year;
const rvName=r=>r.all?'every year':r.roll?`the last ${rvBig(r)}`:r.year;
const rvDates=r=>{const f=(d,y)=>`${+d.slice(8)} ${RV_MONTHS[+d.slice(5,7)-1].slice(0,3)}${y?' '+d.slice(0,4):''}`;return `${f(r.from,r.from.slice(0,4)!==r.to.slice(0,4))} to ${f(r.to,true)}`;};
const rvFileName=r=>r.all?'all-years':r.roll?`last-${rvBig(r).replace(' ','-')}`:r.year;

/* ── THE CARDS ── */
function rvCards(r,env){
  const cards=[],add=o=>cards.push(o),so=r.partial?' so far':'';
  const drawn=r.lines||[];
  const vs=(now,was)=>was>0?Math.round((now-was)/was*100):null;
  const lastYear=r.year==='12m'?'the 12 months before':r.roll?'the same days last year':String(+r.year-1),name=rvName(r);
  const The=name[0].toUpperCase()+name.slice(1);
  const against=(now,was)=>{const d=vs(now,was);return d==null||Math.abs(d)>400?'':d===0?`Level with ${lastYear}${r.partial?' at this point':''}`:`${Math.abs(d)}% ${d>0?'up on':'down on'} ${lastYear}${r.partial?' at this point':''}`;};

  add({key:'cover',kicker:r.roll?'Look back':'Year in review',bg:RV_INK,alt:`${The} in review. ${r.headline}.`,draw(p){
    // As many across as fills the space: twelve rides drawn large, not twelve in a corner.
    let cols=3;while(cols<8&&Math.ceil(drawn.length/cols)*RV_CW/cols>700)cols++;
    const s=RV_CW/cols,n=drawn.length<6?0:Math.min(48,drawn.length),y0=144+Math.max(0,700-Math.ceil(n/cols)*s)/2;
    const top=r.epic&&drawn.includes(r.epic)?r.epic:null;
    let pick=drawn;if(drawn.length>n)pick=Array.from({length:n},(_,i)=>drawn[Math.floor(i*drawn.length/n)]);
    if(top&&!pick.includes(top))pick[Math.floor(n*.6)]=top;
    if(n)pick.forEach((a,i)=>{const x=RV_P+(i%cols)*s,y=y0+Math.floor(i/cols)*s,m=s*.12;
      p.route(rvShape(a,1),x+m,y+m,s-2*m,s-2*m,p.at(.1+i*1.35/n,1.1),{w:(a===top?5:2.5)*(cols<6?1.4:1),c:a===top?RV_PINK:'#f7f7f7',a:a===top?1:.72});});
    // Nothing with a line to draw (a year of Zwift, a year in the pool): the days themselves.
    else{const per=r.len>200?22:r.len>45?12:7,q=RV_CW/per;r.days.forEach((v,i)=>{const k=p.at(.1+i*.003,.5),x=RV_P+(i%per)*q,y=160+Math.floor(i/per)*q,e=(q-6)*(.4+.6*k);
      p.rect(x+(q-6-e)/2,y+(q-6-e)/2,e,e,v.g?RV_SPORT[v.g]:'#2a2a2f',i<r.through?k:k*.4);});}
    p.fig(rvBig(r),RV_P-12,1130,{size:330,max:RV_CW+24,k:p.raw(.5,1.1)});
    p.lines(r.headline,RV_P,1222,{size:50,w:600,max:RV_CW-114,lines:2,lh:60,k:p.at(1.3,.7)});
  }});

  if(r.pile.length>=RV_PILE)add(rvPileCard(r));

  {const d=against(r.mi,r.prev&&r.prev.mi),bars=r.bars,N=bars.length,peak=Math.max(...bars.map(m=>m.mi)),bi=bars.findIndex(m=>m.mi===peak);
  if(r.mi>=1)add({key:'distance',kicker:'Distance',bg:RV_PINK,ink:RV_INK,alt:`${rvInt(rvDist(r.mi))} ${rvDistUnit()}${so}. ${reviewDistanceLine(r.mi)}.`,draw(p){
    p.fig(rvInt(rvDist(r.mi)),RV_P-10,390,{size:290,max:RV_CW+16,k:p.raw(.1,1.1)});
    p.text(rvDistUnit()+so,RV_P,514,{size:58,w:600,k:p.at(.7)});
    p.lines(reviewDistanceLine(r.mi),RV_P,582,{size:40,w:500,max:RV_CW,lines:2,k:p.at(.95)});
    const w=RV_CW/N*.79,g=(RV_CW-N*w)/(N-1),base=1130,h=360,long=r.barWord!=='month';
    bars.forEach((m,i)=>{const x=RV_P+i*(w+g),k=p.at(.8+i*.6/N,.8),hh=peak?Math.max(m.mi?4:0,m.mi/peak*h)*k:0;
      p.rect(x,base-hh,w,hh,i===bi?'#ffffff':RV_INK);const end=long&&x>RV_W-RV_P-100;if(m.tick)p.text(m.tick,end?RV_W-RV_P:long?x:x+w/2,base+46,{size:30,w:600,align:end?'right':long?'left':'center',a:i>=+todayISO().slice(5,7)&&r.partial?.4:1});});
    if(peak)p.text(rvInt(rvDist(peak)),RV_P+bi*(w+g)+w/2,base-h-20,{size:32,w:700,align:bi>N-2?'right':bi<1?'left':'center',k:p.at(1.7)});
    p.text(d||(r.barWord==='week'?`${bars[bi].label} was the longest`:`${bars[bi].label} was the longest ${r.barWord}`),RV_P,1268,{size:36,w:600,max:RV_CW,k:p.at(1.9)});
  }});}

  {const st=r.streak,run=r.run&&r.run.from<r.from&&r.run.len>r.activeDays*.9?r.run:null;
  add({key:'days',kicker:'Days',bg:RV_PAPER,ink:RV_INK,alt:`${r.activeDays} active days${so}${run?`, and day ${run.len} in a row since ${rvDay(run.from)} ${run.from.slice(0,4)}`:st&&st.len>2?`, the longest streak ${st.len} days`:''}.`,draw(p){
    // A run that was already going on 1 January is the better story, so it takes the card.
    const f=p.fig(rvInt(run?run.len:r.activeDays),RV_P-8,330,{size:220,k:p.raw(.1,1)});
    p.text(run?'days in a row':'active days',RV_P+f.w+18,276,{size:46,w:600,max:RV_CW-f.w-10,k:p.at(.6)});p.text(run?`since ${rvDay(run.from)} ${run.from.slice(0,4)}`:`out of ${r.through}${r.partial?' so far':''}`,RV_P+f.w+18,328,{size:36,a:.65,max:RV_CW-f.w-10,k:p.at(.7)});
    // A row a month, or for a short stretch a row a week, Monday first, so the squares are worth looking at.
    const weekly=r.len<100,rows=[];r.days.forEach((v,i)=>{const d=new Date(r.from+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);
      const m=d.getUTCMonth(),dm=d.getUTCDate(),wd=(d.getUTCDay()+6)%7,key=weekly?Math.floor((i-wd)/7):d.getUTCFullYear()*12+m;
      let q=rows[rows.length-1];if(!q||q.key!==key)rows.push(q={key,l:weekly?`${dm} ${RV_MONTHS[m].slice(0,3)}`:RV_MONTHS[m].slice(0,3),at:[]});
      q.at.push([weekly?wd:dm-1,v,i]);});
    const lx=weekly?130:74,cw=(RV_CW-lx)/(weekly?7:31),ch=672/rows.length,gx=weekly?8:4,gy=weekly?8:9;
    rows.forEach((q,m)=>{const y=430+m*ch;p.text(q.l,RV_P,y+(ch-gy)/2+10,{size:28,w:600,a:.7});
      q.at.forEach(([d,v,i])=>{const k=p.at(.5+i*1.5/r.len,.4),x=RV_P+lx+d*cw;
        p.rect(x,y,cw-gx,ch-gy,'#e4e4e6',i<r.through?1:.45);if(v.g&&k>0)p.rect(x,y+(ch-gy)*(1-k),cw-gx,(ch-gy)*k,RV_SPORT[v.g]);});});
    let x=RV_P;const row=1160;r.sports.slice(0,6).forEach(s=>{p.rect(x,row-20,22,22,RV_SPORT[s.g]);x+=32+p.text(s.g,x+32,row,{size:28,w:500})+26;});
    if(run)p.text(r.activeDays===r.through?`Every day of ${name}${r.partial?' so far':''}`:`${r.activeDays} active days out of ${r.through}`,RV_P,1256,{size:36,w:600,max:RV_CW,k:p.at(2)});
    else if(st&&st.len>2)p.text(`Longest streak: ${st.len} days, ${rvDay(st.from)} to ${rvDay(st.to)}`,RV_P,1256,{size:36,w:600,max:RV_CW,k:p.at(2)});
  }});}

  // Ninety-nine per cent of one thing is not a mix.
  if(r.sports.length>1&&r.sports[0].share<.97&&r.sec>3600)add({key:'sports',kicker:'Time',bg:RV_INK,alt:`${rvInt(r.sec/3600)} hours${so}: ${r.sports.slice(0,4).map(s=>`${RV_NAME[s.g].toLowerCase()} ${Math.round(s.share*100)}%`).join(', ')}.`,draw(p){
    const f=p.fig(rvInt(r.sec/3600),RV_P-8,310,{size:200,k:p.raw(.1,1)});
    p.text('hours'+so,RV_P+f.w+18,250,{size:46,w:600,k:p.at(.6)});
    const dd=r.sec/86400;p.text(dd>=1.5?`${dd.toFixed(1)} days without stopping`:'',RV_P+f.w+18,304,{size:34,a:.75,max:RV_CW-f.w-18,k:p.at(.7)});
    const tiles=squarify(r.sports.map(s=>({...s,v:s.sec})),0,0,RV_CW,860);
    tiles.forEach((q,i)=>{const k=p.at(.5+i*.12,.8),x=RV_P+q.x,y=390+q.y,w=q.w-4,h=(q.h-4),fill=RV_SPORT[q.g],ink=onFill(fill);if(k<=0)return;
      p.c.save();p.c.beginPath();p.c.rect(x,y,w*k,h);p.c.clip();p.rect(x,y,w,h,fill);
      const big=Math.min(118,w*.3,h*.42);
      if(w>120&&h>70){p.text(RV_NAME[q.g],x+22,y+46,{size:w>260?34:26,w:600,c:ink,max:w-40});
        if(h>150)p.fig(Math.round(q.share*100)+'%',x+20,y+h-(h>240?66:26),{size:Math.max(40,big),w:400,c:ink,max:w-40});
        if(h>240&&w>300)p.text(`${rvHm(q.sec)} · ${rvPlural(q.n,'time','times')}`,x+22,y+h-24,{size:28,c:ink,max:w-40});}
      p.c.restore();});
  }});

  if(r.epic){const a=r.epic,g=typeGroup(a.type),bg=RV_SPORT[g];
    add({key:'epic',kicker:'The big one',bg,alt:`Biggest day out: ${a.name}, ${rvDay(a.date)}, ${rvShort(a.dist_mi||0)} ${rvDistUnit()}.`,draw(p){
      const y=p.lines(a.name||RV_NAME[g],RV_P,210,{size:72,w:700,max:RV_CW,lines:2,lh:82,k:p.at(.1)});
      p.text(`${RV_DOW[(new Date(a.date+'T12:00:00Z').getUTCDay()+6)%7]} ${rvDay(a.date)}`,RV_P,y+62,{size:38,w:500,a:.85,k:p.at(.35)});
      const top=y+110,h=1050-top,shape=rvShape(a,RV_CW/h),k=p.at(.5,2.4),end=shape.length&&p.route(shape,RV_P,top,RV_CW,h,k,{w:9});
      if(end)p.rect(end[0]-15,end[1]-15,30,30,bg===RV_SPORT.Run?RV_INK:RV_PINK);
      if(!shape.length){p.fig(rvHm(a.mt||0),RV_P-10,860,{size:300,max:RV_CW+14,k:p.raw(.5,1.1)});p.text('moving',RV_P,940,{size:52,w:600,k:p.at(1.1)});}
      const cells=[[rvShort(a.dist_mi||0),rvDistUnit()],[rvInt(rvElv(a.elv||0)),rvElvUnit()+' climbed'],...(shape.length?[[rvHm(a.mt||0),'moving']]:[])];
      cells.forEach(([v,l],i)=>{const x=RV_P+i*RV_CW/3,k=p.at(1.6+i*.12);p.fig(v,x-3,1186,{size:78,w:400,max:RV_CW/3-24,k:p.raw(1.6+i*.12,.8)});p.text(l,x,1244,{size:32,w:500,a:.85,k});});
    }});}

  if(r.away.length){const got=[];
    // Two ends of one island, or of one city, are one place once they have a name.
    r.away.forEach(q=>{const name=env.places?env.places(q):'',o=name&&got.find(x=>x.name===name);if(o){o.n+=q.n;if(q.from<o.from)o.from=q.from;}else got.push({name,n:q.n,from:q.from,mi:q.mi,acts:q.acts||[]});});
    const list=got.slice(0,5),top=list[0],named=q=>q.name||rvDay(q.from);
    add({key:'away',kicker:'Away from home',bg:RV_PAPER,ink:RV_INK,alt:`As far as ${rvInt(rvDist(top.mi))} ${rvDistUnit()} from home: ${list.map(named).join(', ')}.`,draw(p){
      p.fig(rvInt(rvDist(top.mi)),RV_P-8,350,{size:240,max:RV_CW+10,k:p.raw(.1,1.1)});
      p.text(`${rvDistUnit()} from home, at the furthest`,RV_P,456,{size:44,w:600,max:RV_CW,k:p.at(.6)});
      // Each line is as long as the journey, on a square root so Cornwall is not lost beside Japan.
      const step=Math.min(152,760/list.length);
      list.forEach((q,i)=>{const y=540+i*step,k=p.at(.7+i*.16,1);p.rect(RV_P,y,Math.max(8,RV_CW*Math.sqrt(q.mi/top.mi))*k,8,RV_PINK);
        p.text(named(q),RV_P,y+62,{size:44,w:700,max:RV_CW-250,k});p.text(rvPlural(q.n,'outing','outings')+(q.name?`, from ${rvDay(q.from)}`:''),RV_P,y+104,{size:30,a:.65,max:RV_CW-250,k});
        p.fig(rvInt(rvDist(q.mi)),RV_W-RV_P,y+88,{size:70,w:400,align:'right',max:230,k:p.raw(.8+i*.16,.8)});});
      // One or two places leave room for what was done there.
      const went=list.length<3?list.flatMap(q=>q.acts).filter(a=>(a.polylines||[]).length).slice(0,8):[],y0=540+list.length*step+20,h=1290-y0;
      if(went.length){let cols=1;while(cols<4&&Math.ceil(went.length/cols)*Math.min(RV_CW/cols,h)>h)cols++;const rows=Math.ceil(went.length/cols),w=RV_CW/cols,hh=h/rows;
        went.forEach((a,i)=>p.route(rvShape(a,(w-40)/(hh-40)),RV_P+(i%cols)*w+20,y0+Math.floor(i/cols)*hh+20,w-40,hh-40,p.at(1+i*.12,1.4),{w:5,c:RV_INK}));}
    }});}

  if(r.loop)add(rvLoopCard(r));

  if(r.ft>=1000){const wk=r.weekFt,M=wk.length-1,peak=Math.max(...wk),pi=wk.indexOf(peak),d=against(r.ft,r.prev&&r.prev.ft);
    add({key:'climbing',kicker:'Climbing',bg:RV_SPORT.Ride,alt:`${rvInt(rvElv(r.ft))} ${rvElvUnit()} climbed${so}. ${reviewClimbLine(r.ft)}.`,draw(p){
      const base=1190,h=400,k=p.at(.4,1.6),c=p.c,x=i=>i/M*RV_W,y=v=>base-v/peak*h*k;
      const ridge=(f,a)=>{c.save();c.globalAlpha=a;c.fillStyle='#fff';c.beginPath();c.moveTo(-20,2000);wk.forEach((v,i)=>c.lineTo(x(i),y(f(v,i))));c.lineTo(RV_W+20,y(f(wk[M],M)));c.lineTo(RV_W+20,2000);c.fill();c.restore();};
      ridge((v,i)=>((wk[i-1]||v)+v*2+(wk[i+1]||v))/4*1.12,.16);ridge(v=>v,.9);
      const px=x(pi),py=y(peak);p.rect(px-13,py-40,26,26,RV_PINK,p.at(1.7));
      p.text(`Biggest ${r.len>45?'week':'day'}: ${rvInt(rvElv(peak))} ${rvElvUnit()}`,Math.max(RV_P,Math.min(RV_W-RV_P,px)),py-64,{size:32,w:600,align:pi>M*.73?'right':pi<M*.27?'left':'center',k:p.at(1.8)});
      p.fig(rvInt(rvElv(r.ft)),RV_P-8,350,{size:240,max:RV_CW+10,k:p.raw(.1,1.1)});
      p.text((unit==='km'?'metres':'feet')+' climbed'+so,RV_P,458,{size:52,w:600,k:p.at(.7)});
      p.text(reviewClimbLine(r.ft),RV_P,520,{size:38,max:RV_CW,k:p.at(.9)});
      p.text(d,RV_P,574,{size:38,a:.85,max:RV_CW,k:p.at(1.05)});
      if(r.climb&&r.climb.elv>500)p.lines(`Most in one go: ${rvInt(rvElv(r.climb.elv))} ${rvElvUnit()}, ${r.climb.name}`,RV_P,1262,{size:32,w:600,c:RV_SPORT.Ride,max:RV_CW,lines:2,k:p.at(2)});
    }});}

  if(r.n>=20&&r.hours.some(Boolean)){const peak=Math.max(...r.hours);
    add({key:'clock',kicker:'When',bg:RV_INK,alt:`Most often out at ${rvHour(r.topHour)}, and most often on a ${RV_DOW[r.topDow]}.`,draw(p){
      p.lines(`Most often out at ${rvHour(r.topHour)}`,RV_P,230,{size:80,w:700,max:RV_CW,lines:2,lh:90,k:p.at(.1)});
      const cx=RV_W/2,cy=800,r0=150,r1=410,c=p.c;
      r.hours.forEach((v,h)=>{const k=p.at(.4+h*.04,.7),a0=(h/24)*Math.PI*2-Math.PI/2,a1=((h+1)/24)*Math.PI*2-Math.PI/2-.03,rr=r0+Math.max(3,(r1-r0)*v/peak*k);
        c.save();c.fillStyle=h===r.topHour?RV_PINK:'#f7f7f7';c.globalAlpha=h===r.topHour?1:v?.8:.2;c.beginPath();c.arc(cx,cy,rr,a0,a1);c.arc(cx,cy,r0,a1,a0,true);c.fill();c.restore();});
      [['midnight',0,-104],['6am',104,10],['noon',0,122],['6pm',-104,10]].forEach(([s,x,y])=>p.text(s,cx+x,cy+y,{size:26,w:500,a:.7,align:x>0?'right':x<0?'left':'center',k:p.at(.3)}));
      p.text(`${RV_DOW[r.topDow]} was your day: ${rvInt(r.dow[r.topDow])} of ${rvInt(r.n)}`,RV_P,1290,{size:36,w:600,max:RV_CW,k:p.at(1.6)});
    }});}

  {const rows=r.pbs.slice().reverse().map(b=>({l:b.label,v:fmtPRTime(b.now),w:`from ${fmtPRTime(b.was)}, ${rvDay(b.act.date)}`,act:b.act}))
     .concat(r.furthest.filter(f=>!(r.firsts||[]).some(x=>x.act===f.act)).map(f=>({l:`Longest ${({Ride:'ride',Virtual:'indoor ride',Run:'run',Walk:'walk',Swim:'swim'})[f.g]}`,v:`${rvShort(f.now)} ${unit}`,w:`from ${rvShort(f.was)}, ${rvDay(f.act.date)}`,act:f.act})))
     .concat(r.edd.map(e=>({l:`Eddington, ${e.word}`,v:String(e.now),w:`from ${e.was}`,e:e.now,word:e.word==='riding'?'rides':'runs'})));
  // A first is not a record, and a year with a handful of each has one card for both.
  const news=(r.firsts||[]).map(f=>({l:f.label,act:f.act,w:`${f.act.name||RV_NAME[f.g]}, ${rvDay(f.act.date)}`,v:/in one go/.test(f.label)?`${rvInt(rvElv(f.act.elv))} ${rvElvUnit()}`:`${rvShort(f.act.dist_mi||0)} ${unit}`}));
  const apart=news.length>1&&news.length+rows.length>4,both=apart?rows:news.concat(rows),n=both.length;
  const what=!news.length||apart?rvPlural(n,'record','records'):!rows.length?rvPlural(n,'first','firsts'):`${n} firsts and records`;
  if(env.pace&&!r.roll&&env.pace.rows.some(x=>x.key===r.year))add(rvPaceCard(r,env.pace));
  if(n)add({key:'records',kicker:!news.length||apart?'Records':rows.length?'Firsts and records':'Firsts',bg:RV_SPORT.Run,alt:`${what}: ${both.map(x=>`${x.l} ${x.v}`).join(', ')}.`,draw(p){
    const f=p.fig(String(n),RV_P-6,300,{size:210,k:p.raw(.1,.8)});
    p.text(what.replace(/^\d+ /,''),RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text(!rows.length?'never done before':r.roll?(n>6?'better than ever before. Six of them:':'better than ever before'):n>6?'better than any year before. Six of them:':'better than any year before it',RV_P+f.w+20,294,{size:36,a:.9,max:RV_CW-f.w-20,k:p.at(.5)});
    rvRows(p,both.slice(0,6));
  }});
  if(apart)add({key:'firsts',kicker:'Firsts',bg:RV_SPORT.Virtual,ink:RV_INK,alt:`${rvPlural(news.length,'first','firsts')}: ${news.map(x=>`${x.l}, ${x.w}`).join('. ')}.`,draw(p){
    const f=p.fig(String(news.length),RV_P-6,300,{size:210,k:p.raw(.1,.8)});
    p.text('firsts',RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text('things you had never done before',RV_P+f.w+20,294,{size:36,a:.8,max:RV_CW-f.w-20,k:p.at(.5)});
    rvRows(p,news.slice(0,6));
  }});}

  // A place worth having is said; tenth of ten is not a thing anyone needs telling.
  {const of=r.only?r.only:r.rank.n,place=r.roll?(r.rank.sec===1?`More than in any of the ${rvInt(r.rank.n-1)} years before`:r.year==='12m'?'Each twelve months to this date':`The same ${rvBig(r)}, every year`)
    :r.rank.sec===1?`Your biggest year of ${of}`:r.rank.sec<=3?`Your ${rvTh(r.rank.sec)} biggest year of ${of}`:`${r.year} against the rest`;
  const ys=(r.years.slice(0,16).some(o=>o.y===r.label)?r.years.slice(0,16):r.years.slice(-16)).reverse(),peak=Math.max(...ys.map(o=>o.sec));
  if(ys.length>=3)add({key:'years',kicker:'Against the others',bg:RV_PAPER,ink:RV_INK,alt:`${place}, by hours${so}.`,draw(p){
    p.lines(place,RV_P,220,{size:80,w:700,max:RV_CW,lines:2,lh:92,k:p.at(.1)});
    p.text(`Hours moving${so}`,RV_P,380,{size:36,a:.7,k:p.at(.3)});
    const step=Math.min(100,860/ys.length);
    ys.forEach((o,i)=>{const y=430+i*step,k=p.at(.4+i*.07,.9),me=o.y===r.label,w=(RV_CW-260)*o.sec/peak*k;
      p.text(o.y,RV_P,y+step*.55,{size:34,w:me?700:500,a:me?1:.7});p.rect(RV_P+110,y+step*.12,w,step*.62,me?RV_PINK:'#c9c9ce');
      p.text(rvInt(o.sec/3600),RV_P+110+w+16,y+step*.55,{size:32,w:me?700:500,a:me?1:.7,k});});
  }});}

  // One name, once, is not company worth a card.
  if(r.people.length&&r.people[0].n>1&&r.social>=3)add(rvPeopleCard(r));

  if(r.zwift){const z=r.zwift,w=z.worlds.slice(0,6),peak=w[0].n;
    add({key:'zwift',kicker:'Zwift',bg:RV_SPORT.Virtual,ink:RV_INK,alt:`${rvPlural(z.n,'Zwift route','Zwift routes')} completed.`,draw(p){
      p.fig(rvInt(z.n),RV_P-8,380,{size:260,k:p.raw(.1,1)});p.text(`${z.n===1?'route':'routes'} ticked off${so}`,RV_P,452,{size:52,w:600,k:p.at(.6)});
      const step=Math.min(108,600/w.length);w.forEach((q,i)=>{const y=530+i*step,k=p.at(.7+i*.1,.8);p.text(q.w,RV_P,y+step*.55,{size:34,w:600,max:250,k});p.rect(RV_P+270,y+step*.14,(RV_CW-350)*q.n/peak*k,step*.56,RV_INK);p.text(q.n,RV_P+270+(RV_CW-350)*q.n/peak*k+16,y+step*.55,{size:34,w:700,k});});
      if(z.hardest)p.lines(`Toughest: ${z.hardest.route}, ${rvInt(rvElv(z.hardest.elevation_ft||0))} ${rvElvUnit()} of climbing`,RV_P,1222,{size:36,w:600,max:RV_CW,lines:2,k:p.at(1.5)});
    }});}

  if(env.ground&&env.ground.total>50){const pct=Math.round(env.ground.fresh/env.ground.total*100);
    if(pct>=1)add({key:'ground',kicker:'New ground',bg:RV_SPORT.Swim,ink:RV_INK,alt:`${pct}% of the ground covered was new.`,draw(p){
      const f=p.fig(pct+'%',RV_P-8,370,{size:240,k:p.raw(.1,1)});p.lines('of the ground you covered was new to you',RV_P,448,{size:42,w:600,max:RV_CW,lines:2,k:p.at(.6)});
      const s=66,g=8,n=10,ox=RV_P;for(let i=0;i<100;i++){const x=ox+(i%n)*(s+g),y=560+Math.floor(i/n)*(s-6+g),on=i<pct,k=p.at(.5+i*.012,.4);p.rect(x,y,s,s-6,RV_INK,on?.16+.84*k:.16);}
      if(env.ground.best)p.lines(`Most of it on ${env.ground.best.name}`,RV_P+760,600,{size:30,w:600,max:RV_CW-760+20,lines:7,k:p.at(1.8)});
    }});}

  if(r.gear.length){const g=r.gear[0],img=env.photo;
    add({key:'gear',kicker:'Gear',bg:RV_PAPER,ink:RV_INK,alt:`Most used: ${gearLabel(g.name)}, ${rvInt(rvDist(g.mi))} ${rvDistUnit()}.`,draw(p){
      let y=560;const k=p.at(.1,1.2),c=p.c;
      if(img){const w=RV_W,h=620,s=Math.min(w/img.width,h/img.height)*(1.12-.12*k);c.save();c.globalAlpha=rvClamp(k*2);c.beginPath();c.rect(0,140,w,h);c.clip();c.fillStyle='#fff';c.fillRect(0,140,w,h);c.drawImage(img,w/2-img.width*s/2,140+h/2-img.height*s/2,img.width*s,img.height*s);c.restore();y=870;}
      // No picture of it: where it went instead.
      const went=img?[]:drawn.filter(a=>a.gear===g.name),cols=9,s=RV_CW/cols;
      if(went.length>=cols){const n=Math.min(cols*6,went.length);y=900;
        Array.from({length:n},(_,i)=>went[Math.floor(i*went.length/n)]).forEach((a,i)=>p.route(rvShape(a,1),RV_P+(i%cols)*s+10,150+Math.floor(i/cols)*s+10,s-20,s-20,p.at(.1+i*.025,1),{w:3,c:RV_INK}));}
      p.text('You got the most out of',RV_P,y-20,{size:36,a:.7,k:p.at(.5)});
      const yy=p.lines(gearLabel(g.name),RV_P,y+56,{size:68,w:700,max:RV_CW,lines:2,lh:76,k:p.at(.6)});
      p.text(`${rvInt(rvDist(g.mi))} ${rvDistUnit()} over ${rvPlural(g.n,'outing','outings')}`,RV_P,yy+60,{size:40,w:500,k:p.at(.8)});
      r.gear.slice(1,3).forEach((q,i)=>{const ly=1190+i*58;p.text(gearLabel(q.name),RV_P,ly,{size:32,w:600,max:600,a:.8,k:p.at(1+i*.1)});p.text(`${rvInt(rvDist(q.mi))} ${rvDistUnit()}`,RV_W-RV_P,ly,{size:32,a:.8,align:'right',k:p.at(1+i*.1)});});
    }});}

  {const deg=v=>`${Math.round(v)}°`;
  const q=[r.cold&&['Coldest',deg(r.cold.temp),r.cold,RV_SPORT.Ride],r.hot&&['Hottest',deg(r.hot.temp),r.hot,RV_SPORT.Run],r.early&&['Earliest',r.early.time,r.early,RV_SPORT.Walk],r.late&&['Latest',r.late.time,r.late,RV_SPORT.Virtual]].filter(Boolean);
  if(q.length===4&&r.n>=20)add({key:'extremes',kicker:r.roll?'The edges':'The edges of the year',bg:RV_INK,alt:q.map(([l,v,a])=>`${l} ${v}, ${a.name}`).join('. ')+'.',draw(p){
    q.forEach(([l,v,a,col],i)=>{const w=RV_CW/2-5,h=555,x=RV_P+(i%2)*(w+10),y=150+Math.floor(i/2)*(h+10),k=p.at(.15+i*.16,.8),ink=onFill(col);if(k<=0)return;
      p.c.save();p.c.beginPath();p.c.rect(x,y+h*(1-k),w,h*k);p.c.clip();p.rect(x,y,w,h,col);p.text(l,x+30,y+62,{size:36,w:600,c:ink});p.fig(v,x+26,y+270,{size:150,w:400,c:ink,max:w-52,k:p.raw(.5+i*.16,.8)});
      p.lines(a.name||'',x+30,y+h-124,{size:32,w:600,c:ink,max:w-60,lines:2,lh:40});p.text(rvDay(a.date),x+30,y+h-36,{size:30,c:ink,a:.85});p.c.restore();});
  }});}

  {const b=rvBodyCard(r);if(b)add(b);}

  if(r.partial&&r.reach.length)add({key:'reach',kicker:'Still in reach',bg:RV_PINK,ink:RV_INK,alt:`${r.daysLeft} days left. In reach: ${r.reach.map(x=>`${rvInt(x.left)} more for ${rvInt(x.goal)} ${x.unit}`).join(', ')}.`,draw(p){
    const f=p.fig(String(r.daysLeft),RV_P-8,350,{size:250,k:p.raw(.1,.9)});p.text(r.daysLeft===1?'day left':'days left',RV_P+f.w+20,344,{size:56,w:600,k:p.at(.5)});
    r.reach.forEach((x,i)=>{const y=470+i*220,k=p.at(.5+i*.18);p.line(RV_P,y,RV_P+RV_CW*k,y,.5);p.fig(rvInt(x.goal),RV_P-4,y+112,{size:104,w:500,k:p.raw(.6+i*.18,.8)});p.text(x.unit,RV_P,y+176,{size:36,w:500,k});
      p.text(`${rvInt(x.left)} to go`,RV_W-RV_P,y+110,{size:44,w:700,align:'right',k});});
    p.text('Come back on 1 January for the whole thing.',RV_P,1262,{size:36,w:600,max:RV_CW,k:p.at(1.4)});
  }});

  add(rvFinaleCard(r));
  return cards;
}
function rvFinaleCard(r){
  return{key:'finale',kicker:r.roll?'All of it':r.partial?'So far':'The whole year',bg:RV_INK,alt:`${rvBig(r)}: ${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours, ${rvInt(rvElv(r.ft))} ${rvElvUnit()}, ${rvInt(r.n)} activities.`,draw(p){
    p.fig(rvBig(r),RV_P-10,380,{size:290,max:RV_CW+16,k:p.raw(.1,1)});
    p.lines(r.headline,RV_P,466,{size:46,w:600,max:RV_CW,lines:2,lh:56,k:p.at(.6)});
    // The year as a barcode: a line a day, in the colour of whatever filled it.
    const w=RV_CW/r.len,top=Math.max(...r.days.map(d=>d.sec),1);r.days.forEach((d,i)=>{const k=p.at(.5+i*.0035,.5);p.rect(RV_P+i*w,560,Math.max(1.4,w-(w>8?3:.5)),190,d.g?RV_SPORT[d.g]:'#2b2b2f',d.g?k*(.72+.28*Math.sqrt(d.sec/top)):1);});
    const cells=[[rvInt(rvDist(r.mi)),rvDistUnit()],[rvInt(r.sec/3600),'hours'],[rvInt(rvElv(r.ft)),rvElvUnit()+' climbed'],[rvInt(r.n),'activities'],r.run&&r.run.from<r.from?[rvInt(r.run.len),'days in a row']:[rvInt(r.activeDays),'active days'],r.pbs.length?[String(r.pbs.length),r.pbs.length===1?'personal best':'personal bests']:r.streak&&r.streak.len>6&&!(r.run&&r.run.from<r.from)||!r.longest.length?[String(r.streak?r.streak.len:0),'day streak']:[rvShort(Math.max(...r.longest.map(x=>x.act.dist_mi))),rvDistUnit()+' in one go']];
    cells.forEach(([v,l],i)=>{const x=RV_P+(i%2)*(RV_CW/2+10),y=885+Math.floor(i/2)*162;p.fig(v,x-3,y,{size:92,w:400,max:RV_CW/2-20,k:p.raw(.9+i*.1,.8)});p.text(l,x,y+54,{size:32,w:500,a:.8,k:p.at(1+i*.1)});});
  }};
}
/* ── CARDS BOTH EDITIONS USE ── */
// Rows of label, note and figure under a rule. When there are few, the outing itself fills
// the room its row has over.
function rvRows(p,rows){
  const bare=rows.filter(x=>!x.act||!(x.act.polylines||[]).length).length,lines=rows.length-bare,big=rows.length<4&&lines?Math.min(460,(900-bare*170)/lines):0;
  const step=Math.min(big?170:225,900/rows.length),squares=x=>x.e&&rows.length<3;let y=390;
  rows.forEach((x,i)=>{const k=p.at(.7+i*.16),draws=big&&x.act&&(x.act.polylines||[]).length;p.line(RV_P,y,RV_P+RV_CW*k,y,.45);
    const vw=x.v?p.fig(x.v,RV_W-RV_P,y+96,{size:92,w:400,align:'right',max:390,k:p.raw(.8+i*.16,.8)}).w:0,max=RV_CW-vw-30;
    p.text(x.l,RV_P,y+58,{size:40,w:600,max,k});p.text(x.w,RV_P,y+102,{size:30,a:.9,max,min:.85,k});
    if(draws){const h=big-170;p.route(rvShape(x.act,RV_CW/h),RV_P,y+136,RV_CW,h,p.at(1+i*.2,1.8),{w:6});}
    // An Eddington number of 73 is 73 rides, so with room to spare there they are.
    if(squares(x)){const top=y+140,h=Math.min(1240-top,560);let cols=8;while(Math.ceil(x.e/cols)*RV_CW/cols>h)cols++;const s=RV_CW/cols,g=Math.max(5,s*.14);
      for(let j=0;j<x.e;j++)p.rect(RV_P+(j%cols)*s,top+Math.floor(j/cols)*s,s-g,s-g,p.ink,p.at(1+i*.2+j*1.2/x.e,.3)*.92);
      p.text(`${x.e} ${x.word} of ${x.e} ${rvDistUnit()} or more`,RV_P,1282,{size:32,w:600,k:p.at(2)});}
    y+=draws?big:step;});
}
/* The same way round, every time it was gone, laid over each other in one frame. Shape and
 * count only: nothing on it says where. */
function rvLoopCard(r){
  const L=r.loop,g=L.g,word=({Run:'run',Ride:'ride',Walk:'walk'})[g],last=L.acts.reduce((d,a)=>a.date>d?a.date:d,''),old=r.all&&daysBetween(last,todayISO())>365;
  return{key:'loop',kicker:'Your usual',bg:RV_PINK,ink:RV_INK,alt:`The same ${word} ${rvInt(L.n)} times: ${rvShort(L.dist)} ${rvDistUnit()} each.`,draw(p){
    const f=p.fig(rvInt(L.n),RV_P-8,350,{size:250,k:p.raw(.1,1)});
    p.text('times',RV_P+f.w+22,284,{size:50,w:600,k:p.at(.5)});p.text(`the same ${word}`,RV_P+f.w+22,344,{size:50,w:600,k:p.at(.6)});
    const h=690,y=430,sets=rvOver(L,RV_CW/h),k=1.7/sets.length;
    sets.forEach((s,i)=>p.route(s,RV_P,y,RV_CW,h,p.at(.4+i*k,1),i===sets.length-1?{w:7,c:'#ffffff'}:{w:5,a:Math.max(.12,Math.min(.55,4/sets.length))}));
    p.text(`${rvShort(L.dist)} ${rvDistUnit()} a time, ${rvInt(rvDist(L.mi))} in all`,RV_P,1212,{size:42,w:700,max:RV_CW,k:p.at(1.8)});
    p.text(old?`Not since ${RV_MONTHS[+last.slice(5,7)-1]} ${last.slice(0,4)}`:`Last on ${rvDay(last)}${r.all?' '+last.slice(0,4):''}, in white`,RV_P,1266,{size:34,k:p.at(1.95)});
  }};
}
function rvOver(L,ratio){
  if(L.over)return L.over;
  const box=routePaths(L.shape,220).flat();let a0=90,a1=-90,b0=180,b1=-180;box.forEach(q=>{a0=Math.min(a0,q[0]);a1=Math.max(a1,q[0]);b0=Math.min(b0,q[1]);b1=Math.max(b1,q[1]);});
  const k=Math.cos((a0+a1)/2*Math.PI/180),W=Math.max((b1-b0)*k,1e-6),H=Math.max(a1-a0,1e-6),s=Math.min(ratio/W,1/H)*.94;
  // Newest last, so it is the one on top. Sixty is as many as can be told apart.
  const acts=L.acts.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-60);
  return L.over=acts.map(a=>routePaths(a,160).filter(r=>r.length>1).map(r=>r.map(q=>[((q[1]-b0)*k*s+(ratio-W*s)/2)/ratio,(a1-q[0])*s+(1-H*s)/2])));
}
// Pace at 145 beats a minute, a year at a time (sameHeartRate): quicker is higher.
function rvPaceCard(r,P){
  const per=unit==='km'?1/1.60934:1,mm=s=>{const t=Math.round(s*per);return`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;},word=unit==='km'?'kilometre':'mile';
  const me=r.all?P.rows[P.rows.length-1]:P.rows.find(x=>x.key===r.year),was=r.all?P.rows[0]:P.rows[P.rows.indexOf(me)-1],best=P.rows.reduce((b,x)=>x.v<b.v?x:b);
  const err=x=>(x.lo-x.hi)/2,d=was?Math.round((was.v-me.v)*per):0,sure=was&&Math.abs(was.v-me.v)>Math.hypot(err(was),err(me));
  const line=!was?'The first year there is enough to tell':!sure?`About level with ${was.key}`:`${Math.abs(d)} seconds ${d>0?'quicker':'slower'} than ${was.key}`;
  return{key:'pace',kicker:'For the same effort',bg:RV_PAPER,ink:RV_INK,alt:`${mm(me.v)} a ${word} at ${P.ref} beats a minute. ${line}.`,draw(p){
    p.fig(mm(me.v),RV_P-8,350,{size:250,k:p.raw(.1,1)});
    p.text(`a ${word} at ${P.ref} beats a minute`,RV_P,440,{size:46,w:600,max:RV_CW,k:p.at(.6)});p.text(line,RV_P,500,{size:40,a:.75,max:RV_CW,k:p.at(.75)});
    const xs=P.rows,lo=Math.min(...xs.map(x=>x.hi)),hi=Math.max(...xs.map(x=>x.lo)),top=620,h=500,y=v=>top+(v-lo)/(hi-lo)*h,w=RV_CW/xs.length;
    xs.forEach((x,i)=>{const cx=RV_P+(i+.5)*w,k=p.at(.8+i*.1,.8),on=x===me,c=on?RV_PINK:'#a9a9b0',n=xs[i+1];
      if(n)p.line(cx,y(x.v),cx+w*p.at(.9+i*.1,.6),y(x.v)+(y(n.v)-y(x.v))*p.at(.9+i*.1,.6),.25,4);
      p.rect(cx-3,y(x.hi),6,(y(x.lo)-y(x.hi))*k,c,.55);const e=on?34:24;p.rect(cx-e/2,y(x.v)-e/2,e,e,c,k);
      p.text(mm(x.v),cx,y(x.hi)-18,{size:on?34:26,w:on?700:500,align:'center',a:on?1:.7,k});p.text(xs.length>9?'’'+x.key.slice(2):x.key,cx,1186,{size:28,w:on?700:500,align:'center',a:on?1:.7});});
    p.lines(r.all&&best!==me?`Quickest of all in ${best.key}, at ${mm(best.v)}. Hills and distance held level.`:'Hills and distance held level. Higher is quicker.',RV_P,1262,{size:32,max:RV_CW,lines:2,lh:40,a:.8,k:p.at(1.8)});
  }};
}
function rvPeopleCard(r){const top=r.people.slice(0,5);
  return{key:'people',kicker:'Good company',bg:RV_SPORT.Walk,alt:`Out with someone ${rvPlural(r.social,'time','times')}, most often ${top[0].name}.`,draw(p){
    p.lines(`Out with someone ${rvPlural(r.social,'time','times')}`,RV_P,220,{size:72,w:700,max:RV_CW,lines:2,lh:84,k:p.at(.1)});
    let y=430;top.forEach((q,i)=>{const size=[132,104,84,70,60][i],k=p.at(.4+i*.14);y+=size*.95;p.text(q.name,RV_P,y,{size,w:700,max:700,k});p.text(rvInt(q.n),RV_W-RV_P,y,{size:size*.7,w:400,fig:true,align:'right',k});y+=26;});
    if(r.kudos)p.text(`${rvInt(r.kudos)} kudos`,RV_P,1210,{size:44,w:700,k:p.at(1.3)});
    if(r.liked&&r.liked.kudos>2)p.text(`Most for ${r.liked.name} (${r.liked.kudos})`,RV_P,1262,{size:34,max:RV_CW,k:p.at(1.45)});
  }};
}
function rvBodyCard(r){const b=r.body,rows=[],so=r.partial&&!r.all?' so far':'';if(!b)return null;
  if(b.sleep)rows.push(['An average night',rvHm(b.sleep),`over ${rvInt(b.nights)} nights`]);
  if(b.rhrFrom)rows.push(['Resting heart rate',`${Math.round(b.rhrFrom)} to ${Math.round(b.rhrTo)}`,'first 30 days against the last 30']);
  if(b.topSteps)rows.push(['Most steps in a day',rvInt(b.topSteps.n),rvDay(b.topSteps.d,r.all)]);
  if(!b.steps&&!rows.length)return null;
  return{key:'body',kicker:'Only you can see this one',priv:true,bg:RV_INK,alt:`Private: ${rvInt(b.steps)} steps.`,draw(p){
    if(b.steps){p.fig(rvInt(b.steps),RV_P-8,360,{size:250,max:RV_CW,k:p.raw(.1,1)});p.text('steps'+so,RV_P,470,{size:52,w:600,k:p.at(.6)});}
    rows.forEach(([l,v,s],i)=>{const y=560+i*200,k=p.at(.7+i*.16);p.line(RV_P,y,RV_P+RV_CW*k,y,.4);p.text(l,RV_P,y+66,{size:40,w:600,k});p.text(s,RV_P,y+112,{size:30,a:.75,k});p.fig(v,RV_W-RV_P,y+104,{size:86,w:400,align:'right',max:470,k:p.raw(.8+i*.16,.8)});});
    p.text('From Garmin, so it stays on this screen.',RV_P,1262,{size:32,a:.75,k:p.at(1.4)});
  }};
}

/* ── ONE YEAR, READY TO DRAW ── */
const _rvHeld=new Map();
function rvPhoto(name){
  // A picture from someone else's server would stop the canvas being saved, so only the
  // ones in gear-images/ are used.
  const src=name&&gearPhoto(name);
  if(!src||/^https?:/i.test(src))return Promise.resolve(null);
  return new Promise(ok=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>ok(null);im.src=src;setTimeout(()=>ok(null),4000);});
}
function rvGround(acts,span){
  // Newness means new against everything before it, so the whole history is walked once.
  const seen=new Set(),segs=a=>a.polylines||[],out={total:0,fresh:0,best:null};let most=0;
  // Zwift draws lines too, and they are not ground.
  [...acts].filter(a=>a.date<=span.to&&(a.polylines||[]).length&&typeGroup(a.type)!=='Virtual').sort((a,b)=>a.date.localeCompare(b.date)).forEach(a=>{
    const cells=cellsOf(a,segs),mine=a.date>=span.from;let f=0;cells.forEach(k=>{if(!seen.has(k)){f++;seen.add(k);}});
    if(mine){out.total+=cells.size;out.fresh+=f;if(f>most){most=f;out.best=a;}}
  });
  return out;
}
function rvPlaces(held){
  let names={};try{names=JSON.parse(held)||{};}catch(e){}
  const at=v=>(Math.round(v*100)/100).toFixed(2);
  return q=>{const n={};q.at.forEach(([a,b])=>{const k=names[at(a)+','+at(b)];if(k&&k!=='Unknown')n[k]=(n[k]||0)+1;});
    const top=Object.entries(n).sort((a,b)=>b[1]-a[1])[0];return top?top[0].replace(/^City of |^(Greater )?(?=London)| (Prefecture|Province|County|District)$/g,''):'';};
}
/* A new device knows no place names, and they come one a second, so the places these cards
 * need are asked for ahead of the rest: one spot each, the busiest, is enough to name it. */
function rvUnnamed(r){
  const names=placeNames(),at=v=>(Math.round(v*100)/100).toFixed(2);
  return (r.away||[]).map(q=>{const n={};q.at.forEach(([a,b])=>{const k=at(a)+','+at(b);n[k]=(n[k]||0)+1;});
    const ks=Object.keys(n);return ks.some(k=>names[k])?'':ks.sort((a,b)=>n[b]-n[a])[0];}).filter(Boolean);
}
/* ── EVERY YEAR AT ONCE ──
 * careerReview() in calc.js. The same drawing, but most cards are a row or a column a year,
 * because what thirteen years have to say that one does not is what changed. */
function rvGroundYears(acts){
  const seen=new Set(),segs=a=>a.polylines||[],by={};
  [...acts].filter(a=>(a.polylines||[]).length&&typeGroup(a.type)!=='Virtual').sort((a,b)=>a.date.localeCompare(b.date)).forEach(a=>{
    const y=a.date.slice(0,4),o=by[y]=by[y]||{total:0,fresh:0,mi:0},cells=cellsOf(a,segs);o.total+=cells.size;let f=0;cells.forEach(k=>{if(!seen.has(k)){f++;seen.add(k);}});
    // New miles: the share of this outing's ground never covered before, of its distance.
    o.fresh+=f;if(cells.size)o.mi+=(a.dist_mi||0)*f/cells.size;
  });
  return by;
}
function rvAllCards(r,env){
  const cards=[],add=o=>{if(o)cards.push(o);},ys=r.years,n=ys.length,used=ys.filter(o=>o.n),last=used[used.length-1],yy=o=>n>8?'’'+o.y.slice(2):o.y;
  // A column a year, with the most of them picked out and named.
  const columns=(p,vals,o)=>{const w=RV_CW/n,g=Math.min(16,w*.2),top=Math.max(...vals),bi=vals.indexOf(top),base=o.base,h=o.h;
    vals.forEach((v,i)=>{const x=RV_P+i*w,k=p.at(.7+i*.05,.8);p.rect(x+g/2,base-Math.max(v?4:0,v/top*h)*k,w-g,Math.max(v?4:0,v/top*h)*k,i===bi?o.hot:o.c);p.text(yy(ys[i]),x+w/2,base+44,{size:28,w:600,align:'center'});});
    p.text(rvInt(top),RV_P+(bi+.5)*w,base-h-20,{size:32,w:700,align:bi>n-2?'right':bi<1?'left':'center',k:p.at(1.7)});return bi;};

  add({key:'cover',kicker:r.only?'Every year':'Every year in review',bg:RV_INK,alt:`${r.headline}. It started with ${r.first.name}, on ${rvDay(r.first.date,true)}.`,draw(p){
    const lx=84,rh=Math.min(96,740/n),dw=(RV_CW-lx)/366,y0=140+(740-rh*n)/2,now=todayISO();
    ys.forEach((o,i)=>{const y=y0+i*rh,bar=rh*.78;p.text(o.y,RV_P,y+bar/2+10,{size:28,w:600,a:.7,k:p.at(.05+i*.05)});
      p.rect(RV_P+lx,y,dw*o.len,bar,'#232327');
      o.dayG.forEach((g,d)=>{if(!g)return;const k=p.at(.2+i*.07+d*.0014,.4);if(k>0)p.rect(RV_P+lx+d*dw,y+bar*(1-k)/2,dw+.35,bar*k,RV_SPORT[g]);});});
    const f=p.fig(String(r.used),RV_P-10,1130,{size:270,k:p.raw(.5,1.1)});p.text('years',RV_P+f.w+20,1130,{size:92,w:600,k:p.at(1.1)});
    p.lines(`It started with ${r.first.name||'one activity'}, on ${rvDay(r.first.date,true).replace(/ /g,'\u00a0')}`,RV_P,1222,{size:44,w:600,max:RV_CW-114,lines:2,lh:54,k:p.at(1.4)});
  }});

  if(r.pile.length>=RV_PILE)add(rvPileCard(r));

  if(r.mi>=1)add({key:'distance',kicker:'Distance',bg:RV_PINK,ink:RV_INK,alt:`${rvInt(rvDist(r.mi))} ${rvDistUnit()}. ${reviewDistanceLine(r.mi)}.`,draw(p){
    p.fig(rvInt(rvDist(r.mi)),RV_P-10,380,{size:290,max:RV_CW+16,k:p.raw(.1,1.1)});p.text(rvDistUnit(),RV_P,500,{size:58,w:600,k:p.at(.7)});
    p.lines(reviewDistanceLine(r.mi),RV_P,566,{size:40,w:500,max:RV_CW,lines:2,k:p.at(.95)});
    const bi=columns(p,ys.map(o=>rvDist(o.mi)),{base:1160,h:420,c:RV_INK,hot:'#ffffff'});p.text(`${ys[bi].y} was the furthest`,RV_P,1268,{size:36,w:600,k:p.at(1.9)});
  }});

  if(r.streak&&r.streak.len>=30){const S=r.streak,ds=r.streakDays;
    add({key:'streak',kicker:'Days in a row',bg:RV_PAPER,ink:RV_INK,alt:`${rvInt(S.len)} days in a row, from ${rvDay(S.from,true)}${S.live?' and still going':` to ${rvDay(S.to,true)}`}.`,draw(p){
      p.fig(rvInt(S.len),RV_P-8,340,{size:240,max:RV_CW+10,k:p.raw(.1,1.1)});
      p.text(S.live?`days in a row since ${rvDay(S.from,true)}`:`days in a row, ${rvDay(S.from,true)} to ${rvDay(S.to,true)}`,RV_P,424,{size:42,w:600,max:RV_CW,k:p.at(.6)});
      // A square a day, in the order they came.
      const h=730;let cols=10;while(Math.ceil(ds.length/cols)*RV_CW/cols>h)cols++;const s=RV_CW/cols,gap=Math.min(6,s*.18),rows=Math.ceil(ds.length/cols);
      ds.forEach((g,i)=>{const k=p.at(.6+(i/cols|0)*(1.6/rows)+(i%cols)*.004,.3);if(k>0)p.rect(RV_P+(i%cols)*s,480+Math.floor(i/cols)*s,(s-gap),(s-gap),RV_SPORT[g],k);});
      let x=RV_P;[...new Set(ds)].slice(0,6).forEach(g=>{p.rect(x,1242,22,22,RV_SPORT[g]);x+=32+p.text(g,x+32,1262,{size:28,w:500})+26;});
    }});}

  if(r.sec>3600)add({key:'hours',kicker:'Time',bg:RV_INK,alt:`${rvInt(r.sec/3600)} hours: ${r.sports.slice(0,4).map(s=>`${RV_NAME[s.g].toLowerCase()} ${Math.round(s.share*100)}%`).join(', ')}.`,draw(p){
    const f=p.fig(rvInt(r.sec/3600),RV_P-8,310,{size:200,k:p.raw(.1,1)});p.text('hours',RV_P+f.w+18,250,{size:46,w:600,k:p.at(.6)});p.text(`${Math.round(r.sec/86400)} days without stopping`,RV_P+f.w+18,304,{size:34,a:.75,max:RV_CW-f.w-18,k:p.at(.7)});
    const w=RV_CW/n,g=Math.min(14,w*.18),top=Math.max(...ys.map(o=>o.sec)),base=1050,h=640;
    ys.forEach((o,i)=>{let y=base;const k=p.at(.6+i*.06,.9);r.sports.forEach(s=>{const v=(o.by[s.g]||0)/top*h*k;if(v>0)p.rect(RV_P+i*w+g/2,y-v,w-g,Math.max(1,v-(v>6?2:0)),RV_SPORT[s.g]);y-=v;});p.text(yy(o),RV_P+(i+.5)*w,base+42,{size:28,w:600,a:.75,align:'center'});});
    let x=RV_P,row=1152;r.sports.slice(0,6).forEach(s=>{p.font(28,500);const lw=p.c.measureText(RV_NAME[s.g]).width;if(x+lw+34>RV_W-RV_P){x=RV_P;row+=44;}p.rect(x,row-20,22,22,RV_SPORT[s.g]);p.text(RV_NAME[s.g],x+32,row,{size:28,w:500});x+=lw+62;});
    // What it was, and what it has become.
    const a=used[0],z=last,pc=o=>Math.round((o.by[o.main]||0)/o.sec*100),name=o=>RV_NAME[o.main];
    p.text(a.main===z.main?`${name(z)} is still most of it: ${pc(z)}% of ${z.y}`:`${name(a)} was ${pc(a)}% of ${a.y}. ${name(z)} is ${pc(z)}% of ${z.y}.`,RV_P,1268,{size:34,w:600,max:RV_CW,k:p.at(1.8)});
  }});

  {const list=used.filter(o=>o.epic).slice(-16),cols=list.length>9?4:3,rows=Math.ceil(list.length/cols);
  if(list.length>2)add({key:'big',kicker:'The big one, every year',bg:RV_SPORT.Ride,alt:`The big one of each year: ${list.map(o=>`${o.y}, ${o.epic.name}`).join('. ')}.`,draw(p){
    p.text(`${list.length} years, ${list.length} big days out`,RV_P,200,{size:60,w:700,max:RV_CW,k:p.at(.1)});
    const w=RV_CW/cols,h=1060/rows,top=Math.max(...list.map(o=>o.epic.dist_mi||0));
    list.forEach((o,i)=>{const x=RV_P+(i%cols)*w,y=240+Math.floor(i/cols)*h,k=p.at(.3+i*.09,1.4),hot=o.epic.dist_mi===top;
      p.route(rvShape(o.epic,(w-34)/(h-96)),x,y+16,w-34,h-96,k,{w:hot?6:4,c:hot?'#ffffff':'#c5d6ff'});
      p.text(o.y,x,y+h-42,{size:32,w:700,k});p.text(`${rvShort(o.epic.dist_mi||0)} ${unit}`,x,y+h-8,{size:27,a:.85,max:w-20,k});});
  }});}

  if(r.away.length>2){const top=r.away[0],names=[];r.away.forEach(q=>{const s=env.places?env.places(q):'';if(s&&!names.includes(s))names.push(s);});
    add({key:'away',kicker:'Away from home',bg:RV_PAPER,ink:RV_INK,alt:`${r.away.length} places away from home, as far as ${rvInt(rvDist(top.mi))} ${rvDistUnit()}${names.length?`: ${names.slice(0,5).join(', ')}`:''}.`,draw(p){
      const f=p.fig(rvInt(r.away.length),RV_P-8,330,{size:220,k:p.raw(.1,1)});p.text('places away from home',RV_P+f.w+20,262,{size:44,w:600,max:RV_CW-f.w-20,k:p.at(.5)});
      p.text(`up to ${rvInt(rvDist(top.mi))} ${rvDistUnit()} off`,RV_P+f.w+20,318,{size:36,a:.7,max:RV_CW-f.w-20,k:p.at(.6)});
      // Home in the middle and everywhere else in its true direction, on a square root.
      const cx=RV_W/2,cy=770,R=390,at=mi=>Math.sqrt(mi/top.mi)*R,c=p.c;
      const rings=[100,500,1000,2500,5000,10000].filter(v=>v<rvDist(top.mi)*.95).slice(-4).map(v=>[v,at(unit==='km'?v/1.60934:v)]);
      rings.forEach(([,q])=>{c.save();c.globalAlpha*=.22;c.strokeStyle=RV_INK;c.lineWidth=2;c.beginPath();c.arc(cx,cy,q,0,Math.PI*2);c.stroke();c.restore();});
      p.text('North',cx,cy-R-14,{size:24,w:600,a:.6,align:'center'});
      r.away.forEach((q,i)=>{const k=p.at(.5+i*.022,.9),a=(q.deg||0)*Math.PI/180,d=at(q.mi)*k,e=14+Math.min(26,Math.sqrt(q.n)*4);p.line(cx,cy,cx+Math.sin(a)*d,cy-Math.cos(a)*d,.12,2);p.rect(cx+Math.sin(a)*d-e/2,cy-Math.cos(a)*d-e/2,e,e,RV_PINK,.85*k);});
      p.rect(cx-11,cy-11,22,22,RV_INK);
      // The rings are labelled along whichever way you have been least.
      let way=180,room=-1;for(let d=0;d<360;d+=5){const m=Math.min(...r.away.map(q=>{const x=Math.abs((q.deg||0)-d)%360;return Math.min(x,360-x);}));if(m>room&&d>15&&d<345){room=m;way=d;}}
      let was=1e9;rings.slice().reverse().forEach(([v,q])=>{if(was-q<64)return;was=q;const s=rvInt(v),x=cx+Math.sin(way*Math.PI/180)*q,y=cy-Math.cos(way*Math.PI/180)*q;p.font(24,600);const w=c.measureText(s).width;p.rect(x-w/2-8,y-16,w+16,32,RV_PAPER);p.text(s,x,y+9,{size:24,w:600,a:.65,align:'center'});});
      p.text(names.length?`Furthest: ${names.slice(0,3).join(', ')}`:`Furthest in ${RV_MONTHS[+top.from.slice(5,7)-1]} ${top.from.slice(0,4)}`,RV_P,1262,{size:36,w:600,max:RV_CW,k:p.at(1.8)});
    }});}

  if(r.loop)add(rvLoopCard(r));

  if(r.ft>=1000){const v=r.monthFt,peak=Math.max(...v),pi=v.indexOf(peak),m=r.months[pi],N=v.length-1;
    add({key:'climbing',kicker:'Climbing',bg:RV_SPORT.Ride,alt:`${rvInt(rvElv(r.ft))} ${rvElvUnit()} climbed. ${reviewClimbLine(r.ft)}.`,draw(p){
      const base=1170,h=430,k=p.at(.4,1.6),c=p.c,x=i=>i/N*RV_W,y=q=>base-q/peak*h*k,ridge=(f,a)=>{c.save();c.globalAlpha=a;c.fillStyle='#fff';c.beginPath();c.moveTo(-20,2000);c.lineTo(-20,y(f(v[0],0)));v.forEach((q,i)=>c.lineTo(x(i),y(f(q,i))));c.lineTo(RV_W+20,y(f(v[N],N)));c.lineTo(RV_W+20,2000);c.fill();c.restore();};
      ridge((q,i)=>{const s=v.slice(Math.max(0,i-3),i+4);return s.reduce((a,b)=>a+b,0)/s.length*1.2;},.18);ridge(q=>q,.9);
      const px=x(pi),py=y(peak);p.rect(px-13,py-40,26,26,RV_PINK,p.at(1.7));
      p.text(`${RV_MONTHS[+m.slice(5)-1]} ${m.slice(0,4)}: ${rvInt(rvElv(peak))} ${rvElvUnit()}`,Math.max(RV_P,Math.min(RV_W-RV_P,px)),py-64,{size:32,w:600,align:pi>N*.7?'right':pi<N*.3?'left':'center',k:p.at(1.8)});
      ys.forEach((o,i)=>{if(n<9||i%2===0)p.text(yy(o),x(i*12+5.5),1226,{size:28,w:600,c:RV_SPORT.Ride,align:'center'});});
      p.fig(rvInt(rvElv(r.ft)),RV_P-8,340,{size:240,max:RV_CW+10,k:p.raw(.1,1.1)});p.text((unit==='km'?'metres':'feet')+' climbed',RV_P,430,{size:52,w:600,k:p.at(.7)});p.text(reviewClimbLine(r.ft),RV_P,490,{size:38,max:RV_CW,k:p.at(.9)});
    }});}

  if(r.n>=50&&last.topHour!=null&&used.length>2){const before=new Array(24).fill(0);used.slice(0,-1).forEach(o=>o.hours.forEach((v,i)=>{before[i]+=v/Math.max(1,o.n);}));const then=before.indexOf(Math.max(...before)),now=last.topHour;
    const head=then===now?`Out at ${rvHour(now)}, year after year`:`It used to be ${rvHour(then)}. Now it is ${rvHour(now)}.`;
    add({key:'clock',kicker:'When',bg:RV_INK,alt:head,draw(p){
      p.lines(head,RV_P,220,{size:72,w:700,max:RV_CW,lines:2,lh:84,k:p.at(.1)});
      const lx=84,w=(RV_CW-lx)/24,h=Math.min(72,840/used.length),y0=410;
      [[0,'midnight','left'],[6,'6am','center'],[12,'noon','center'],[18,'6pm','center']].forEach(([i,s,al])=>p.text(s,RV_P+lx+i*w+(i?w/2:0),y0-16,{size:26,a:.7,align:al}));
      used.forEach((o,i)=>{const y=y0+i*h,top=Math.max(...o.hours);p.text(o.y,RV_P,y+h/2+8,{size:28,w:600,a:.75});
        o.hours.forEach((v,j)=>{const k=p.at(.3+i*.06+j*.015,.4),hot=j===o.topHour;p.rect(RV_P+lx+j*w,y,w-4,h-5,'#ffffff',.05);if(v&&k>0)p.rect(RV_P+lx+j*w,y,w-4,h-5,hot?RV_PINK:'#ffffff',(hot?1:.12+.7*v/top)*k);});});
      p.text('Pink is the hour you went out most, that year',RV_P,1290,{size:30,a:.75,k:p.at(1.6)});
    }});}

  if(env.pace&&env.pace.rows.length>2)add(rvPaceCard(r,env.pace));

  if(r.pbs.length){const fell=r.pbs.reduce((s,b)=>s+b.steps-1,0),rows=r.pbs.map(b=>({l:b.label,v:fmtPRTime(b.now),w:b.steps>1?`from ${fmtPRTime(b.was)} in ${b.since}`:`in ${b.since}`}));
    if(fell)add({key:'records',kicker:'Records',bg:RV_SPORT.Run,alt:`Personal bests beaten ${fell} times: ${rows.map(x=>`${x.l} ${x.v}`).join(', ')}.`,draw(p){
      const f=p.fig(rvInt(fell),RV_P-6,300,{size:210,k:p.raw(.1,.8)});p.text(fell===1?'time':'times',RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text('you beat your own best',RV_P+f.w+20,294,{size:36,a:.9,max:RV_CW-f.w-20,k:p.at(.5)});rvRows(p,rows.slice(0,6));}});}

  {const list=r.firsts.length>10?r.firsts.slice().sort((a,b)=>b.rank-a.rank).slice(0,10).sort((a,b)=>a.act.date.localeCompare(b.act.date)):r.firsts;
  if(list.length>2)add({key:'firsts',kicker:'Firsts',bg:RV_SPORT.Virtual,ink:RV_INK,alt:list.map(f=>`${f.label}, ${rvDay(f.act.date,true)}`).join('. ')+'.',draw(p){
    p.text('The first time you ever',RV_P,200,{size:60,w:700,max:RV_CW,k:p.at(.1)});
    const step=Math.min(150,1050/list.length);let was='';
    list.forEach((f,i)=>{const y=250+i*step,k=p.at(.3+i*.12),yr=f.act.date.slice(0,4);p.line(RV_P,y,RV_P+RV_CW*k,y,.35);
      if(yr!==was)p.fig(yr,RV_P-2,y+66,{size:52,w:500,k:p.raw(.3+i*.12,.7)});was=yr;
      p.text(f.label.replace(/^First (.)/,(m,c)=>c.toUpperCase()),RV_P+190,y+48,{size:36,w:700,max:RV_CW-190,k});p.text(`${f.act.name||''}, ${rvDay(f.act.date)}`,RV_P+190,y+86,{size:26,a:.8,max:RV_CW-190,min:.9,k});});
  }});}

  if(r.edd.length){const E=r.edd[0],now=E.by[E.by.length-1].e,o2=r.edd[1],du=unit==='km'?'km':'miles';
    add({key:'eddington',kicker:'Eddington number',bg:RV_PAPER,ink:RV_INK,alt:`Eddington ${now}: ${now} ${E.word}s of ${now} ${du} or more.`,draw(p){
      p.fig(String(now),RV_P-10,400,{size:320,k:p.raw(.1,1.1)});p.lines(`${now} ${E.word}s of ${now} ${du} or more`,RV_P,494,{size:46,w:600,max:RV_CW,lines:2,k:p.at(.6)});
      const w=RV_CW/n,base=1150,h=520;[[E,RV_SPORT[E.word==='ride'?'Ride':'Run']],...(o2?[[o2,RV_SPORT[o2.word==='ride'?'Ride':'Run']]]:[])].forEach(([s,col],q)=>{const c=p.c,k=p.at(.6+q*.3,1.6),pts=s.by.map((b,i)=>[RV_P+(i+.5)*w,base-b.e/now*h]).filter((z,i)=>s.by[i].e>0);if(!pts.length)return;
        p.route([pts.map(z=>[(z[0]-RV_P)/RV_CW,(z[1]-(base-h))/h])],RV_P,base-h,RV_CW,h,k,{w:q?6:9,c:col});
        pts.forEach((z,i)=>p.rect(z[0]-9,z[1]-9,18,18,col,p.at(.7+q*.3+i*.1,.3)));
        const idx=s.by.length-pts.length;pts.forEach((z,i)=>{if(i===0||i===pts.length-1||(!q&&i%3===0&&i<pts.length-2))p.text(s.by[idx+i].e,z[0],z[1]-22,{size:28,w:700,align:'center',k:p.at(.8+i*.1)});});});
      ys.forEach((o,i)=>p.text(yy(o),RV_P+(i+.5)*w,base+48,{size:28,w:600,a:.7,align:'center'}));
      let x=RV_P;r.edd.forEach(s=>{const g=s.word==='ride'?'Ride':'Run';p.rect(x,1246,22,22,RV_SPORT[g]);x+=32+p.text(s.word==='ride'?'Riding':'Running',x+32,1266,{size:30,w:500})+30;});
    }});}

  // One name, once, is not company worth a card.
  if(r.people.length&&r.people[0].n>1&&r.social>=3)add(rvPeopleCard(r));

  if(r.gear.length>2){const list=r.gear.slice(0,9).sort((a,b)=>a.from.localeCompare(b.from)),t=d=>(Date.parse(d)-Date.parse(r.from+'-01-01'))/(Date.parse(String(+r.to+1)+'-01-01')-Date.parse(r.from+'-01-01')),shoes=/running|walking/.test(r.only),bikes=/^riding/.test(r.only);
    add({key:'gear',kicker:'Gear',bg:RV_PAPER,ink:RV_INK,alt:`${r.gear.length} bikes and pairs of shoes. Most used: ${gearLabel(r.gear[0].name)}, ${rvInt(rvDist(r.gear[0].mi))} ${rvDistUnit()}.`,draw(p){
      const f=p.fig(String(r.gear.length),RV_P-6,300,{size:210,k:p.raw(.1,.8)});p.text(shoes?'pairs of shoes':bikes?'bikes':'bikes and pairs of shoes',RV_P+f.w+20,240,{size:46,w:600,max:RV_CW-f.w-20,k:p.at(.4)});p.text(`the ${list.length} that did the most`,RV_P+f.w+20,294,{size:34,a:.7,k:p.at(.5)});
      const step=Math.min(120,870/list.length),top=r.gear[0].mi;
      list.forEach((q,i)=>{const y=370+i*step,k=p.at(.6+i*.1,.9),a=RV_P+t(q.from)*RV_CW,b=RV_P+t(q.to)*RV_CW,g=Object.entries(q.types).sort((u,v)=>v[1]-u[1])[0][0],hot=q.mi===top;
        p.text(gearLabel(q.name),RV_P,y+32,{size:30,w:hot?700:600,max:RV_CW-260,k});p.text(`${rvInt(rvDist(q.mi))} ${rvDistUnit()}`,RV_W-RV_P,y+32,{size:30,w:hot?700:500,align:'right',k});
        p.rect(RV_P,y+52,RV_CW,3,'#dcdce0');p.rect(a,y+45,Math.max(8,(b-a)*k),17,RV_SPORT[g]);});
      p.text(r.from,RV_P,1286,{size:28,w:600,a:.7});p.text(r.to,RV_W-RV_P,1286,{size:28,w:600,a:.7,align:'right'});
    }});}

  {const g=ys.map(o=>(env.ground&&env.ground[o.y])||{total:0,fresh:0,mi:0}),sum=g.reduce((s,o)=>s+o.mi,0),line=g.reduce((s,o)=>s+o.total,0);
  if(line>200&&sum>=10)add({key:'ground',kicker:'New ground',bg:RV_SPORT.Swim,ink:RV_INK,alt:`${rvInt(rvDist(sum))} ${rvDistUnit()} on ground you had never covered before.`,draw(p){
    p.fig(rvInt(rvDist(sum)),RV_P-8,370,{size:270,max:RV_CW+10,k:p.raw(.1,1)});p.lines(`${rvDistUnit()} on ground you had never been over before`,RV_P,458,{size:46,w:600,max:RV_CW,lines:2,k:p.at(.6)});
    const bi=columns(p,g.map(o=>rvDist(o.mi)),{base:1150,h:450,c:RV_INK,hot:'#ffffff'});p.text(`Most of it in ${ys[bi].y}`,RV_P,1262,{size:36,w:600,max:RV_CW,k:p.at(1.8)});
  }});}

  add(rvBodyCard(r));

  add({key:'finale',kicker:'The whole story',bg:RV_INK,alt:`${r.from} to ${r.to}: ${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours, ${rvInt(rvElv(r.ft))} ${rvElvUnit()}, ${rvInt(r.n)} activities.`,draw(p){
    p.fig(`${r.from}–${r.to.slice(2)}`,RV_P-10,360,{size:270,max:RV_CW+16,k:p.raw(.1,1)});p.lines(r.headline,RV_P,450,{size:46,w:600,max:RV_CW,lines:2,lh:56,k:p.at(.6)});
    // The years as one bar, each as wide as the hours in it.
    let x=RV_P;const k=p.at(.6,1.4);used.forEach((o,i)=>{const w=o.sec/r.sec*RV_CW;let y=560;const kk=p.at(.6+i*.08,.8);r.sports.forEach(s=>{const h=(o.by[s.g]||0)/o.sec*190*kk;if(h>0)p.rect(x,y,Math.max(1,w-3),h,RV_SPORT[s.g]);y+=h;});if(w>52)p.text('’'+o.y.slice(2),x,790,{size:26,w:600,a:.75,k});x+=w;});
    const cells=[[rvInt(rvDist(r.mi)),rvDistUnit()],[rvInt(r.sec/3600),'hours'],[rvInt(rvElv(r.ft)),rvElvUnit()+' climbed'],[rvInt(r.n),'activities'],[rvInt(r.activeDays),'active days'],r.streak?[rvInt(r.streak.len),'days in a row']:[String(r.used),'years']];
    cells.forEach(([v,l],i)=>{const x=RV_P+(i%2)*(RV_CW/2+10),y=905+Math.floor(i/2)*155;p.fig(v,x-3,y,{size:90,w:400,max:RV_CW/2-20,k:p.raw(.9+i*.1,.8)});p.text(l,x,y+50,{size:32,w:500,a:.8,k:p.at(1+i*.1)});});
  }});
  return cards;
}
// One sport: a headline about the biggest of anything has to say of what.
function rvOnlyHead(r){if(r.only)r.headline=r.headline.replace(/^(Your biggest (?:year|\d+ days|twelve months)) yet$/,`$1 of ${r.only} yet`).replace(/^(One of your three biggest years)$/,`$1 of ${r.only}`);}
async function rvPrepare(year,type){
  // Place names are looked up as the page loads and kept on the device; the card uses what is there.
  let held='{}';try{held=localStorage.getItem(LOC_GEO_CACHE)||'{}';}catch(e){}
  const key=[year,type,unit,held.length,ALL_DATA.length,ALL_DATA[0]&&ALL_DATA[0].id,ZWIFT_DATA.length,hasAdminKey()&&HEALTH?HEALTH.updatedAt:'',todayISO()].join('|');
  if(_rvHeld.has(key))return _rvHeld.get(key);
  const acts=type==='All'?ALL_DATA:ALL_DATA.filter(a=>mapFilterMatches(a,type));
  const days=type==='All'&&hasAdminKey()&&HEALTH?HEALTH.days:null,all=year==='All';
  const r=all?careerReview(acts,{unit,days}):yearReview(acts,year,{unit,routes:type==='All'||type==='Virtual'||type==='Ride'?ZWIFT_DATA:[],days});
  if(!r)return null;
  // One sport picked in the header: every card has to say so, because a picture leaves
  // the page and takes no filter with it.
  r.type=type;r.only=type==='All'?'':(RV_NAME[type]||type).toLowerCase();
  // Strava's own heart rates only: one filled in from Garmin is health data, and this card is a picture.
  r.pace=type==='All'||type==='Run'?sameHeartRate(acts.filter(a=>!a._hrFill),'run',true):null;
  if(all){
    const x=r.mi/EQUATOR_MI,times=['','once','twice','three times','four times','five times'][Math.floor(x)];
    r.headline=`${r.used} years${r.only?` of ${r.only}`:''}${x>=1?`, ${times||Math.floor(x)+' times'} round the world`:r.only?'':' of it'}`;
    // Every route ever is the one slow sum here, so the page gets a breath before each sport.
    let loop=null;for(const g of ['Run','Ride','Walk']){await new Promise(ok=>setTimeout(ok,0));const l=reviewLoop(acts,[g]);if(l&&(!loop||l.n>loop.n))loop=l;}
    r.loop=loop;r.pile=await rvPiled(acts.filter(a=>(a.polylines||[]).length).sort((a,b)=>a.date.localeCompare(b.date)));await rvFonts();
    const made={r,cards:rvAllCards(r,{ground:rvGroundYears(acts),pace:r.pace,places:rvPlaces(held)})};
    _rvHeld.set(key,made);return made;
  }
  rvOnlyHead(r);
  r.lines=acts.filter(a=>a.date>=r.from&&a.date<=r.to&&(a.polylines||[]).length).sort((a,b)=>a.date.localeCompare(b.date));
  r.pile=await rvPiled(r.lines);
  const [photo]=await Promise.all([rvPhoto(r.gear[0]&&r.gear[0].name),rvFonts()]);
  const made={r,cards:rvCards(r,{ground:rvGround(acts,r),photo,pace:r.pace,places:rvPlaces(held)})};
  if(_rvHeld.size>6)_rvHeld.clear();
  _rvHeld.set(key,made);return made;
}
function rvFonts(){
  if(!document.fonts||!document.fonts.load)return Promise.resolve();
  const want=['400 40px Sora','500 40px Sora',"500 40px 'Plus Jakarta Sans'","600 40px 'Plus Jakarta Sans'","700 40px 'Plus Jakarta Sans'"];
  return Promise.race([Promise.all(want.map(f=>document.fonts.load(f,'0123 Year').catch(()=>null))),new Promise(ok=>setTimeout(ok,2500))]);
}
function rvPaint(cv,made,i,t,fmt){
  const H=RV_FMT[fmt],c=cv.getContext('2d'),s=cv.width/RV_W;
  c.setTransform(s,0,0,s,0,0);rvDraw(c,made.cards[i],t,fmt,made.r);return H;
}

/* ── SAVING ──
 * One picture is a picture. All of them are one zip on a computer, where seventeen separate
 * downloads means a permission prompt and a mess, and the share sheet on a phone, which is
 * the only way into its photos and where Instagram is.
 * Garmin's card is refused here as well as having no button, so no route to a picture of
 * health data exists. */
const rvStill=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const rvShared=made=>made.cards.map((c,i)=>c.priv?-1:i).filter(i=>i>=0);
function rvBlob(made,i,fmt){
  if(made.cards[i].priv)return Promise.reject(new Error('That card is private.'));
  const cv=document.createElement('canvas');cv.width=RV_W;cv.height=RV_FMT[fmt];rvPaint(cv,made,i,RV_DONE,fmt);
  return new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(new Error('The picture could not be made.')),'image/png'));
}
async function rvFile(made,i,fmt){return new File([await rvBlob(made,i,fmt)],`${rvFileName(made.r)}-${String(i+1).padStart(2,'0')}-${made.cards[i].key}-${fmt}.png`,{type:'image/png'});}
const rvCanShare=files=>{try{return matchMedia('(pointer:coarse)').matches&&!!navigator.canShare&&navigator.canShare({files});}catch(e){return false;}};
const rvPhone=()=>rvCanShare([new File(['x'],'x.png',{type:'image/png'})]);
function rvDownload(f){const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
async function rvZip(name,files){
  const list=[];for(const f of files)list.push({name:f.path||f.name,data:new Uint8Array(await f.arrayBuffer())});
  return new File(zipParts(list),name,{type:'application/zip'});
}
/* One job at a time. Its words are written to whichever button carries its key, because the
 * tab can be drawn again underneath it; pressing that button while it works stops it.
 * `ready` is what a share left waiting: a phone lets a page open the share sheet only just
 * after a tap, and seventeen pictures take longer than that. */
let _rvJob=null;
/* What the routes were made from. Anything else picked since, and the file is not the one the
 * button now offers: one still waiting is let go, and one being made is stopped. */
const rvPicked=key=>/^pile|^play\|video/.test(key)?[/video/.test(key)?_rvSpeed:'',_rvBySport,_rvFmt,activeYear,activeType].join('|'):'';
function rvJobSay(){
  if(_rvJob&&_rvJob.ready&&!_rvJob.over&&_rvJob.of!==rvPicked(_rvJob.key))_rvJob=null;
  const j=_rvJob;document.querySelectorAll('[data-rv-job]').forEach(b=>{
    const on=!!j&&b.dataset.rvJob===j.key,t=b.querySelector('b')||b;
    if(on){if(b.dataset.was==null)b.dataset.was=t.textContent;t.textContent=j.say;}
    else if(b.dataset.was!=null){t.textContent=b.dataset.was;delete b.dataset.was;}
    b.classList.toggle('busy',on&&!j.ready);});
}
function rvJobEnd(j,say,ms){j.say=say;j.over=true;rvJobSay();setTimeout(()=>{if(_rvJob===j){_rvJob=null;rvJobSay();}},ms||1800);}
async function rvJob(key,make,zip){
  let j=_rvJob;
  if(j&&!j.over){
    if(j.key!==key)return;
    if(j.ready)return rvHand(j);
    j.stop=true;return rvJobEnd(j,'Stopped');
  }
  j=_rvJob={key,say:'Starting…',of:rvPicked(key)};rvJobSay();const u=unit,speed=_rvSpeed;
  const tell=s=>{if(!j.stop&&unit!==u){j.stop=true;rvJobEnd(j,'Stopped: the units changed',2600);}if(!j.stop&&rvPicked(key)!==j.of){j.stop=true;rvJobEnd(j,`Stopped: the ${_rvSpeed!==speed?'speed':'choice'} changed`,2600);}if(j.stop)throw new Error('stopped');j.say=s;rvJobSay();};
  try{
    let files=await make(tell);if(j.stop)return;
    if(zip&&files.length>1){tell('Packing them up…');files=[await rvZip(zip,files)];if(j.stop)return;}
    j.files=files;j.at=0;
    // Chrome on Android takes ten files at a time and refuses the lot past that.
    j.size=/Android/.test(navigator.userAgent)?10:files.length;
    await rvHand(j);
  }catch(e){if(j.stop)return;console.error('Could not save the pictures:',e);rvJobEnd(j,'Could not save',2600);}
}
async function rvHand(j){
  const some=j.files.slice(j.at,j.at+j.size),left=()=>j.files.length-j.at;
  if(!rvCanShare(some)){for(const f of j.files.slice(j.at)){rvDownload(f);if(left()>1)await new Promise(ok=>setTimeout(ok,260));}return rvJobEnd(j,'Saved');}
  const wait=()=>{const n=Math.min(j.size,left());j.ready=true;j.say=j.files[0].type==='application/zip'?'Ready: tap to save it':`Ready: tap to save ${n===j.files.length?n===1?'it':`all ${n}`:`${j.at+1} to ${j.at+n}`}`;rvJobSay();};
  try{await navigator.share({files:some});j.at+=some.length;j.tried=false;if(left()>0)return wait();rvJobEnd(j,'Saved');}
  catch(e){
    if(e.name==='AbortError'){_rvJob=null;return rvJobSay();}
    // The first refusal is the tap having gone stale. A second, straight after a new tap, is
    // the phone objecting to how many there are.
    if(e.name==='NotAllowedError'&&!j.tried){j.tried=true;return wait();}
    if(some.length>10){j.size=10;return wait();}
    for(const f of j.files.slice(j.at)){rvDownload(f);await new Promise(ok=>setTimeout(ok,260));}
    rvJobEnd(j,'Saved');
  }
}
// The pictures of one stretch, counted aloud; a new device names its places first.
async function rvMake(tell,year,type,fmt,said){
  let made=await rvPrepare(year,type);if(!made)return[];
  const ask=rvUnnamed(made.r);
  if(ask.length){await namePlaces(ask,left=>tell(`${said||''}Naming ${rvPlural(left,'place','places')}…`));made=await rvPrepare(year,type);}
  const idx=rvShared(made),out=[];
  for(const i of idx){tell(said?`${said}${out.length+1} of ${idx.length}`:`Making ${out.length+1} of ${idx.length}…`);out.push(await rvFile(made,i,fmt));}
  return out;
}
/* The routes card as a film, frame by frame rather than recorded as it plays, so a slow phone
 * makes the same one. It is an MP4 because Instagram takes no GIFs, and a GIF of this would be
 * many times the size in 256 colours. */
const rvFilms=()=>typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined';
async function rvVideo(made,i,fmt,tell,fps){
  const card=made.cards[i],one={r:made.r,cards:[card]};if(card.priv||!card.video)throw new Error('That card is not a video.');
  fps=fps||30;const speed=_rvSpeed,w=RV_W,h=RV_FMT[fmt],n=Math.round(rvLong(card)*fps),frames=[];let how=null,seen=null,bad=null;
  for(const codec of ['avc1.640028','avc1.4d0028','avc1.42e028']){
    const want={codec,width:w,height:h,bitrate:12e6,framerate:fps,avc:{format:'avc'}},ok=await VideoEncoder.isConfigSupported(want).catch(()=>null);
    if(ok&&ok.supported){how=want;break;}}
  if(!how)throw new Error('This browser cannot make an MP4.');
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;
  const enc=new VideoEncoder({error:e=>{bad=e;},output:(f,about)=>{
    if(about&&about.decoderConfig&&about.decoderConfig.description)seen=about.decoderConfig;
    const data=new Uint8Array(f.byteLength);f.copyTo(data);frames.push({data,key:f.type==='key',at:Math.round(f.timestamp*fps/1e6)});}});
  try{
    enc.configure(how);
    for(let k=0;k<n;k++){
      if(bad)throw bad;
      if(k%5===0){tell(`Making it: ${Math.round(k/n*100)}%`);await pause(0);}
      rvPaint(cv,one,0,k===n-1?RV_DONE:k/fps*speed,fmt);
      const f=new VideoFrame(cv,{timestamp:Math.round(k*1e6/fps),duration:Math.round(1e6/fps)});enc.encode(f,{keyFrame:k%(fps*2)===0});f.close();
      while(enc.encodeQueueSize>4&&!bad)await pause(4);
    }
    await enc.flush();if(bad)throw bad;
  }finally{if(enc.state!=='closed')enc.close();}
  const d=seen.description,avcC=new Uint8Array(ArrayBuffer.isView(d)?d.buffer:d,ArrayBuffer.isView(d)?d.byteOffset:0,d.byteLength);
  return new File(mp4Parts(frames,{w,h,fps,avcC,color:seen.colorSpace}),`${rvFileName(made.r)}-routes${_rvBySport&&!made.r.only?'-by-sport':''}${speed===1?'':`-${speed}x`}-${fmt}.mp4`,{type:'video/mp4'});
}
const rvOne=(made,i,fmt)=>rvJob(`one|${i}`,async()=>[await rvFile(made,i,fmt)]);

/* ── SPEED ──
 * How fast the story and the routes play, and the video of them that is saved. Kept on the
 * device. With motion turned off nothing plays, but there may still be a video to make. */
const RV_SPEEDS=[.5,1,1.5];
let _rvSpeed=1;try{const v=+localStorage.getItem('fitness_story_speed');if(RV_SPEEDS.includes(v))_rvSpeed=v;}catch(e){}
const rvPaced=()=>!rvStill()||rvFilms();
// The drawing takes as long as the speed says. The finished picture is held for the same time at any.
const rvLong=card=>card.run/_rvSpeed+2.6;
const rvSpeeds=cls=>RV_SPEEDS.map(v=>`<button type="button" class="${cls}${v===_rvSpeed?' active':''}" data-rv-speed="${v}" aria-pressed="${v===_rvSpeed}">${v}×</button>`).join('');
function rvSetSpeed(v){
  _rvSpeed=v;try{localStorage.setItem('fitness_story_speed',v);}catch(e){}
  document.querySelectorAll('[data-rv-speed]').forEach(b=>{const on=+b.dataset.rvSpeed===v;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
  const made=(document.getElementById('tab-review')||{})._made,i=made?rvPileAt(made):-1;
  if(i>=0)document.querySelectorAll('[data-rv-long]').forEach(x=>{x.textContent=Math.round(rvLong(made.cards[i]));});
  rvJobSay();
}

/* ── THE STORY ── */
let _rvPlay=null;
function rvOpen(made,from){
  rvClose();
  const el=document.createElement('div');el.className='rv-play';el.id='rvPlay';el.tabIndex=-1;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',`${rvName(made.r)} in review`);
  el.innerHTML=`<div class="rv-stage"><canvas class="rv-canvas" width="1080" height="1920" aria-hidden="true"></canvas>
    <div class="rv-segs" aria-hidden="true">${made.cards.map(()=>'<i><b></b></i>').join('')}</div>
    <div class="rv-sr" role="status" aria-live="polite"></div>
    ${!rvPaced()?'':`<div class="rv-speed" role="group" aria-label="Speed">${rvSpeeds('')}</div>`}
    <button type="button" class="rv-x" aria-label="Close"><span class="ms">close</span></button>
    <div class="rv-bar"><button type="button" class="rv-btn" data-rv="prev" aria-label="Previous"><span class="ms">chevron_left</span></button>
      <button type="button" class="rv-btn" data-rv="pause" aria-label="Pause"><span class="ms">pause</span></button>
      <button type="button" class="rv-btn" data-rv="next" aria-label="Next"><span class="ms">chevron_right</span></button><span class="rv-gap"></span>
      <button type="button" class="rv-btn" data-rv="story" data-rv-job="play|story">Save story</button><button type="button" class="rv-btn" data-rv="post" data-rv-job="play|post">Save post</button><button type="button" class="rv-btn" data-rv="video" data-rv-job="play|video">Save video</button></div></div>`;
  document.body.appendChild(el);document.body.style.overflow='hidden';
  const s=_rvPlay={el,made,i:0,t:0,last:0,paused:rvStill(),held:false,raf:0,cv:el.querySelector('canvas')};
  const fit=()=>{const box=el.querySelector('.rv-stage'),k=Math.min(2,window.devicePixelRatio||1),w=Math.round(Math.min(RV_W,box.clientWidth*k));if(s.cv.width!==w){s.cv.width=w;s.cv.height=Math.round(w*16/9);}paint();};
  const paint=()=>rvPaint(s.cv,made,s.i,rvStill()?RV_DONE:s.t,'story');
  const marks=()=>{el.querySelectorAll('.rv-segs b').forEach((b,j)=>{b.style.transform=`scaleX(${j<s.i?1:j>s.i?0:rvStill()?1:rvClamp(s.t/rvSec(made.cards[s.i]))})`;});};
  const pauseIcon=()=>{const b=el.querySelector('[data-rv="pause"]');b.setAttribute('aria-label',s.paused?'Play':'Pause');b.firstElementChild.textContent=s.paused?'play_arrow':'pause';};
  const go=i=>{
    if(i>=made.cards.length){s.i=made.cards.length-1;s.t=rvSec(made.cards[s.i]);s.paused=true;pauseIcon();paint();marks();return;}
    s.i=Math.max(0,i);s.t=0;const c=made.cards[s.i];el.style.background=c.bg;el.dataset.ink=(c.ink||onFill(c.bg))===RV_INK?'dark':'light';
    el.querySelector('.rv-sr').textContent=`${s.i+1} of ${made.cards.length}. ${c.alt}`;
    const film=!!c.video&&rvFilms();el.querySelectorAll('[data-rv-job]').forEach(b=>{b.hidden=!!c.priv||(b.dataset.rv==='video'?!film:b.dataset.rv==='post'&&film);});paint();marks();
  };
  const step=now=>{
    if(_rvPlay!==s)return;const dt=(s.last?Math.min(.1,(now-s.last)/1000):0)*_rvSpeed;s.last=now;
    if(!s.paused&&!s.held&&!document.hidden){s.t+=dt;const c=made.cards[s.i];if(s.t>=rvSec(c)&&s.i<made.cards.length-1)go(s.i+1);else{if(s.t-dt<rvRun(c))paint();marks();}}
    s.raf=requestAnimationFrame(step);
  };
  Object.assign(s,{go,fit,toggle:()=>{s.paused=!s.paused;pauseIcon();}});
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b){if(s.swallow){s.swallow=false;return;}const q=s.cv.getBoundingClientRect();go(e.clientX<q.left+q.width*.33?s.i-1:s.i+1);return;}
    if(b.classList.contains('rv-x'))return rvClose();
    if(b.dataset.rvSpeed)return rvSetSpeed(+b.dataset.rvSpeed);
    const what=b.dataset.rv;if(what==='prev')go(s.i-1);else if(what==='next')go(s.i+1);else if(what==='pause')s.toggle();
    else if(what==='video'){if(!s.paused)s.toggle();const i=s.i;rvJob('play|video',async tell=>[await rvVideo(made,i,'story',tell)]);}
    else if(what==='story'||what==='post'){if(!s.paused)s.toggle();const i=s.i;rvJob(`play|${what}`,async()=>[await rvFile(made,i,what)]);}
  });
  // Hold to read, as every story works; a hold is not then a tap. Pull down to leave.
  let down=0,y0=0;
  s.cv.addEventListener('pointerdown',e=>{down=performance.now();y0=e.clientY;s.held=true;});
  const up=e=>{if(!s.held)return;s.held=false;s.swallow=performance.now()-down>350;if(e.clientY-y0>90&&e.pointerType!=='mouse'){s.swallow=true;rvClose();}};
  s.cv.addEventListener('pointerup',up);s.cv.addEventListener('pointercancel',()=>{s.held=false;});s.cv.addEventListener('pointerleave',()=>{s.held=false;});
  s.key=e=>{
    if(e.key==='Escape'){e.preventDefault();rvClose();}
    else if(e.key==='ArrowRight'){e.preventDefault();go(s.i+1);}
    else if(e.key==='ArrowLeft'){e.preventDefault();go(s.i-1);}
    else if(e.key===' '&&!e.target.closest('button')){e.preventDefault();s.toggle();}
  };
  document.addEventListener('keydown',s.key,true);window.addEventListener('resize',fit);
  trapFocus('rvPlay');pauseIcon();go(from||0);fit();s.raf=requestAnimationFrame(step);
}
function rvClose(){
  const s=_rvPlay;if(!s)return;_rvPlay=null;cancelAnimationFrame(s.raf);
  document.removeEventListener('keydown',s.key,true);window.removeEventListener('resize',s.fit);
  document.body.style.overflow='';releaseFocus();
  s.el.classList.add('closing');setTimeout(()=>s.el.remove(),rvStill()?0:180);
}

/* ── THE TAB ── */
let _rvFmt='post',_rvTabKey='',_rvAsk=0;
function rvYear(){
  // Whatever the header says: a year, or the last 30 days, 90 days or 12 months.
  if(isYearScope(activeYear)||isRollingScope(activeYear))return activeYear;
  // The header on All time is every year at once, unless there has only been one.
  if(activeYear==='All'&&reviewYears(ALL_DATA).length>1)return 'All';
  // January looks back; the rest of the year looks at itself.
  const y=reviewYears(ALL_DATA),t=todayISO(),want=t.slice(5,7)==='01'?String(+t.slice(0,4)-1):t.slice(0,4);
  return y.includes(want)?want:y[0];
}
async function rvRenderTab(){
  const el=document.getElementById('tab-review');if(!el)return;
  const year=rvYear(),ask=++_rvAsk;
  const years=reviewYears(ALL_DATA),peak={};years.forEach(y=>{peak[y]=0;});
  ALL_DATA.forEach(a=>{if(activeType==='All'||mapFilterMatches(a))peak[a.date.slice(0,4)]+=a.mt||0;});
  const top=Math.max(...Object.values(peak),1);
  const every=years.length>1?`<button type="button" class="rv-year rv-every${year==='All'?' active':''}" aria-pressed="${year==='All'}" onclick="setYear('All')"><i>${years.slice().reverse().map(y=>`<b style="height:${Math.max(4,Math.round(peak[y]/top*100))}%"></b>`).join('')}</i>All years</button>`:'';
  const shelf=`<div class="rv-shelf" role="group" aria-label="Pick a year">${every}${years.map(y=>`<button type="button" class="rv-year${y===year?' active':''}" aria-pressed="${y===year}" onclick="setYear('${y}')"><i><b style="height:${Math.max(3,Math.round(peak[y]/top*100))}%"></b></i>${y}</button>`).join('')}</div>`;
  // Every route ever takes a moment to compare, and a tap has to be seen to have worked.
  const slow=setTimeout(()=>{if(ask===_rvAsk&&activeTab==='review'){el._made=null;el.innerHTML=shelf+`<div class="rv-wait" role="status">Putting ${year==='All'?'the years':isYearScope(year)?'the year':'it'} together…</div>`;}},220);
  let made;try{made=await rvPrepare(year,activeType);}finally{clearTimeout(slow);}
  // Another year may have been picked while this one was being made.
  if(activeTab!=='review'||ask!==_rvAsk)return;
  if(!made){el.innerHTML=shelf+`<div class="mex-empty">${year==='All'?'There is only one year of this so far. Pick it above.':`Nothing logged ${periodPhrase(year)} for this filter.`}</div>`;return;}
  const {r,cards}=made,name=rvName(r),shared=rvShared(made);
  el.innerHTML=shelf+`<div class="rv-hero"><button type="button" class="rv-poster" data-rv-open="0" aria-label="Play ${name} in review"><canvas width="540" height="675" data-rv-card="0"></canvas><span class="rv-go"><span class="ms">play_arrow</span></span></button>
    <div class="rv-side"><div class="stat-label">${r.only?`${r.only[0].toUpperCase()+r.only.slice(1)}, `:''}${r.all?`${r.from} to ${r.to}`:r.roll?rvDates(r):r.partial?`${r.year} so far`:`${r.year} in review`}</div><h2 class="rv-head">${escapeHtml(r.headline)}</h2>
    <p class="rv-p">${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours and ${rvInt(rvElv(r.ft))} ${rvElvUnit()} of climbing over ${rvPlural(r.n,'activity','activities')}, ${r.all?`from ${rvDay(r.first.date,true)} to now, `:''}told in ${cards.length} cards.${r.partial&&!r.all?` ${rvPlural(r.daysLeft,'day','days')} left, so the figures will move until 31 December.`:''}</p>
    <div class="rv-acts"><button type="button" class="rv-main" data-rv-open="0">Play ${name}</button></div>
    <div class="rv-save"><div class="stat-label">Pictures for Instagram</div>
      <div class="chart-ctl rv-fmt" role="group" aria-label="Picture size"><button type="button" class="chart-ctl-btn${_rvFmt==='story'?' active':''}" data-rv-fmt="story" aria-pressed="${_rvFmt==='story'}">Story 9:16</button><button type="button" class="chart-ctl-btn${_rvFmt==='post'?' active':''}" data-rv-fmt="post" aria-pressed="${_rvFmt==='post'}">Post 4:5</button></div>
      <div class="rv-gets">${rvGets(r,shared.length)}</div></div></div></div>${rvPileHtml(made)}
    <div class="rv-grid" data-fmt="${_rvFmt}">${cards.map((c,i)=>c.video?'':`<figure class="rv-card"><button type="button" class="rv-thumb" data-rv-open="${i}" aria-label="${escapeAttr(c.alt)}"><canvas data-rv-card="${i}"></canvas></button><figcaption><span>${escapeHtml(c.priv?'Your body':c.kicker)}</span>${c.priv?'<em>Private</em>':`<button type="button" data-rv-one="${i}" data-rv-job="one|${i}">Save</button>`}</figcaption></figure>`).join('')}</div>`+(r.all?rvYearsHtml(r):'');
  el._made=made;el._years={};
  const key=year+activeType+unit,arrive=_rvTabKey!==key&&!rvStill();_rvTabKey=key;
  rvThumbs(el,made,arrive);rvJobSay();
  // Dates stand in for places without a name yet; when the names come, the cards are drawn again.
  const need=rvUnnamed(r);
  if(need.length&&el._asked!==key){el._asked=key;namePlaces(need).then(()=>{if(activeTab==='review'&&el._made===made&&rvUnnamed(r).length<need.length)rvRenderTab();});}
}
/* The routes have a place of their own above the other cards: they are the one that is worth
 * having as a film, and the one with a choice to make. */
const rvPileAt=made=>made.cards.findIndex(c=>c.video);
function rvPileHtml(made){
  const i=rvPileAt(made),r=made.r;if(i<0)return'';
  const sizes=_rvFmt==='story'?'Story, 9:16':'Post, 4:5',pick=(on,v,t)=>`<button type="button" class="chart-ctl-btn${on?' active':''}" data-rv-by="${v}" aria-pressed="${on}">${t}</button>`;
  const get=(kind,icon,t,d)=>`<button type="button" class="rv-get" data-rv-pile="${kind}" data-rv-job="pile|${kind}"><span class="ms" aria-hidden="true">${icon}</span><span><b>${t}</b><small>${d}</small></span></button>`;
  return `<section class="rv-pile" aria-labelledby="rvPileT"><button type="button" class="rv-thumb" data-rv-open="${i}" aria-label="${escapeAttr('Play: '+made.cards[i].alt)}"><canvas data-rv-card="${i}"></canvas></button>
    <div><h3 class="rv-head" id="rvPileT">Every route, one on top of the other</h3>
    <p class="rv-p">Each one is turned to the same size, north up, and drawn in the order you did them. Nothing in it says where they are.</p>
    <div class="rv-pile-ctl">${r.only||new Set(r.pile.map(o=>o.g)).size<2?'':`<div class="chart-ctl" role="group" aria-label="Colour of the routes">${pick(!_rvBySport,'0','One colour')}${pick(_rvBySport,'1','By sport')}</div>`}${!rvPaced()?'':`<div class="chart-ctl" role="group" aria-label="Speed">${rvSpeeds('chart-ctl-btn')}</div>`}</div>
    <div class="rv-gets">${rvFilms()?get('video','movie','Save the video',`<span data-rv-size>${sizes}</span>, <span data-rv-long>${Math.round(rvLong(made.cards[i]))}</span> seconds`):''}${get('picture','image','Save the picture',`<span data-rv-size>${sizes}</span>`)}</div></div></section>`;
}
function rvPileBy(tab,on){
  _rvBySport=on;try{localStorage.setItem('fitness_routes_sport',on?'1':'0');}catch(e){}
  new Set([..._rvHeld.values(),tab._made]).forEach(m=>{const i=rvPileAt(m);if(i>=0)m.cards[i]=rvPileCard(m.r);});
  tab.querySelectorAll('[data-rv-by]').forEach(b=>{const x=(b.dataset.rvBy==='1')===on;b.classList.toggle('active',x);b.setAttribute('aria-pressed',x);});
  const cv=tab.querySelector('.rv-pile canvas'),i=+cv.dataset.rvCard;cv.parentElement.setAttribute('aria-label','Play: '+tab._made.cards[i].alt);
  rvShow(cv,tab,tab._made,!rvStill());rvJobSay();
}
/* Everything the header has picked, in one go. On a phone the first is its photos and the
 * second a zip; a computer only has use for the zip. */
function rvGets(r,n){
  const phone=rvPhone(),get=(job,icon,t,d)=>`<button type="button" class="rv-get" data-rv-get="${job}" data-rv-job="${job}"><span class="ms" aria-hidden="true">${icon}</span><span><b>${t}</b><small>${d}</small></span></button>`;
  const what=r.all?'The all-years cards':`Every card of ${r.roll?`the last ${rvBig(r)}`:r.year}`,ys=r.all?r.years.filter(o=>o.n).length:0;
  return (phone?get('photos','photo_library',`Save all ${n} to your photos`,what)+get('zip','folder_zip',`Download all ${n} as one file`,'A zip, for a computer or to send on')
    :get('zip','download',`Download all ${n}`,`${what}, in one zip`))
    +(ys?get('every','folder_zip',`Download every year as well`,`${ys+1} folders: these ${n}, then each year’s own cards`):'');
}
function rvGet(job){
  const tab=document.getElementById('tab-review'),made=tab._made,year=made.r.all?'All':made.r.year,type=made.r.type,fmt=_rvFmt,only=made.r.only?'-'+made.r.only.replace(/ /g,'-'):'';
  if(job!=='every')return rvJob(job,tell=>rvMake(tell,year,type,fmt),job==='zip'?`${rvFileName(made.r)}${only}-${fmt}.zip`:'');
  const ys=made.r.years.filter(o=>o.n).map(o=>o.y);
  return rvJob(job,async tell=>{
    const out=[];let k=0;
    for(const y of ['All',...ys]){k++;const list=await rvMake(tell,y,type,fmt,`${y==='All'?'All years':y}: `);
      list.forEach(f=>{f.path=`${y==='All'?'all-years':y}/${f.name}`;out.push(f);});}
    return out;
  },`every-year${only}-${fmt}.zip`);
}
/* One picture a year, oldest first: the last card of each, which is the whole of it on one
 * page. Fourteen fit in a single Instagram post, which takes twenty. */
function rvYearsHtml(r){
  const ys=r.years.filter(o=>o.n);
  return `<div class="rv-each"><div><div class="stat-label">One picture a year</div><p class="rv-p">The last card of each, oldest first.${ys.length<=20?' They fit in one Instagram post, which takes twenty.':''}</p></div><button type="button" class="rv-all" data-rv-years="1" data-rv-job="years">${rvPhone()?'Save':'Download'} all ${ys.length}</button></div>
    <div class="rv-grid rv-grid-years" data-fmt="${_rvFmt}">${ys.map(o=>`<figure class="rv-card"><button type="button" class="rv-thumb" data-rv-goto="${o.y}" aria-label="Open ${o.y}: ${rvInt(rvDist(o.mi))} ${rvDistUnit()}, ${rvInt(o.sec/3600)} hours"><canvas data-rv-year="${o.y}"></canvas></button><figcaption><span>${o.y}</span><button type="button" data-rv-yearsave="${o.y}" data-rv-job="year|${o.y}">Save</button></figcaption></figure>`).join('')}</div>`;
}
// Only the closing card, so none of the slower sums behind the others.
function rvFinale(tab,y){
  if(tab._years[y])return tab._years[y];
  const {only,type}=tab._made.r,r=yearReview(type==='All'?ALL_DATA:ALL_DATA.filter(a=>mapFilterMatches(a,type)),y,{unit});r.only=only;rvOnlyHead(r);
  return tab._years[y]={r,cards:[rvFinaleCard(r)]};
}
let _rvIo=null;
// Each card draws itself as it comes into view, once, and is then a still picture.
function rvShow(cv,el,made,arrive){
  if(cv.dataset.rvYear){cv.width=400;cv.height=Math.round(400*RV_FMT[_rvFmt]/RV_W);rvPaint(cv,rvFinale(el,cv.dataset.rvYear),0,RV_DONE,_rvFmt);return;}
  const i=+cv.dataset.rvCard,hero=!!cv.closest('.rv-poster'),fmt=hero?'post':_rvFmt,w=hero?540:400;cv.width=w;cv.height=Math.round(w*RV_FMT[fmt]/RV_W);
  if(!arrive){cv._run=null;rvPaint(cv,made,i,RV_DONE,fmt);return;}
  // Only the routes have a speed here. `_run` is the drawing in progress; a new one ends it.
  const card=made.cards[i],end=rvRun(card);let t=0,last=0;
  const run=cv._run=now=>{
    if(!cv.isConnected||made.cards[i]!==card||cv._run!==run)return;
    if(last)t+=(now-last)/1000*(card.video?_rvSpeed:1);last=now;
    rvPaint(cv,made,i,t>end?RV_DONE:t,fmt);if(t<=end)requestAnimationFrame(run);else cv._run=null;
  };
  requestAnimationFrame(run);
}
function rvThumbs(el,made,arrive){
  if(_rvIo)_rvIo.disconnect();
  const show=cv=>rvShow(cv,el,made,arrive),all=[...el.querySelectorAll('canvas[data-rv-card],canvas[data-rv-year]')];
  if(!('IntersectionObserver'in window)){all.forEach(show);return;}
  _rvIo=new IntersectionObserver((es,o)=>es.forEach(e=>{if(e.isIntersecting){o.unobserve(e.target);show(e.target);}}),{threshold:.05});
  all.forEach(cv=>{const fmt=cv.closest('.rv-poster')?'post':_rvFmt;cv.width=400;cv.height=Math.round(400*RV_FMT[fmt]/RV_W);_rvIo.observe(cv);});
}
document.addEventListener('click',e=>{
  const tab=e.target.closest&&e.target.closest('#tab-review');if(!tab||!tab._made)return;
  const b=e.target.closest('button');if(!b)return;const m=tab._made;
  if(b.dataset.rvOpen!=null)rvOpen(m,+b.dataset.rvOpen);
  else if(b.dataset.rvOne!=null)rvOne(m,+b.dataset.rvOne,_rvFmt);
  else if(b.dataset.rvBy!=null)rvPileBy(tab,b.dataset.rvBy==='1');
  else if(b.dataset.rvSpeed){
    rvSetSpeed(+b.dataset.rvSpeed);
    // Still drawing, it carries on at the new speed; finished, it is drawn again to show it.
    const cv=tab.querySelector('.rv-pile canvas');if(!cv._run)rvShow(cv,tab,m,!rvStill());
  }
  else if(b.dataset.rvPile){const i=rvPileAt(m),fmt=_rvFmt,film=b.dataset.rvPile==='video';rvJob('pile|'+b.dataset.rvPile,async tell=>[await(film?rvVideo(m,i,fmt,tell):rvFile(m,i,fmt))]);}
  else if(b.dataset.rvGet)rvGet(b.dataset.rvGet);
  else if(b.dataset.rvGoto)setYear(b.dataset.rvGoto);
  else if(b.dataset.rvYearsave){const y=b.dataset.rvYearsave,fmt=_rvFmt;rvJob(`year|${y}`,async()=>[await rvFile(rvFinale(tab,y),0,fmt)]);}
  else if(b.dataset.rvYears){const ys=m.r.years.filter(o=>o.n).map(o=>o.y),fmt=_rvFmt;
    rvJob('years',async tell=>{const out=[];for(const y of ys){tell(`Making ${out.length+1} of ${ys.length}…`);out.push(await rvFile(rvFinale(tab,y),0,fmt));}return out;},rvPhone()?'':`one-a-year-${fmt}.zip`);}
  else if(b.dataset.rvFmt){_rvFmt=b.dataset.rvFmt;tab.querySelectorAll('[data-rv-fmt]').forEach(x=>{const on=x.dataset.rvFmt===_rvFmt;x.classList.toggle('active',on);x.setAttribute('aria-pressed',on);});tab.querySelectorAll('.rv-grid').forEach(g=>{g.dataset.fmt=_rvFmt;});tab.querySelectorAll('[data-rv-size]').forEach(x=>{x.textContent=_rvFmt==='story'?'Story, 9:16':'Post, 4:5';});rvThumbs(tab,m,false);rvJobSay();}
});

/* ── DECEMBER AND JANUARY ──
 * The card index.html puts on the Summary (reviewNudge). It moves once and then stays
 * where it is until it is answered; nothing opens over the page by itself. */
async function rvNudge(el,kind,year){
  const made=await rvPrepare(year,'All');if(!made||!el.isConnected)return false;
  const {r}=made,near=r.reach[0],ready=kind==='ready';
  el.innerHTML=`<button type="button" class="rv-nudge-art" aria-label="Play ${r.year} in review"><canvas width="432" height="540"></canvas></button>
    <div class="rv-nudge-body"><div class="stat-label">${ready?'It’s here':'Nearly written'}</div>
      <h2 class="rv-nudge-t">${ready?`Your ${r.year} in review`:r.daysLeft?`${rvPlural(r.daysLeft,'day','days')} left of ${r.year}`:`The last day of ${r.year}`}</h2>
      <p class="rv-p">${ready?`${escapeHtml(r.headline)}. ${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.activeDays)} active days, ${made.cards.length} cards.`
        :`${near?`You are ${rvInt(near.left)} short of ${rvInt(near.goal)} ${near.unit}. `:''}Have a look at the year so far, and come back on 1 January for all of it.`}</p>
      <div class="rv-nudge-acts"><button type="button" class="rv-main" data-n="play">${ready?`Play ${r.year}`:'See it so far'}</button>
        <button type="button" class="rv-all" data-n="away">${ready?'Not now':'Remind me on 1 January'}</button></div></div>`;
  const cv=el.querySelector('canvas'),t0=performance.now();
  if(rvStill())rvPaint(cv,made,0,RV_DONE,'post');
  else{const run=now=>{if(!cv.isConnected)return;const t=(now-t0)/1000;rvPaint(cv,made,0,t>3.4?RV_DONE:t,'post');if(t<=3.4)requestAnimationFrame(run);};requestAnimationFrame(run);}
  el._play=()=>rvOpen(made,0);
  return true;
}
