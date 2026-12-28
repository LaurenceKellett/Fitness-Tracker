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
const rvShortDay=iso=>`${+iso.slice(8)} ${RV_MONTHS[+iso.slice(5,7)-1].slice(0,3)}`;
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
// `own` is the owner's own screen. A saved picture is never drawn with it, so Garmin's figures
// that sit on an ordinary card stay off anything that can be posted.
function rvDraw(ctx,card,t,fmt,r,own){
  const H=RV_FMT[fmt],ink=card.ink||onFill(card.bg);
  ctx.save();ctx.fillStyle=card.bg;ctx.fillRect(0,0,RV_W,H);ctx.translate(0,(H-RV_BOX)/2);
  const p=rvPen(ctx,t,ink,H);
  p.bleed=(H-RV_BOX)/2;p.own=!!own;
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
    if(r.race)return rvRace(p,r,so,[bi>=0&&`${bars[bi].label} was the longest month: ${rvInt(rvDist(peak))} ${rvDistUnit()}`,d]);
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
    p.text(run?'days in a row':'active days',RV_P+f.w+18,276,{size:46,w:600,max:RV_CW-f.w-18,k:p.at(.6)});p.text(run?`since ${rvDay(run.from)} ${run.from.slice(0,4)}`:`out of ${r.through}${r.partial?' so far':''}`,RV_P+f.w+18,328,{size:36,a:.65,max:RV_CW-f.w-18,k:p.at(.7)});
    // A row a month, or for a short stretch a row a week, Monday first, so the squares are worth looking at.
    const weekly=r.len<100,rows=[];r.days.forEach((v,i)=>{const d=new Date(r.from+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);
      const m=d.getUTCMonth(),dm=d.getUTCDate(),wd=(d.getUTCDay()+6)%7,key=weekly?Math.floor((i-wd)/7):d.getUTCFullYear()*12+m;
      let q=rows[rows.length-1];if(!q||q.key!==key)rows.push(q={key,l:weekly?`${dm} ${RV_MONTHS[m].slice(0,3)}`:RV_MONTHS[m].slice(0,3),at:[]});
      q.at.push([weekly?wd:dm-1,v,i]);});
    const lx=weekly?130:74,cw=(RV_CW-lx)/(weekly?7:31),ch=672/rows.length,gx=weekly?8:4,gy=weekly?8:9;
    rows.forEach((q,m)=>{const y=430+m*ch;p.text(q.l,RV_P,y+(ch-gy)/2+10,{size:28,w:600,a:.7});
      q.at.forEach(([d,v,i])=>{const k=p.at(.5+i*1.5/r.len,.4),x=RV_P+lx+d*cw;
        p.rect(x,y,cw-gx,ch-gy,'#e4e4e6',i<r.through?1:.45);if(v.g&&k>0)p.rect(x,y+(ch-gy)*(1-k),cw-gx,(ch-gy)*k,RV_SPORT[v.g]);});});
    let x=RV_P;const row=1160;r.sports.slice(0,6).forEach(s=>{p.rect(x,row-20,22,22,RV_SPORT[s.g]);x+=32+p.text(rvDayKey(s.g,r.sports.length),x+32,row,{size:28,w:500})+26;});
    if(run)p.text(r.activeDays===r.through?`Every day of ${name}${r.partial?' so far':''}`:`${r.activeDays} active days out of ${r.through}`,RV_P,1256,{size:36,w:600,max:RV_CW,k:p.at(2)});
    else if(st&&st.len>2)p.text(`Longest streak: ${st.len} days, ${rvDay(st.from)} to ${rvDay(st.to)}`,RV_P,1256,{size:36,w:600,max:RV_CW,k:p.at(2)});
    // The longest wait, where it says something: a week off is only a week off.
    const G=env.gap,Q=env.half,more=G&&G.h<72&&r.len>=90?`Never more than ${Math.ceil(G.h)} hours between one outing and the next`:Q&&Q.of>=40&&Q.n<Q.of*.35&&r.mi>=100?`Half of the ${rvDistUnit()==='km'?'distance':'miles'} came on ${Q.n} of those days`:'';
    if(more)p.text(more,RV_P,1300,{size:30,a:.75,max:RV_CW,k:p.at(2.1)});
  }});}

  // Ninety-nine per cent of one thing is not a mix, but it still has a week.
  {const mix=r.sports.length>1&&r.sports[0].share<.97,wk=r.dowAvg,top=Math.max(...wk),ti=wk.indexOf(top),a=wk.reduce((s,v)=>s+v,0),B=r.bigWeek,week=r.n>=20&&r.len>=28;
  const D=rvInADay(r);
  if(r.sec>3600&&(mix||week))add({key:'sports',kicker:'Time',bg:RV_INK,alt:`${rvInt(r.sec/3600)} hours${so}: ${r.sports.slice(0,4).map(s=>`${RV_NAME[s.g].toLowerCase()} ${Math.round(s.share*100)}%`).join(', ')}.${week?` ${rvHm(a)} a week, most of it on a ${RV_DOW[ti]}.`:''}`,draw(p){
    const f=p.fig(rvInt(r.sec/3600),RV_P-8,290,{size:190,k:p.raw(.1,1)});
    p.text('hours'+so,RV_P+f.w+18,232,{size:46,w:600,k:p.at(.6)});
    const dd=r.sec/86400;p.text(dd>=1.5&&!D?`${dd.toFixed(1)} days without stopping`:'',RV_P+f.w+18,286,{size:34,a:.75,max:RV_CW-f.w-18,k:p.at(.7)});
    if(mix)squarify(r.sports.map(s=>({...s,v:s.sec})),0,0,RV_CW,week?590:860).forEach((q,i)=>{const k=p.at(.5+i*.12,.8),x=RV_P+q.x,y=350+q.y,w=q.w-4,h=(q.h-4),fill=RV_SPORT[q.g],ink=onFill(fill);if(k<=0)return;
      p.c.save();p.c.beginPath();p.c.rect(x,y,w*k,h);p.c.clip();p.rect(x,y,w,h,fill);
      const was=r.prev&&r.prev.by&&r.prev.by[q.g]||0,df=Math.round((q.sec-was)/3600),up=`${rvInt(Math.abs(df))}h ${df>0?'up':'down'}`,note=was>=3600&&df?r.roll&&w<430?up:`${up} on ${lastYear}`:'',roomy=h>200&&w>300;
      if(w>120&&h>60){p.text(w>230?RV_NAME[q.g]:q.g,x+(w>230?22:14),y+44,{size:w>260?34:28,w:600,c:ink,max:w-24});
        if(h>116)p.fig(Math.round(q.share*100)+'%',x+20,y+h-(roomy?note?92:58:24),{size:Math.max(40,Math.min(112,w*.3,h*(roomy?.32:.42))),w:400,c:ink,max:w-40});
        if(roomy){p.text(`${rvHm(q.sec)} · ${rvPlural(q.n,'time','times')}`,x+22,y+h-(note?54:22),{size:27,c:ink,max:w-40});p.text(note,x+22,y+h-20,{size:27,c:ink,a:.85,max:w-40});}}
      p.c.restore();});
    if(!week)return;
    // The same hours by the day of the week, an average of each.
    const began=B&&(B.from<r.from?r.from:B.from),base=1186,h=mix?120:700,w=RV_CW/7;wk.forEach((v,i)=>{const k=p.at(1.1+i*.07,.7),x=RV_P+i*w,hh=top?v/top*h*k:0,hot=i===ti;p.rect(x,base-hh,w-12,Math.max(3,hh),hot?RV_PINK:'#f7f7f7',hot?1:.85);
      p.text(rvHm(v),x+(w-12)/2,base-h*(top?v/top:0)-14,{size:24,w:600,align:'center',a:hot?1:.8,max:w-8,k:p.at(1.4+i*.07)});p.text(RV_DOW[i].slice(0,3),x+(w-12)/2,base+36,{size:26,w:600,align:'center',a:hot?1:.75});});
    p.text(`${rvHm(a)} a week${B&&B.sec>a*1.1?`. The biggest: ${rvHm(B.sec)}, from ${rvDay(began,began.slice(0,4)!==r.to.slice(0,4))}`:''}`,RV_P,1284,{size:34,w:600,max:RV_CW,k:p.at(2)});
  }});
  if(rvRatesWorth(r))add(rvRatesCard(r));
  if(D)add(rvInADayCard(r,D));}

  if(r.epic){const a=r.epic,g=typeGroup(a.type),bg=RV_SPORT[g],one=({Ride:'ride',Virtual:'indoor ride',Run:'run',Walk:'walk',Swim:'swim'})[g],title=rvTitled(a)?a.name:one&&a.dist_mi>=1?`${rvShort(a.dist_mi)} ${rvDistUnit()} in one ${one}`:a.name||RV_NAME[g];
    add({key:'epic',kicker:'The big one',bg,alt:`Biggest day out: ${title}, ${rvDay(a.date)}, ${rvShort(a.dist_mi||0)} ${rvDistUnit()}.`,draw(p){
      const y=p.lines(title,RV_P,210,{size:72,w:700,max:RV_CW,lines:2,lh:82,k:p.at(.1)});
      p.text(`${RV_DOW[(new Date(a.date+'T12:00:00Z').getUTCDay()+6)%7]} ${rvDay(a.date)}`,RV_P,y+62,{size:38,w:500,a:.85,k:p.at(.35)});
      const top=y+110,h=1050-top,shape=rvShape(a,RV_CW/h),k=p.at(.5,2.4),end=shape.length&&p.route(shape,RV_P,top,RV_CW,h,k,{w:9});
      if(end)p.rect(end[0]-15,end[1]-15,30,30,bg===RV_SPORT.Run?RV_INK:RV_PINK);
      if(!shape.length){p.fig(rvHm(a.mt||0),RV_P-10,860,{size:300,max:RV_CW+14,k:p.raw(.5,1.1)});p.text('moving',RV_P,940,{size:52,w:600,k:p.at(1.1)});}
      const cells=[[rvShort(a.dist_mi||0),rvDistUnit()],g==='Swim'&&a.dist_mi>0?[fmtPRTime(Math.round(a.mt/(a.dist_mi*16.09344))),'per 100 m']:[rvInt(rvElv(a.elv||0)),rvElvUnit()+' climbed'],...(shape.length?[[rvHm(a.mt||0),'moving']]:[])];
      cells.forEach(([v,l],i)=>{const x=RV_P+i*RV_CW/3,k=p.at(1.6+i*.12);p.fig(v,x-3,1186,{size:78,w:400,max:RV_CW/3-24,k:p.raw(1.6+i*.12,.8)});p.text(l,x,1244,{size:32,w:500,a:.85,k});});
    }});}

  if(r.trips.length)add(rvTripsCard(r,env));
  if(rvSquaresWorth(env.squares))add(rvSquaresCard(r,env.squares));

  // Ten times in a year is a habit. Six is a coincidence.
  if(r.loop&&(r.len<180||r.loop.n>=10))add(rvLoopCard(r));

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
      const o={size:32,w:600,c:RV_SPORT.Ride,max:RV_CW,min:.85,k:p.at(2)},up=r.high&&highPoint(r.high)>1000,most=r.climb&&r.climb.elv>500;
      if(most)p.text(`Most in one go: ${rvInt(rvElv(r.climb.elv))} ${rvElvUnit()}, ${rvTitled(r.climb)}${rvDay(r.climb.date)}`,RV_P,up?1240:1270,o);
      if(up)p.text(`Highest you stood: ${rvInt(rvElv(r.high.elev_hi))} ${rvElvUnit()}, ${rvDay(r.high.date)}`,RV_P,most?1286:1270,o);
    }});}

  if(r.daylight)add(rvDaylightCard(r));
  else if(r.n>=20&&r.hours.some(Boolean)){const peak=Math.max(...r.hours);
    add({key:'clock',kicker:'When',bg:RV_INK,alt:`Most often ${r.type==='Virtual'?'riding':'out'} at ${rvHour(r.topHour)}, and most often on a ${RV_DOW[r.topDow]}.`,draw(p){
      p.lines(`Most often ${r.type==='Virtual'?'riding':'out'} at ${rvHour(r.topHour)}`,RV_P,230,{size:80,w:700,max:RV_CW,lines:2,lh:90,k:p.at(.1)});
      const cx=RV_W/2,cy=800,r0=150,r1=410,c=p.c;
      r.hours.forEach((v,h)=>{const k=p.at(.4+h*.04,.7),a0=(h/24)*Math.PI*2-Math.PI/2,a1=((h+1)/24)*Math.PI*2-Math.PI/2-.03,rr=r0+Math.max(3,(r1-r0)*v/peak*k);
        c.save();c.fillStyle=h===r.topHour?RV_PINK:'#f7f7f7';c.globalAlpha=h===r.topHour?1:v?.8:.2;c.beginPath();c.arc(cx,cy,rr,a0,a1);c.arc(cx,cy,r0,a1,a0,true);c.fill();c.restore();});
      [['midnight',0,-104],['6am',104,10],['noon',0,122],['6pm',-104,10]].forEach(([s,x,y])=>p.text(s,cx+x,cy+y,{size:26,w:500,a:.7,align:x>0?'right':x<0?'left':'center',k:p.at(.3)}));
      p.text(`${RV_DOW[r.topDow]} was your day: ${rvInt(r.dow[r.topDow])} of ${rvInt(r.n)}`,RV_P,1290,{size:36,w:600,max:RV_CW,k:p.at(1.6)});
    }});}

  {const rows=r.pbs.slice().reverse().map(b=>({l:b.label,v:fmtPRTime(b.now),w:`${rvTitled(b.act)}${rvDay(b.act.date)}, from ${fmtPRTime(b.was)}`,act:b.act}))
     .concat(r.furthest.filter(f=>!(r.firsts||[]).some(x=>x.act===f.act)).map(f=>({l:`Longest ${({Ride:'ride',Virtual:'indoor ride',Run:'run',Walk:'walk',Swim:'swim'})[f.g]}`,v:`${rvShort(f.now)} ${unit}`,w:`from ${rvShort(f.was)}, ${rvDay(f.act.date)}`,act:f.act})))
     .concat(r.edd.map(e=>({l:`Eddington, ${e.word}`,v:String(e.now),w:`from ${e.was}`,e:e.now,word:e.word==='riding'?'rides':'runs'})));
  // A first is not a record, and a year with a handful of each has one card for both.
  const news=(r.firsts||[]).map(f=>({l:f.label,act:f.act,w:rvTitled(f.act)+rvDay(f.act.date),v:/in one go/.test(f.label)?`${rvInt(rvElv(f.act.elv))} ${rvElvUnit()}`:`${rvShort(f.act.dist_mi||0)} ${unit}`}));
  const apart=news.length>1&&news.length+rows.length>4,both=apart?rows:news.concat(rows),n=both.length;
  // Race days, but not the ones already there for what was run in them.
  const race=o=>({l:o.name,v:o.legs.length?rvHm(o.sec):fmtPRTime(o.sec),w:`${o.legs.length?`${o.legs.length>2?`${o.legs[0]}, ${o.legs[1]} and ${o.legs[2]}`:o.legs.join(' and ')}, `:''}${rvShort(o.mi)} ${rvDistUnit()}, ${rvDay(o.date)}`,act:o.act}),others=r.races.filter(o=>!both.some(x=>o.acts.includes(x.act))),joined=n&&others.length&&n+others.length<=6?others.map(race):[];
  const races=joined.length||!others.length||n&&others.length<2?[]:r.races.slice(-6).map(race);
  const what=!news.length||apart?rvPlural(n,'record','records'):!rows.length?rvPlural(n,'first','firsts'):`${n} firsts and records`;
  if(env.pace&&!r.roll&&env.pace.rows.some(x=>x.key===r.year))add(rvPaceCard(r,env.pace));
  if(r.temps.length>=20)add(rvTempCard(r));
  if(n)add({key:'records',kicker:(!news.length||apart?'Records':rows.length?'Firsts and records':'Firsts')+(joined.length?', and race days':''),bg:RV_SPORT.Run,alt:`${what}: ${both.concat(joined).map(x=>`${x.l} ${x.v}`).join(', ')}.`,draw(p){
    const f=p.fig(String(n),RV_P-6,300,{size:210,k:p.raw(.1,.8)});
    p.text(what.replace(/^\d+ /,''),RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text(!rows.length?'never done before':r.roll?(n>6?'better than ever before. Six of them:':'better than ever before'):n>6?'better than any year before. Six of them:':'better than any year before it',RV_P+f.w+20,294,{size:36,a:.9,max:RV_CW-f.w-20,k:p.at(.5)});
    rvRows(p,both.slice(0,6).concat(joined));
  }});
  if(env.versus)add(rvVersusCard(r,env.versus));
  if(races.length)add({key:'races',kicker:'Race days',bg:RV_SPORT.Run,alt:`${rvPlural(r.races.length,'race','races')}: ${races.map(x=>`${x.l} ${x.v}`).join(', ')}.`,draw(p){
    const N=r.races.length,f=p.fig(String(N),RV_P-6,300,{size:210,k:p.raw(.1,.8)});p.text(N===1?'race':'races',RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text(N>races.length?`the last ${races.length} of them:`:'against the clock',RV_P+f.w+20,294,{size:36,a:.9,k:p.at(.5)});rvRows(p,races);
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
  if(ys.length>=3&&!r.race)add({key:'years',kicker:'Against the others',bg:RV_PAPER,ink:RV_INK,alt:`${place}, by hours${so}.`,draw(p){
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

  if(rvEmojiWorth(r.emoji))add(rvEmojiCard(r));

  {const b=rvBodyCard(r);if(b)add(b);const s=rvSleepCard(r);if(s)add(s);}

  rvBetweenCards(add,r,env.between);
  add(rvFinaleCard(r));
  return rvOrder(cards);
}
function rvFinaleCard(r){
  const facts=rvFacts(r),left=r.partial&&r.daysLeft>0?` ${rvPlural(r.daysLeft,'day','days')} to go.`:'';
  return{key:'finale',kicker:r.roll?'All of it':r.partial?'So far':'The whole year',bg:RV_INK,alt:`${rvBig(r)}: ${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours, ${rvInt(rvElv(r.ft))} ${rvElvUnit()}, ${rvInt(r.n)} activities.${left}${facts.length?' '+facts.map(([l,v])=>`${l}: ${v}`).join('. ')+'.':''}`,draw(p){
    p.fig(rvBig(r),RV_P-10,340,{size:260,max:RV_CW+16,k:p.raw(.1,1)});
    p.text(r.headline,RV_P,416,{size:44,w:600,max:RV_CW,k:p.at(.6)});
    // A column a week, as tall as the hours in it, either side of a line.
    const W=r.weekBy,w=RV_CW/W.length,sum=W.map(o=>Object.values(o).reduce((s,v)=>s+v,0)),top=Math.max(...sum,1),mid=552,h=210;
    W.forEach((o,i)=>{const k=p.at(.5+i/W.length*1.1,.6);let y=mid-sum[i]/top*h/2*k;if(!sum[i])p.rect(RV_P+i*w,mid-1.5,w-Math.min(5,w*.25),3,'#55555c');
      r.sports.forEach(s=>{const v=(o[s.g]||0)/top*h*k;if(v>0)p.rect(RV_P+i*w,y,w-Math.min(5,w*.25),v,RV_LINE[s.g]);y+=v;});});
    const cells=[[rvInt(rvDist(r.mi)),rvDistUnit()],[rvInt(r.sec/3600),'hours'],[rvInt(rvElv(r.ft)),rvElvUnit()+' climbed'],[rvInt(r.n),'activities'],r.run&&r.run.from<r.from?[rvInt(r.run.len),'days in a row']:[rvInt(r.activeDays),'active days'],
      r.trips.length>1?[rvInt(r.trips.length),'trips away']:r.streak&&r.streak.len>6?[rvInt(r.streak.len),'day streak']:r.sports.length===1?[rvHm(r.dowAvg.reduce((s,v)=>s+v,0)),'a week']:[rvInt(r.sports.length),'sports']];
    if(r.sports.length===1&&r.sports[0].g==='Swim')cells[2]=[rvInt(r.mi*1609.344/r.n),'metres a time'];
    rvCells(p,cells,facts.length>3?752:facts.length?800:860,facts.length?136:200);rvFactRows(p,facts,facts.length>3?968:1010);
  }};
}
/* Six figures, three to a row. */
function rvCells(p,cells,y0,step){
  cells.forEach(([v,l],i)=>{const w=RV_CW/3,x=RV_P+(i%3)*w,y=y0+Math.floor(i/3)*step;p.fig(v,x-3,y,{size:76,w:400,max:w-26,k:p.raw(.9+i*.08,.8)});p.text(l,x,y+42,{size:28,w:500,a:.8,max:w-26,k:p.at(1+i*.08)});});
}
/* What anyone would want to know next, with a name on it. */
function rvFacts(r){
  const by=g=>(r.longest.find(x=>x.g===g)||{}).act,ride=by('Ride')||by('Virtual'),run=by('Run'),walk=by('Walk'),d=a=>`${rvShort(a.dist_mi)} ${unit}`,out=[],when=a=>rvDay(a.date,!!r.all),named=a=>rvTitled(a)+when(a);
  const quick=r.pbs.length?(r.pbs.find(b=>b.k==='pr_mar')||r.pbs.find(b=>b.k==='pr_hm')||r.pbs[r.pbs.length-1]):null;
  if(ride&&ride.dist_mi>=5)out.push(['Longest ride',d(ride),named(ride)]);
  if(run&&run.dist_mi>=2)out.push(['Longest run',d(run),named(run)]);
  if(quick)out.push([`Fastest ${quick.label==='1 mile'?'mile':quick.label.toLowerCase()}`,fmtPRTime(quick.now),r.all?rvTitled(quick.act)+rvDay(quick.act.date,true):'a personal best, '+rvDay(quick.act.date)]);
  const pal=r.people.length&&r.people[0].n>2?r.people[0]:null;
  if(out.length<(pal?3:4)&&walk&&walk.dist_mi>=2)out.push(['Longest walk',d(walk),named(walk)]);
  if(out.length<(pal?3:4)&&r.gear.length&&r.gear[0].n>4)out.push(['Most used',gearLabel(r.gear[0].name),`${rvInt(rvDist(r.gear[0].mi))} ${rvDistUnit()}`]);
  if(pal)out.push(['Most often with',pal.name,rvPlural(pal.n,'time','times')]);
  return out.slice(0,4);
}
function rvFactRows(p,facts,y0){
  facts.forEach(([l,v,s],i)=>{const y=y0+i*82,k=p.at(1.3+i*.12);p.line(RV_P,y,RV_P+RV_CW*k,y,.28);const w=p.text(v,RV_W-RV_P,y+54,{size:38,w:700,align:'right',max:400,k});
    const lw=p.text(l,RV_P,y+52,{size:32,w:600,k});p.text(s,RV_P+lw+18,y+52,{size:26,a:.7,max:RV_CW-w-lw-44,min:.85,k});});
}
/* ── CARDS BOTH EDITIONS USE ── */
// A title somebody wrote, ready to go in front of a date. "Morning Run" is Strava's, and says nothing.
const RV_STOCK=/^\W*(early |late )?(morning|lunch|midday|afternoon|evening|night)\b.{0,24}\b(run|ride|walk|swim|hike|workout|activity)\b/i;
const rvTitled=a=>a.name&&!RV_STOCK.test(a.name)?a.name.replace(/\s*w\/.*$/,'').replace(/ 20\d\d$/,'')+', ':'';
/* This year against every other, a day at a time: they all set off together, and the ones
 * that finished go on to where they finished. */
function rvRace(p,r,so,foot){
  const R=r.race,c=p.c,N=r.len,top=650,h=440,base=top+h,peak=Math.max(...R.rows.map(o=>o.mi)),me=R.rows.find(o=>o.y===r.label),others=R.rows.filter(o=>o!==me),best=others.reduce((b,o)=>o.mi>b.mi?o:b);
  p.fig(rvInt(rvDist(r.mi)),RV_P-10,370,{size:270,max:RV_CW+16,k:p.raw(.1,1.1)});p.text(rvDistUnit()+so,RV_P,474,{size:54,w:600,k:p.at(.7)});
  p.text(reviewDistanceLine(r.mi),RV_P,532,{size:38,w:500,max:RV_CW,k:p.at(.9)});
  const X=i=>RV_P+i/(N-1)*RV_CW,Y=v=>base-v/peak*h,day=p.raw(.7,2.2)*N;
  const path=(o,w,col,a)=>{const n=Math.min(o.at.length,day);if(n<1)return null;let last;c.save();c.globalAlpha*=a;c.strokeStyle=col;c.lineWidth=w;c.lineJoin='round';c.beginPath();c.moveTo(X(0),base);
    for(let i=0;i<n;i+=2)c.lineTo(...(last=[X(i),Y(o.at[i])]));const e=Math.floor(n)-1;if(e>0)c.lineTo(...(last=[X(e),Y(o.at[e])]));c.stroke();c.restore();return last;};
  p.line(RV_P,base,RV_W-RV_P,base,.35);others.forEach(o=>path(o,o===best?4:3,RV_INK,o===best?.85:.3));
  const end=path(me,10,'#ffffff',1);if(end)p.rect(end[0]-13,end[1]-13,26,26,'#ffffff');
  const k=p.at(2.7),far=me.at.length/N,led=me.mi>best.mi,my=Y(me.mi),ty=led?Math.max(Y(best.mi),my+30)+44:Y(best.mi)-14;
  const was=`${rvInt(rvDist(best.mi))} in ${best.y}`;if(led){p.font(30,600);const w=c.measureText(was).width;p.rect(RV_W-RV_P-w-8,ty-27,w+16,36,RV_PINK,k);}
  p.text(was,RV_W-RV_P,ty,{size:30,w:600,align:'right',k});
  // Under the line, where nothing it has passed can be in the way, unless it is out in front.
  const lx=Math.min(RV_W-RV_P,X(me.at.length-1)+13),low=my+66>base,ly=low||led?my-34:my+54,name=r.roll?'Now':r.label;p.font(36,700);const lw=c.measureText(name).width;
  p.rect((far>.2?lx-lw:lx)-8,ly-32,lw+16,42,RV_PINK,k);p.text(name,lx,ly,{size:36,w:700,c:'#ffffff',align:far>.2?'right':'left',k});
  rvMonths(r).forEach(m=>p.text(m.label.slice(0,1),RV_P+(m.a+m.b)/2*RV_CW,base+42,{size:28,w:600,align:'center'}));
  const place=R.place<=3?`Your ${R.place===1?'':rvTh(R.place)+' '}furthest year${r.partial?' at this point':''}${R.place===1&&!r.partial?' yet':''}`:'',P=r.passed;
  const past=P&&`Your ${rvInt(P.goal)}th ${unit==='km'?'kilometre':'mile'} went by on ${rvDay(P.act.date,r.roll)}`;
  [place,past,...foot].filter(Boolean).slice(0,2).forEach((t,i)=>p.text(t,RV_P,1210+i*54,{size:36,w:600,a:i?.85:1,max:RV_CW,k:p.at(2+i*.15)}));
}
// Where each month starts and ends across a stretch, as shares of it, without the slivers at
// either end of a rolling year that have no room for a letter.
const rvMonths=r=>r.bars.map((m,i)=>({label:m.label,a:Math.max(0,daysBetween(r.from,m.from)-1)/r.len,b:i+1<r.bars.length?(daysBetween(r.from,r.bars[i+1].from)-1)/r.len:1})).filter(m=>m.b-m.a>.4/r.bars.length);
/* Midnight at the bottom, dawn and dusk as they were at home, and every outing where it fell. */
function rvDaylightCard(r){
  const D=r.daylight,share=D.n?D.began/D.n:0;
  return{key:'daylight',kicker:'Day and night',bg:RV_INK,alt:`Most often out at ${rvHour(r.topHour)}. ${rvInt(D.began)} of ${rvInt(D.n)} outings began in the dark.`,draw(p){
    const c=p.c,x0=RV_P+78,w=RV_W-RV_P-x0,lo=Math.min(3,Math.floor(Math.min(...D.bars.map(b=>b.t))/60)),y0=320,y1=1060,N=D.sun.length,X=i=>x0+i*w/N,Y=m=>y0+(Math.max(lo*60,Math.min(1440,m))/60-lo)/(24-lo)*(y1-y0);
    p.text(`Most often out at ${rvHour(r.topHour)}`,RV_P,206,{size:72,w:700,max:RV_CW,k:p.at(.1)});
    const seen=[D.rises&&rvPlural(D.rises,'sunrise','sunrises'),D.sets&&rvPlural(D.sets,'sunset','sunsets')].filter(Boolean).join(' and ');
    p.text(D.rises+D.sets>=5?`Out for ${seen}, and ${Math.round(share*100)}% began in the dark`:share>=.02?`${rvInt(D.began)} of ${rvInt(D.n)} outings began in the dark`:'and hardly ever in the dark',RV_P,268,{size:40,a:.8,max:RV_CW,k:p.at(.3)});
    c.save();c.globalAlpha*=p.at(.2,1);c.fillStyle='#ececee';c.beginPath();D.sun.forEach(([a],i)=>{c.lineTo(X(i),Y(a));c.lineTo(X(i+1),Y(a));});D.sun.slice().reverse().forEach(([,b],j)=>{const i=N-1-j;c.lineTo(X(i+1),Y(b));c.lineTo(X(i),Y(b));});c.fill();c.restore();
    [[6,'6am'],[12,'noon'],[18,'6pm']].forEach(([h,s])=>{p.text(s,RV_P,Y(h*60)+9,{size:26,w:600,a:.75});p.rect(x0,Y(h*60)-1,w,2,'#8a8a92',.35);});
    const bw=Math.max(2.4,Math.min(20,w/N*.86));
    D.bars.forEach(b=>{const k=p.at(.7+b.i/N*1.5,.5);if(k<=0)return;const a=Y(b.t),e=Math.max(a+3,Y(b.e));p.rect(X(b.i)+(w/N-bw)/2,a,bw,(e-a)*k,RV_LINE[b.g]);});
    if(r.barWord==='month')rvMonths(r).forEach(m=>p.text(m.label.slice(0,r.len>300?1:3),x0+m.a*w+2,y1+38,{size:26,w:600,a:.75}));
    else r.bars.forEach(m=>{const x=X(daysBetween(r.from,m.from)-1);if(m.tick&&x<RV_W-RV_P-90)p.text(m.tick,x+2,y1+38,{size:26,w:600,a:.75});});
    const cells=[r.early&&[r.early.time,`earliest, ${rvShortDay(r.early.date)}`],r.late&&[r.late.time,`latest, ${rvShortDay(r.late.date)}`],D.dark>=60?[`${rvInt(D.dark/60)}h`,'in the dark in all']:[`${rvInt(r.hours[r.topHour])}`,`at ${rvHour(r.topHour)}`]].filter(Boolean);
    cells.forEach(([v,l],i)=>{const x=RV_P+i*RV_CW/3;p.fig(v,x-3,1218,{size:80,w:400,max:RV_CW/3-20,k:p.raw(1.8+i*.12,.8)});p.text(l,x,1268,{size:27,w:500,a:.8,max:RV_CW/3-18,min:.8,k:p.at(1.9+i*.12)});});
  }};
}
/* Cold is blue and hot is red, on one scale for every year, so two pictures can be compared. */
const RV_HEAT=[[-6,10,34,120],[2,24,92,214],[8,118,176,255],[13,240,232,214],[18,255,190,110],[24,240,104,58],[32,176,20,32]];
function rvHeat(t){const S=RV_HEAT;if(t<=S[0][0])return`rgb(${S[0].slice(1)})`;for(let i=1;i<S.length;i++)if(t<=S[i][0]){const a=S[i-1],b=S[i],f=(t-a[0])/(b[0]-a[0]);return`rgb(${[1,2,3].map(j=>Math.round(a[j]+(b[j]-a[j])*f))})`;}return`rgb(${S[S.length-1].slice(1)})`;}
function rvTempCard(r){
  const T=r.temps.slice().sort((a,b)=>(a.d+(a.act.time||'')).localeCompare(b.d+(b.act.time||''))),cold=T.reduce((b,x)=>x.t<b.t?x:b),hot=T.reduce((b,x)=>x.t>b.t?x:b),mean=T.reduce((s,x)=>s+x.t,0)/T.length,deg=v=>`${v<0?'−':''}${Math.abs(Math.round(v))}°`;
  // More outings than there is room for share a stripe with their neighbours.
  const n=Math.min(T.length,360),bins=Array.from({length:n},(_,i)=>{const a=T.slice(Math.floor(i*T.length/n),Math.max(Math.floor(i*T.length/n)+1,Math.floor((i+1)*T.length/n)));return{d:a[0].d,t:a.reduce((s,x)=>s+x.t,0)/a.length};});
  return{key:'temps',kicker:'Temperature',bg:RV_INK,alt:`From ${deg(cold.t)} on ${rvDay(cold.d,r.all)} to ${deg(hot.t)} on ${rvDay(hot.d,r.all)}, and ${deg(mean)} on average.`,draw(p){
    const f=p.fig(deg(cold.t),RV_P-8,330,{size:220,k:p.raw(.1,.9)}),to=p.text('to',RV_P+f.w+30,330,{size:64,w:600,a:.8,k:p.at(.4)});p.fig(deg(hot.t),RV_P+f.w+to+56,330,{size:220,max:RV_CW-f.w-to-50,k:p.raw(.35,.9)});
    p.text('A stripe a ride, in the order they came',RV_P,412,{size:38,a:.8,max:RV_CW,k:p.at(.6)});
    const w=RV_W/n,y=470,h=560;bins.forEach((x,i)=>{const k=p.at(.5+i/n*1.4,.5);if(k>0)p.rect(i*w,y+h*(1-k)/2,w+.6,h*k,rvHeat(x.t));});
    let was='',lx=-99;bins.forEach((x,i)=>{const key=r.all?x.d.slice(0,4):r.barWord==='month'?x.d.slice(0,7):'';if(key!==was&&key){was=key;const at=i*w;if(at-lx>(r.all?70:40)&&at<RV_W-40){lx=at;p.text(r.all?'’'+key.slice(2):RV_MONTHS[+key.slice(5)-1].slice(0,at-lx>90?3:1),Math.max(10,at+4),y+h+38,{size:26,w:600,a:.75});}}});
    [[cold,'Coldest'],[hot,'Hottest']].forEach(([x,l],i)=>{const X=RV_P+i*(RV_CW/2+10),k=p.at(1.7+i*.15);p.rect(X,1128,20,20,rvHeat(x.t),k);p.text(l,X+32,1148,{size:32,w:700,k});p.text(rvDay(x.d,r.all),X,1194,{size:30,max:RV_CW/2-20,k});});
    p.text(`${deg(mean)} on average, by the bike computer`,RV_P,1272,{size:32,a:.8,max:RV_CW,k:p.at(2)});
  }};
}
/* Where the year went, as journeys. The one with most in it is drawn, and the rest listed. */
function rvTripsCard(r,env){
  const name=t=>env.trip?env.trip(t):'',dates=t=>{const a=t.from,b=t.to;return a===b?rvDay(a):a.slice(0,7)===b.slice(0,7)?`${+a.slice(8)} to ${rvDay(b)}`:`${rvDay(a)} to ${rvDay(b)}`;};
  const T=r.trips.map(t=>({...t,name:name(t)})),top=T[0],days=T.reduce((s,t)=>s+t.days,0),far=Math.max(...T.map(t=>t.mi)),many=T.length>1;
  // The same city four times is one line.
  const rest=[];T.slice(1).forEach(t=>{const o=t.name&&rest.find(x=>x.name===t.name);if(o){o.times++;o.n+=t.n;o.mi=Math.max(o.mi,t.mi);}else rest.push({...t,times:1});});
  return{key:'away',kicker:'Away from home',bg:RV_PAPER,ink:RV_INK,alt:`${rvPlural(T.length,'trip','trips')} away, as far as ${rvInt(rvDist(far))} ${rvDistUnit()} from home. The big one: ${top.name||dates(top)}, ${rvPlural(top.n,'outing','outings')}.`,draw(p){
    const f=p.fig(many?String(T.length):rvInt(rvDist(far)),RV_P-8,300,{size:200,max:many?400:RV_CW-280,k:p.raw(.1,.9)});
    p.text(many?'trips away':rvDistUnit(),RV_P+f.w+20,238,{size:48,w:600,k:p.at(.4)});p.text(many?`${rvInt(days)} days, up to ${rvInt(rvDist(far))} ${rvDistUnit()} from home`:'from home',RV_P+f.w+20,292,{size:34,a:.7,max:RV_CW-f.w-20,k:p.at(.5)});
    const shown=rest.slice(0,4),went=top.acts.filter(a=>(a.polylines||[]).length),listY=1290-shown.length*88,k=p.at(.6);
    p.rect(RV_P,372,RV_CW*p.at(.5,1),8,RV_PINK);
    const ny=p.lines(top.name||dates(top),RV_P,448,{size:58,w:700,max:RV_CW,lines:2,lh:66,k});
    p.text(`${top.name?dates(top)+' · ':''}${rvPlural(top.n,'outing','outings')}${top.days>1?` in ${top.days} days`:''}${top.dist>=1?`, ${rvInt(rvDist(top.dist))} ${rvDistUnit()}`:''}`,RV_P,ny+50,{size:33,a:.75,max:RV_CW,k:p.at(.7)});
    const y0=ny+84,h=listY-y0-26;
    if(went.length&&h>90){const n=Math.min(28,went.length);let cols=1,s=0;for(let q=1;q<=10;q++){const e=Math.min(RV_CW/q,h/Math.ceil(n/q));if(e>s){s=e;cols=q;}}
      const pick=Array.from({length:n},(_,i)=>went[Math.floor(i*went.length/n)]),cw=RV_CW/cols;pick.forEach((a,i)=>p.route(rvShape(a,1),RV_P+(i%cols)*cw+(cw-s)/2+s*.1,y0+Math.floor(i/cols)*s+s*.1,s*.8,s*.8,p.at(.8+i*1.1/n,1.1),{w:s>200?6:3.5,c:RV_LINE[typeGroup(a.type)]}));}
    if(shown.length)p.text('furthest from home, in miles',RV_W-RV_P,listY-8,{size:26,a:.7,align:'right',k:p.at(1.1)});
    shown.forEach((t,i)=>{const y=listY+i*88,k=p.at(1.2+i*.12);p.line(RV_P,y,RV_P+RV_CW*k,y,.25);p.fig(rvInt(rvDist(t.mi)),RV_W-RV_P,y+62,{size:50,w:400,align:'right',max:200,k:p.raw(1.3+i*.12,.7)});
      const w=p.text(t.name||dates(t),RV_P,y+56,{size:36,w:700,max:430,k});p.text(t.times>1?`${t.times} times, ${rvPlural(t.n,'outing','outings')}`:`${t.name?dates(t)+', ':''}${rvPlural(t.n,'outing','outings')}`,RV_P+w+18,y+56,{size:27,a:.65,max:RV_CW-w-200,min:.8,k});});
  }};
}
/* The UK, square by square: the Ordnance Survey's one kilometre grid, with the ones gone through
 * filled in. A square is under a pixel wide when the whole country is on the card, so on the map
 * each is drawn a little larger than it is, and the busiest forty kilometres are drawn again
 * beside it at a size where a square is a square.
 *
 * The outline is Natural Earth's, which is in the public domain, put on the same grid. A line to
 * an island: where it starts in half kilometres, then two characters for each step after, with ! standing in for a backslash. */
const RV_UK="708,382 JKKOCJEPMVKJGKIGMPSLMILSHM.U@bMPKVMaG^APLOPNTJLROONTNNJTKLMRPOOQGUPTSSPZVRTVQNSOcTTYLOKQJVDNNRMUMYYPRSLQOSPTSUPTLLMTOPPPTLLOBSGOLNLBNSNNBRFGFUNTRSOVJROURR[OQTXPbWTPNWPVSUVRQSLNGPUPQLSONLCO>UOPRMMPQTHXVQWVXSSSPbDVDOSRS!YRUU!TVURVSQOVSRXPYMXRPU[MRYYTZ[WNQWVSbPeaYRb_Y!W^S_UYQZYPXVQSMPGOH^QWSWWWRU[XINDdQUUSO^[WOSMNOUNNFRBLEPIIRPMMSKMNFXMNGQMNMRUZdf[T!YTVZVTdRQRNTVVXUSY!YUXP^W`WUQK!VPUMTSTOWJaQVRk]VQVOWJaFVKRZDhPTUUZRVUSQUMZ9YLUQRTXPVTQVSTVRIPLKKRFWJ[AvSWZ`acFQLTNVRiOWVW`VSOVUOTVVQTOOKPNYY[WUSVJaWUSYMKFIOLNOLQOSNWSTPSNTPQOCIEMPQHMXIURYOWURSdOPNISLGODeP`NRMZ=mV!VbXcVTUVQZXcWVVMWTIUVVZTUMXP^UIQQSWSSQQRNSFN(UKSNNKUOKSJOEOPBRNLHSRONPPTRTSOPTNMQNOOUMPPJNFIKQMQPSR[OSMLRJLPKULZSYLLLPGXMZOQNISGWOSLOLSMONRHLMGVLQEbB[IUOWIRHKMIX;TNQHRMEXR`LSPYMTBgOYQbSUWRRTWEPISLVOSSRTL]OZRWWdYW[!V_R!YYT[^XV[M[LRTUPVOVMTEVRTFZOUWWSVO_QgVWXS`KfMTS?UKUKZLSMVN!PQPMYAMOLSObW^Z_RUD<NQPSP^OQPOT=NLRCPOKTVIG=KRPTNaK]OPW@PKGYPYMEMLUCEVPYNSQUS[PZck^WY`^XTWJJJPLNLGAFFBMPMGIRPUOATOT@PPZCRLNLKOIINDNOQIUMPNMORMMJQIOQLGMPQOUOVHKHILNPLSKNKSPSP`RV[[Q`SWPVXaRVOTYVTZ^[W]?@OQRTJVP!_dDGPQOX`eSWPRKMPMLKNIOPQSSYajWON[X]MPHHYbPTZWNSGMQVVaSSWPWSQRFQUYUTQSTUUS^QZNVR]^X]NPLGKLMKLQCUNMOSPZJIPSW^SNWP`ZHOKMKTW^ZZNTUTVQUTYOeX<MHVRU[[UYHHLNLFHMKILPIHBAHJOUHWTXKKIS@aQVRSYRYMTNRRMUQT_YTQ[LXQWSCQFW?IJUHPHTNQLMLTNXXYdRWTUQ!IQVMTWOVTVOIWNSQT`TZWMQMLJSWYLREOLSYRNVSSV_STXTTPXHWOWRWTQSGNIUPRRWNSLPLVRTY[VPUT[I]QSSVPOTBOLWGTPTRUWZOTTUWUUQ!FVRQSKSLXYZNSLKHMGTJPPTUYWVSMSQ_WWVRWOREDHTUTOWFEHONSOYSRPUSWKTPZTWRYSQPVSQUPaARQPVYRWPTRMULRLPMOMVSTMRL!LSPTUWPTXTVMSUNUEUReUYWQWNRBTMTPOVVOQ[J!SSOSVXTNVQPKTLUNUPT[SSXMXJZMOUHYHVQUTPRSXJVRXMZJWHNZC]QSTRPWGVLWNRQUJRRUNYSSUPTKTSVPTTPYRQQROSVSSSISRRNURUNRLZQUSQ[LZUVNVUXMYPYJKXXTGSLNLUIaQSSQPVTY[KVQMTPULPSTNSXUXMD!QVRRZWTbSScKTGOITUT_VJYLPLKLKDSQYYRUXUU!TRZNWLQLNNKDXXRT[ZVSYLORUVWPSTYPWYTK]O!S^Y]TWPPOSO[S[NRUMTNVVVSPSK`TWL]SUOMEHARJSPURRMH<FC>HJKMGLL7<GMLFAHOLORRSITQLXOULNLQMJRLMDVGOIZORZDVPXSXJSRPT]JXWWMONUPYVWXSOPL83MRPSSTNUBFBPOKEHNJWSWY`[UOZO!XQNNLFDRNJONNSOFRQOXPLHWOWWURUVWSKXoRc^XROMROVSOWZOUUSXTQXS_QZK`K!RZWdQTNZR[NTQTNTTYNRRTPUTUOUV[L[WaQSKVS]AVBPMVKOPQNSOIGNIAAF,TI@3PJRHMHKLIDFIJ;QIMKDFNMJMLHNS,MHKDDLOLSTNYRtaSUWSUMVQRNPINKTQRMUN]P]GHDHOFKFUIQAALNLEPOHQEKGP=XFQHVHZOPZIVHUQSL]RfKZQUNgOVKYR[UXZTQPVWWSRfOYJOLXPTTj@fLRKWMZ@b;WDTQTSTORMNQQPZQZKPLSNPNTNPNUKP9UGPGSKUKPNTLPISLSFTOW@XIRD[.XJXNQONPUIKLROURRNRQSXVMYOWMlIn?WJQK[GU@UNPNUM]JSHUMaLVMEJMLOHZ6e5d5TIOJNNT!FWNRGLHT=fKR@KBOMUIREJVNSTXT]IWUiVTP^=]HXPXI]GYOTHWMPPVL_-T?NEJMABGAIKPK^RZK[CTSYQYIPVY]VfVVWT_SPRTRZO!QcLWTKSQR{IaIt9XHY9S=TGG,JESAK6FLPNNSOKA<H]EWMRWK[MRKHPHTGMlPTRPMGEZOTUPIBDCMMRI_OJGJOILMGRHMXNSNUUYS!WSMPMSKPOPINNURSOMKJJDI?RNNKPPONSMQHNNHJNZSTUZThOTJNOIRMLJOULcPOWQSTQWEoObW~WTOOGPOKPW:PHOJMLDKLQJJGQLNLKIDSCLO=WKODCLN,FEA;TKUHR6ZMQMOLS?J9P:IMTONRMNM@[XXJVNORTOSEQLCNQNTV!MRGOVLRJMPB!KSKX?[QOWO`@RKBOSNEMLRLGKTDSFLFSKOKKOVGROVKHWTVJXPQKTOLKQN@PGV7TLTNQLOMJPMRNUPROMJPYNW3h9ZDOKNIRGKKSDMLIGLKROSM[ORQNSPSFJHNFSCJQNKTMXQQOOMOPOJOPMTPLILNIRFNPIOITONDaFZKONNLROSSTJTPUSUHRN[VZNPNROMNPSLOMIRSMYRTOLOQPUQPOUQNNRLNRLXEUJPAI9QPONXGLRMMMRLNKPPJRBJIEO!ORNQPHTNKOPLKNYOSKJGJPMLOKJWO[J]:]GNQIKLDOLSPXSQRTOYUWj]UQWKURUZVPWTbaXVQ!`VWj[URHSS!MPTJUNTRX_QURW!RVTR[YTXZXUXQeVaQ[]PWN!QaaN]MVXQRSNX[UiShSVTeL]QbLWLbQ`U_QUTROONSPTWPePSUQU]OSTTVPbd]UTT]fUTTY^`!WQVOSQMNNIOKIIKEC\n130,1175 PMYRXMZQXWRWVXS^[LbQ`WZQWWWRYMVTTP_H[TYNXGPDNIROYOSNNC[KUFWISEXMTLOVJZSUUPWIRJPKLIBLJJLITKRPY[]WXN`SSMTPSCVKQEVJPKMJQIMLSOMMOPPSOYMWV!QXN[E!MQQKON!LKOUOPKSOQLLDJKbWUMRHOKMLLMOQPLNPOUIRANN=NI=CJROTTRFVPUMRKSPPOSMOOQNTMGJPOTMPFNNRMNORLXTXOTVXQUJYJNLUMXOXLUTTN]OROVE[MQMNJGMNLRRLPONQQNUOQNUMONQMELONSNNPQLNNOQRZLNSIFSPTORRSNQIMCUNXHY@SOSObHTL_JSEcOV_U[]`MVS_!VRQVLOIWMPOUKTRWNSXTVUZKUQ]X_OPZ_bTaVUQXSSPSXYYRWU\n211,1767 MOBhQRTQSK]!YQLX[TWNMVTRQSKQLVHRNRQTNPLVVVTPPT`VBOSTSQQSNQUUKNMYRTOTU[OT!QMTRXTT_IQPMRRNTKRITJQWNYTUYTWLRNUUMTPXNQNYSRQRNS^!YR!UUVg`[[TQSNW?MONHVMQPGJPMJKOKMQRM[OZYVROKQNHJKUKPJUUFOMINKKMSNNIPQPUPfVUFMNVPKJNPCUQOZLRMKJLSRLNPMSMXRHLUM[QXSVUUYQQSFRPMHIUHWINOTNQKCVNMVNSHKQRNIVPOTNJLSOGJ\n251,1675 OPDWNTPZLVPVYPNXUWYDUMSWMXTSVONYJUUVPXSQWKQLZJTLVRNKVX[CPYJ^UYMSO!WTUYSPRSZBVMUIR8NFLJUTUQQNNLRNUKJK[RTNMLYSUMWPSMSOTTVQUTWRSNZQOKRMLJMMJPNHKMFDHNNURUUVRXWY]VRSINGRPVLXSJNKQOKJN`OPMTRNOO@NWZHNMYVVIQLYNYZUSQXITPOUHZJPSTNSSROURTJLRVPTPNMNQH\n900,2341 SXURHBROSUTRQHFO[KJJRNVPKLOQMVRKNPQOUQOKVVMFUTRPPMTMOQQNORMNSPNLTOOORNTOOLMQTHPNLTRGNJPSSLOKSMOOOUPOPQRWPRLQOTSYURNWTQPUTXUePWOTSWNPPRU_OQLHNYLUWFQNLTPJPSOPPKKTNVRUVRMWNJOUJNOTNRM!UVWSWLPTUPPTVRTHSSOUSQPUTRVMSLSUOUSVTPPTXQHUPVNNOSRXKSP_MIOSSUMPNTNMMSSVURT[SQSJUMUPUSKSLUTXVSOSRVWQVMPWTVRMQLONRLMJSQOOSPOIUTRPOIOPMFVRQVSSYRJWTTQMVXUNPNTPQKSPOOORLMVRONUSTLU[RM\n345,1466 UIKPORQTNRRNKIUTXPNLEJLPMTUUQSORMPOMALNMLTLNERNLMRKVOYSTTSVPVJSTOSYPUSYSZWPRAKNRNVSTUSTYTRUQYTSTPWCKMYMUFSKVWUNYUQUSTOSVYUUQYMPMTPX@RM^PTNURUKWOTJVPPLLS\n521,762 VQSPIEDKMMQMAFJSNORVTWPSJJMVOQQTQUG`TdOXTSbV^OXMQJVNQMSMSKYRTTTO\n294,1311 QGNPPMPSHJFPPLILNRP[[XN[KTRUZZKSKOKFGGMPPTSXPSX]MTTST[`ZRPNHTJPXTUfaSNR4WIPLTM\n717,2019 RPRIHMLJFWJ]MMJRRMMROMOSJPNSPVU]NYOORMOROPSIMKMSNWOXTZQZTX[UZPUMVQTMOPYJPPROIONJLNSPXOVWUMVSUMSRPMTPUTVRQMKLTLSPSROWYT\n412,1256 OPRFLNDRFVMVO!SULZQ^VZVTURPTVQXMWETFONVKQLMPQNWM\n930,182 SJDJPFALLS7cJONPTWWV]WQNTQ!!oISPQNSQ\n328,1395 !ZSOQIKJ<(IKNENOLQMUOVQ!SX[Y[RUUEPPTRVZ!WS[Z\n169,1677 TLTQOMMNNINPHTQPYNSORHOKHSQOYQVJSQNLGTMONVN_RYLVZaNbZU!HLRQOZLQONPNSF!NPSKWOTMWP\n188,1748 XORNLLPQJYLRQOSOPNUPRLWRNLDNOVJMPOZPYSUOROMKMRLOITMXTSCXNNHXZ`TOYRQOMPSN!!NKZMOU]VRMNMXP\n911,2404 POSJPLKWOQVGNONSRNUOQPSNQNMOSEJSPRPOSNMRMYPjTRSJSQOZRVQWSWSQRNTTVQPJSP\n656,1980 [UUPNMKOFRNYKYQVOPNRPSSVYV]IWHONULLPML\n920,2401 JRQYSPPXSRRTPXX[RJNLTSU!WNRLNPTOLMRLOQSNLKTINPORMQ\n420,1310 SLOPNWJYN^LVO!US!GQLWHRFOM\n276,1610 YIOMTQOINMINMXHYYYUTVR\n1205,344 VKPNNP@QJXOSSXTSeI\n208,1498 ZRSMONIQQMNOKPOMRMNQJVN[_SYU\n169,1712 QNTRUNJNQOWMQPGOEXPXVV]O\n254,1526 LGMPEFKRPMNWTRUTY[[XWRRPPO\n146,1608 RKNQIIETUVTTOUZURWVNNLVN\n311,1671 PWTcVSPWRSTOPVSPROL?PJTHIMOSRS\n749,2091 UVTJIPLFOQQVOPLKRVOPORKIOQPMQWXZTRRTNU!TKIROYWVR\n681,2097 ORPSYQVWSONORNNQQO[MTJUPQNNPNMSWHYNQSLOSONORM!\n690,1990 YOQONOPNRFMMLWRTMZUPRTIQQR[T\n685,2054 JSLVPVSSXSSMYROLQKMO\n933,2386 TOQMNNHTSLNRJ^^QSMSR\n277,1396 TQQTWRQNKGQMOOJPNSZ_\n456,756 TMONMTMXKROVUTVPTOTH\n738,2052 QMTOOOJOPVNTOOQNNPORTUVSQTMVPRWRPNWPNPRMWSPO\n705,2070 TOTRP[STSQOMUQRNMKQJTNKPOVNSQV\n904,2285 SRPLNHMUQXOTQSUQSSSL\n919,2335 ROJHMPORRSSVZU\n228,1871 RQRSNTRVSOWLRLHRQR\n947,203 TKERQSTRUXTOPN\n323,1657 LVPTTRXMQMMP\n288,1477 GRNTTUTQXI\n350,1428 SORSQMNKPJMYVZ\n262,1220 YOPLOMRUNTHRWT\n351,1440 WRNKRNNOOSPUSU\n876,2269 RMNJQXNJT!PTTSQL\n203,1803 NMOPQTYWSOPLMT\n241,1610 ZUVORPNOER\n794,2283 RKONLUTVTQ\n342,1414 SLKNNQRTWV\n840,2143 TWURQOOQPNSQQPKMQT\n361,1461 XRMKKPTW";
const rvUk=(()=>{let v;return()=>v||(v=RV_UK.split('\n').map(l=>{const[o,s]=l.split(' '),at=c=>c==='!'?11:c.charCodeAt(0)-81;let[x,y]=o.split(',').map(Number);const P=[[x/2,y/2]];for(let i=0;i<s.length;i+=2){x+=at(s[i]);y+=at(s[i+1]);P.push([x/2,y/2]);}return P;}));})();
// In the country, or near enough to its edge: the outline is a kilometre out in places, and
// so is anybody who swims.
const _rvIn=new Map();
const rvIsIn=(P,x,y)=>{let on=false;for(let i=0;i<P.length;i++){const[x1,y1]=P[i],[x2,y2]=P[(i+1)%P.length];if((y1>y)!==(y2>y)&&x<(x2-x1)*(y-y1)/(y2-y1)+x1)on=!on;}return on;};
let _rvUkAt=null;
function rvInUk(x,y){
  const k=Math.floor(x)+','+Math.floor(y);if(_rvIn.has(k))return _rvIn.get(k);
  _rvUkAt=_rvUkAt||rvUk().map(P=>{const X=P.map(q=>q[0]),Y=P.map(q=>q[1]);return{P,x0:Math.min(...X)-4,x1:Math.max(...X)+4,y0:Math.min(...Y)-4,y1:Math.max(...Y)+4};});
  const by=_rvUkAt.filter(o=>x>o.x0&&x<o.x1&&y>o.y0&&y<o.y1).map(o=>o.P);
  // Inside first, which is quick and usually true, and only then how far out it is.
  const on=by.some(P=>rvIsIn(P,x,y))||by.some(P=>{for(let i=1;i<P.length;i++){const[x1,y1]=P[i-1],[x2,y2]=P[i],dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy||1)));if((x-x1-dx*t)**2+(y-y1-dy*t)**2<16)return true;}return false;});
  _rvIn.set(k,on);return on;
}
const rvSquaresWorth=q=>!!q&&q.n>=25;
function rvSquaresCard(r,q){
  const S=.9,ox=RV_P-14,oy=1304,shet=n=>n>=1062?n-165:n,X=e=>ox+e*S,Y=n=>oy-shet(n)*S,fresh=!r.all&&q.fresh<q.n,pc=q.share*100,part=`${pc<.1?'under 0.1':pc.toFixed(1)}% of the UK`,B=q.busy;
  const tone=x=>fresh&&x[2]?RV_INK:RV_PINK,years=Object.entries(q.by).sort((a,b)=>b[1]-a[1]);
  return{key:'squares',kicker:'The UK, square by square',bg:RV_SPORT.Swim,ink:RV_INK,alt:`${rvInt(q.n)} one-kilometre squares of the UK, ${part}.${fresh?` ${rvInt(q.fresh)} of them for the first time.`:''} ${rvInt(B.n)} of the ${rvInt(B.side*B.side)} in the busiest ${B.side} km.`,draw(p){
    const c=p.c,f=p.fig(rvInt(q.n),RV_P-8,296,{size:200,max:560,k:p.raw(.1,1)});p.text('squares, 1 km a side',RV_P+f.w+20,238,{size:42,w:600,max:RV_CW-f.w-20,k:p.at(.5)});p.text(part,RV_P+f.w+20,290,{size:36,a:.8,max:RV_CW-f.w-20,k:p.at(.6)});
    c.save();c.globalAlpha*=p.at(.2,.8);c.fillStyle='#f7f7f7';c.beginPath();rvUk().forEach(P=>{P.forEach(([e,n],i)=>i?c.lineTo(X(e),Y(n)):c.moveTo(X(e),Y(n)));c.closePath();});c.fill();
    c.strokeStyle=RV_INK;c.globalAlpha*=.35;c.lineWidth=2;c.strokeRect(X(391),Y(1226),85*S,160*S);c.restore();
    const boxes=(list,col,x,y,w)=>{c.fillStyle=col;c.beginPath();list.forEach(o=>c.rect(x(o),y(o),w,w));c.fill();};
    const shown=q.list.slice(0,Math.ceil(q.n*p.raw(.7,2))),w=2,mx=o=>X(o[0])-.55,my=o=>Y(o[1]+1)-.55;c.save();
    c.globalAlpha*=p.at(.2,.8);if(fresh)boxes(q.before,'#adadb6',mx,my,w);boxes(shown.filter(o=>tone(o)===RV_PINK),RV_PINK,mx,my,w);if(fresh)boxes(shown.filter(o=>o[2]),RV_INK,mx,my,w);c.restore();
    // The same squares again, big enough to be squares.
    const k=p.at(.9,.8),P=436,px=RV_W-RV_P-P,py=392,g=P/B.side,ex=o=>px+(o[0]-B.e)*g+.75,ey=o=>py+P-(o[1]+1-B.north)*g+.75,inside=o=>o[0]>=B.e&&o[0]<B.e+B.side&&o[1]>=B.north&&o[1]<B.north+B.side;
    c.save();c.globalAlpha*=k;c.strokeStyle=RV_INK;c.lineWidth=3;const bx=X(B.e),by=Y(B.north+B.side),bs=B.side*S;c.strokeRect(bx,by,bs,bs);c.lineWidth=1.5;c.beginPath();c.moveTo(bx+bs,by);c.lineTo(px,py);c.moveTo(bx+bs,by+bs);c.lineTo(px,py+P);c.stroke();
    c.fillStyle='#ffffff';c.fillRect(px-6,py-6,P+12,P+12);const every=[];for(let e=0;e<B.side;e++)for(let n=0;n<B.side;n++)every.push([B.e+e,B.north+n]);boxes(every,'#ebebee',ex,ey,g-1.5);
    if(fresh)boxes(q.before.filter(inside),'#adadb6',ex,ey,g-1.5);const near=shown.filter(inside);boxes(near.filter(o=>tone(o)===RV_PINK),RV_PINK,ex,ey,g-1.5);if(fresh)boxes(near.filter(o=>o[2]),RV_INK,ex,ey,g-1.5);c.restore();
    const o={align:'right',k:p.at(1.8)};p.text(`${rvInt(B.n)} of ${rvInt(B.side*B.side)}`,RV_W-RV_P,892,{size:44,w:700,...o});p.text(`in the busiest ${B.side} km`,RV_W-RV_P,934,{size:30,a:.85,...o});
    if(fresh)[[RV_INK,q.fresh,'first time'],[RV_PINK,q.n-q.fresh,'been before'],['#adadb6',q.before.length,'not this time']].forEach(([col,n,s],i)=>{const y=1140+i*52,kk=p.at(2+i*.1);p.rect(724,y-22,24,24,col,kk);const nw=p.text(rvInt(n),762,y,{size:32,w:700,k:kk});p.text(s,762+nw+10,y,{size:28,a:.85,max:RV_W-RV_P-772-nw,min:.8,k:kk});});
    else if(r.all&&years.length>1){p.text(`${rvInt(years[0][1])} new`,RV_W-RV_P,1206,{size:44,w:700,...o});p.text(`in ${years[0][0]}, the most`,RV_W-RV_P,1248,{size:30,a:.85,...o});}
  }};
}
/* What the hours went on against what they came to. The two never match: an hour on a bike is
 * six on foot, so a sport can be half the year and a tenth of the distance. */
const rvRates=r=>r.sports.filter(s=>s.sec>=3600&&s.mi>=1);
// Worth a card once the two differ by eight points for something: 76% of one and 73% of the
// other is one sport and a rounding.
const rvRatesWorth=r=>{const S=rvRates(r),t=k=>S.reduce((s,o)=>s+o[k],0),sec=t('sec'),mi=t('mi');return S.length>1&&S.some(o=>Math.abs(o.sec/sec-o.mi/mi)>=.08);};
function rvRatesCard(r){
  const S=rvRates(r),sec=S.reduce((s,o)=>s+o.sec,0),mi=S.reduce((s,o)=>s+o.mi,0),pc=v=>`${v*100<1?'under 1':Math.round(v*100)}%`;
  const rows=S.map(o=>({...o,a:o.sec/sec,b:o.mi/mi})),gap=o=>o.a-o.b,slow=rows.reduce((x,o)=>gap(o)>gap(x)?o:x),fast=rows.reduce((x,o)=>gap(o)<gap(x)?o:x);
  const says=o=>`${RV_NAME[o.g]} was ${pc(o.a)} of the hours and ${pc(o.b)} of the ${rvDistUnit()==='km'?'distance':'miles'}`,rate=o=>rvDist(o.mi)/(o.sec/3600);
  return{key:'rates',kicker:'Hours against '+(unit==='km'?'distance':'miles'),bg:RV_PAPER,ink:RV_INK,alt:`${says(slow)}. ${says(fast)}. An hour got you ${rows.map(o=>`${rate(o).toFixed(1)} ${rvDistUnit()} ${RV_NAME[o.g].toLowerCase()}`).join(', ')}.`,draw(p){
    const y=p.lines(says(slow),RV_P,206,{size:62,w:700,max:RV_CW,lines:2,lh:74,k:p.at(.1)});p.text(says(fast),RV_P,y+60,{size:36,a:.75,max:RV_CW,k:p.at(.3)});
    const c=p.c,top=462,h=1068-top,bw=132,x0=RV_P,x1=RV_W-RV_P-bw,pad=5;
    p.text(`${rvInt(sec/3600)} hours`,x0,top-22,{size:32,w:700,k:p.at(.4)});p.text(`${rvInt(rvDist(mi))} ${rvDistUnit()}`,x1+bw,top-22,{size:32,w:700,align:'right',k:p.at(.9)});
    let ya=top,yb=top;rows.forEach((o,i)=>{
      const ha=o.a*h,hb=o.b*h,k=p.at(.4+i*.12,.8),flow=p.raw(.7+i*.12,1.1),fill=RV_SPORT[o.g],ink=onFill(fill),xa=x0+bw,xm=(xa+x1)/2;
      p.rect(x0,ya,bw*k,Math.max(2,ha-pad),fill);
      if(flow>0){c.save();c.beginPath();c.rect(xa,top-10,(x1-xa)*Math.min(1,flow),h+20);c.clip();c.globalAlpha*=.26;c.fillStyle=fill;c.beginPath();c.moveTo(xa,ya);c.bezierCurveTo(xm,ya,xm,yb,x1,yb);c.lineTo(x1,yb+Math.max(2,hb-pad));c.bezierCurveTo(xm,yb+Math.max(2,hb-pad),xm,ya+Math.max(2,ha-pad),xa,ya+Math.max(2,ha-pad));c.fill();c.restore();}
      const kb=p.at(1.3+i*.12,.6);p.rect(x1,yb,bw*kb,Math.max(2,hb-pad),fill);
      if(ha>46){p.text(pc(o.a),x0+16,ya+ha/2+10,{size:34,w:700,c:ink,max:bw-20,k});p.text(RV_NAME[o.g],xa+20,ya+ha/2+10,{size:32,w:600,max:300,k:p.at(.8+i*.12)});}
      if(hb>46)p.text(pc(o.b),x1+bw-16,yb+hb/2+10,{size:34,w:700,c:ink,align:'right',max:bw-20,k:kb});
      ya+=ha;yb+=hb;});
    // And the rate itself, which is the whole reason.
    const show=rows.slice(0,4),w=RV_CW/show.length;p.text('An hour got you',RV_P,1132,{size:30,w:700,k:p.at(1.6)});
    show.forEach((o,i)=>{const x=RV_P+i*w,k=p.at(1.7+i*.1),f=p.fig(rate(o).toFixed(1),x-2,1212,{size:70,w:400,max:w-80,k:p.raw(1.7+i*.1,.7)});p.text(unit==='km'?'km':'mi',x+f.w+8,1212,{size:28,w:600,a:.75,k});p.rect(x,1240,18,18,RV_SPORT[o.g],k);p.text(RV_NAME[o.g].toLowerCase(),x+28,1257,{size:28,w:500,max:w-44,k});});
  }};
}
/* The emoji out of the titles: the ones used most as big as their share, the rest with the
 * day each was used. */
const rvEmojiWorth=E=>E.length>=6||E.length&&E[0].n>=20;
function rvEmojiCard(r){
  const E=r.emoji;
  return{key:'emoji',kicker:'In your own emoji',bg:RV_SPORT.Swim,ink:RV_INK,alt:`Emoji in your titles: ${E.slice(0,8).map(e=>`${e.e} ${e.n}`).join(', ')}.`,draw(p){
    const big=E.filter(e=>e.n>=10).slice(0,2),small=E.slice(big.length),y0=150;let y=y0;
    big.forEach((e,i)=>{const s=i?170:small.length>3?300:420,k=p.at(.15+i*.25,.7);y+=s*1.02;p.text(e.e,RV_P-6,y,{size:s,k,rise:60});p.fig(rvInt(e.n),RV_W-RV_P,y-s*.08,{size:s*.72,w:500,align:'right',max:560,k:p.raw(.3+i*.25,.9)});y+=i?34:50;});
    if(!big.length)y=p.lines(`${E.length} different emoji`,RV_P,230,{size:72,w:700,max:RV_CW,k:p.at(.1)})+60;
    if(!small.length)return;
    const h=1300-y,n=Math.min(small.length,big.length?12:16);let cols=3,s=0;for(let q=2;q<=5;q++){const e=Math.min(RV_CW/q,h/Math.ceil(n/q),330)*(n%q===1&&n>1?.8:1);if(e>s+8){s=e;cols=q;}}
    const cw=RV_CW/cols,rows=Math.ceil(n/cols),rh=Math.min(h/rows,cw*1.12),em=Math.min(cw*.62,(rh-62)/1.2);
    small.slice(0,n).forEach((e,i)=>{const x=RV_P+(i%cols)*cw,yy=y+Math.floor(i/cols)*rh,k=p.at(.8+i*.07,.6);p.text(e.e,x,yy+em*1.05,{size:em,k,rise:40});
      p.text(e.n>1?`${rvInt(e.n)} times`:r.all?`${RV_MONTHS[+e.from.slice(5,7)-1].slice(0,3)} ${e.from.slice(0,4)}`:rvShortDay(e.from),x+4,yy+em*1.2+40,{size:28,w:600,a:.8,max:cw-14,k});});
  }};
}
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
/* What the whole stretch comes to if it is squeezed into one day. Under five minutes of it is
 * a sliver too thin to see, and then there is no card. */
const rvInADay=r=>{const d=reviewInADay(r.sports,r.through);return d.min>=5&&r.through>=28?{...d,days:r.through}:null;};
// The key to a grid of days: beside other sports, yellow is only the days that were nothing but a walk.
const rvDayKey=(g,n)=>g==='Walk'&&n>1?'Only a walk':g;
const rvDoing=r=>r.only&&r.type!=='Other'?r.only:'moving';
const rvBlink=sec=>sec<90?rvPlural(Math.max(1,Math.round(sec)),'second','seconds'):rvHm(sec).replace(/m$/,' minutes');
// A day as a dial, midnight at the top and noon at the bottom, with what was done as one slice of it.
const RV_SLEEP='#9aa0b8';
function rvDial(p,x,y,R,rows,k,small,sleep){
  const c=p.c,at=m=>m/1440*Math.PI*2-Math.PI/2;let from=0;
  c.save();c.fillStyle='#2f2f35';c.beginPath();c.arc(x,y,R,0,7);c.fill();
  rows.forEach(o=>{const to=from+o.min,e=Math.min(to,rows.reduce((s,q)=>s+q.min,0)*k);if(e>from){c.fillStyle=RV_LINE[o.g];c.beginPath();c.moveTo(x,y);c.arc(x,y,R,at(from),at(e));c.closePath();c.fill();}from=to;});
  if(sleep){c.fillStyle=RV_SLEEP;c.beginPath();c.moveTo(x,y);c.arc(x,y,R,at(1440-sleep*Math.min(1,k)),at(1440));c.closePath();c.fill();}
  c.strokeStyle=RV_PAPER;for(let i=0;i<24;i+=small?6:1){const q=at(i*60),big=i%6===0,s=small?9:big?30:14,g=c.globalAlpha;c.globalAlpha=g*(big?.85:.35);c.lineWidth=small?2.5:big?5:3;c.beginPath();c.moveTo(x+Math.cos(q)*(R-s),y+Math.sin(q)*(R-s));c.lineTo(x+Math.cos(q)*R,y+Math.sin(q)*R);c.stroke();c.globalAlpha=g;}
  c.restore();
}
function rvInADayCard(r,D){
  const doing=rvDoing(r),head=`If ${rvName(r)} were one day, you’d have spent ${rvHm(D.min*60).replace(' ','\u00a0')} of it ${doing}`;
  const rows=D.rows.filter(o=>o.min>=.5),long=r.longSec/D.days,five=r.five<Infinity&&Math.round(r.five/D.days)>=1?r.five/D.days:0;
  return{key:'oneday',kicker:'In a day',bg:RV_INK,alt:rows.length<2?head+'.':`${head}: ${rows.map(o=>`${RV_NAME[o.g].toLowerCase()} ${rvPlural(Math.round(o.min),'minute','minutes')}`).join(', ')}.`,draw(p){
    const sleep=p.own&&r.body&&r.body.sleep?r.body.sleep/60:0,y0=p.lines(head,RV_P,206,{size:66,w:700,max:RV_CW,lines:3,lh:76,k:p.at(.1)}),one=rows.length<2&&!sleep,x=one?RV_W/2:RV_P+300,R=sleep?270:292,y=Math.max(760,y0+92+R);
    const key=rows.slice(0,6).map(o=>({c:RV_LINE[o.g],n:`${Math.round(o.min)} min`,s:RV_NAME[o.g].toLowerCase()}));if(sleep)key.push({c:RV_SLEEP,n:rvHm(sleep*60),s:'sleep (from your average)'});
    const gap=key.length>5?84:98;
    rvDial(p,x,y,R,D.rows,p.at(.6,1.6),false,sleep);
    p.text('midnight',x,y-R-18,{size:30,w:600,align:'center',k:p.at(.4)});p.text('noon',x,y+R+44,{size:30,w:600,align:'center',k:p.at(.4)});
    if(!one)key.forEach((o,i)=>{const Y=y-(key.length-1)*gap/2+i*gap-6,k=p.at(1+i*.12);p.rect(690,Y-28,26,26,o.c,k);p.text(o.n,732,Y,{size:key.length>5?40:46,w:700,k});p.text(o.s,732,Y+(key.length>5?34:38),{size:28,a:.8,max:RV_W-RV_P-732,k});});
    p.text(`Your longest outing: ${rvBlink(long)}`,RV_P,five?1188:1236,{size:38,w:700,max:RV_CW,k:p.at(1.9)});
    if(five)p.text(`Your best 5 km: ${rvBlink(five)}`,RV_P,1238,{size:38,w:700,max:RV_CW,k:p.at(1.95)});
    p.text(sleep?`Awake and not moving: ${rvHm((1440-D.min-sleep)*60)}`:`Everything else took the other ${rvHm((1440-D.min)*60)}`,RV_P,1294,{size:33,a:.8,max:RV_CW,k:p.at(2.05)});
  }};
}
// Every year squeezed into a day of its own.
function rvEachDayCard(r){
  const today=todayISO(),ys=r.years.filter(o=>o.n).slice(-16).map(o=>({y:o.y,...reviewInADay(Object.entries(o.by).map(([g,sec])=>({g,sec})),o.y===today.slice(0,4)?dayOfYear(today):daysInYear(o.y))}));
  if(ys.length<4)return null;const top=ys.reduce((b,o)=>o.min>b.min?o:b);if(top.min<5)return null;
  const doing=rvDoing(r),cols=ys.length>12?4:ys.length>6?3+(ys.length>9):3,nr=Math.ceil(ys.length/cols),w=RV_CW/cols,h=Math.min(330,(1216-346)/nr),R=Math.min(w/2-22,(h-74)/2);
  return{key:'oneday',kicker:'In a day',bg:RV_INK,alt:`If each year were one day: ${ys.map(o=>`${o.y}, ${rvHm(o.min*60)}`).join('; ')} of it ${doing}.`,draw(p){
    p.lines('If each year were one day',RV_P,206,{size:66,w:700,max:RV_CW,lines:1,k:p.at(.1)});p.text(`How much of it you’d have spent ${doing}`,RV_P,266,{size:38,a:.8,max:RV_CW,k:p.at(.25)});
    ys.forEach((o,i)=>{const x=RV_P+(i%cols+.5)*w,y=346+Math.floor(i/cols)*h+R,k=p.at(.4+i*.07,.9);if(k<=0)return;rvDial(p,x,y,R,o.rows,k,true,p.own&&r.sleepBy&&r.sleepBy[o.y]);
      p.text(o.y,x-8,y+R+40,{size:28,w:600,a:.75,align:'right',k});p.text(rvHm(o.min*60),x+4,y+R+40,{size:28,w:700,c:o===top?RV_PINK:undefined,k});});
    let x=RV_P;r.sports.filter(s=>s.g!=='Other').slice(0,5).forEach(s=>{p.rect(x,1230,22,22,RV_LINE[s.g]);x+=32+p.text(s.g,x+32,1250,{size:28,w:500})+26;});
    p.text(p.own&&r.sleepBy&&ys.some(o=>r.sleepBy[o.y])?'Pale slice: average sleep, not in saved pictures':`Midnight is at the top. ${top.y} had the most`,RV_P,1298,{size:33,a:.8,max:RV_CW,k:p.at(1.8)});
  }};
}
/* Every year's best over a distance, on one start line. The view starts with the whole course
 * in it and closes on the line as the first of them gets there, or a gap of eighty metres in
 * five thousand would be nothing to see. With two distances each has a track of its own, and both
 * show the same share of the course, so level dots are equally far behind. */
function rvVersusCard(r,V){
  const two=V.length>1,all=!V[0].me,years=[...new Set(V.flatMap(R=>R.rows.map(o=>o.y)))].sort(),n=years.length,who=R=>R.me||R.top;
  const share=Math.max(.02,...V.flatMap(R=>R.rows.map(o=>o.back/R.m*1.07))),names=V.map(R=>R.name).join(' and '),same=V.every(R=>R.top.y===V[0].top.y),place=V.map(R=>who(R).place);
  const won=V.filter(R=>who(R).place===1),last=V.every(R=>who(R).place===R.rows.length&&R.rows[0]===who(R)),R0=V[0];
  const head=all?same?`${R0.top.y} beats them all`:V.map(R=>`${R.top.y} at ${R.name}`).join(', ')
    :won.length===V.length?'You’d beat every other you':last?'Every you since is quicker':won.length?`The quickest you at ${won[0].name}`
    :!two?place[0]===2?`Only ${R0.top.y} is quicker`:`You’d come ${rvTh(place[0])} of ${n}`
    :place[0]===place[1]?`You’d come ${rvTh(place[0])} in both`:V.map(R=>`${rvTh(who(R).place)} at ${R.name}`).join(', ');
  const far=v=>{const q=+(v/(unit==='km'?1000:1609.34)).toFixed(1);return unit==='km'?`${q} km`:q===1?'mile':`${q} miles`;},off=v=>two||v<950?`${rvInt(Math.max(1,Math.round(v)))} m`:far(v).replace(/^mile$/,'1 mile'),D=share*R0.m,near=D<950?`${Math.round(D/50)*50||50} metres`:far(D);
  return{key:'versus',kicker:'You against you',bg:RV_INK,ink:RV_PAPER,alt:`${head}. ${V.map(R=>`The best ${R.name} of each year on one start line, when ${R.top.y} finishes in ${fmtPRTime(R.top.sec)}: ${R.rows.filter(o=>o!==R.top).map(o=>`${o.y}, ${off(o.back)} back`).join('; ')}.`).join(' ')}`,draw(p){
    const c=p.c,y1=two?452:400,h=Math.min(92,(1190-y1)/n),y0=y1+(1190-y1-h*n)/2+h/2,t=p.at(.5,2.9),said=p.at(3.2,.6),sq=two?11:15,dot=two?Math.min(17,h*.27):Math.min(18,h*.32);
    p.text(head,RV_P,214,{size:70,w:700,max:RV_CW,k:p.at(.1)});p.text(`Your best ${names} from each year, all on the same start line`,RV_P,276,{size:36,a:.85,max:RV_CW,k:p.at(.25)});
    years.forEach((y,i)=>{const on=V.some(R=>who(R).y===y);p.text(y,RV_P,y0+i*h+13,{size:Math.min(38,h*.5),w:on?800:500,c:on?RV_PINK:undefined});});
    V.forEach((R,j)=>{
      const wide=(RV_CW-122-(V.length-1)*44)/V.length,x0=RV_P+122+j*(wide+44),x1=x0+wide-sq*2-4,gone=t*R.m,left=gone-R.m*share,X=m=>x1-(R.m-m)/(R.m-left)*(x1-x0);
      if(two)p.text(R.name,x0,y0-h/2-26,{size:44,w:700,k:p.at(.4)});
      const lh=h*n,ly=y0-h/2;for(let q=0;q<2;q++)for(let i=0;i*sq<lh-1;i++)p.rect(x1+2+q*sq,ly+i*sq,sq,Math.min(sq,lh-i*sq),(q+i)%2?RV_PAPER:RV_INK);
      R.rows.forEach(o=>{const Y=y0+years.indexOf(o.y)*h,on=o===who(R),win=o===R.top,at=Math.max(x0,X(gone*R.top.sec/o.sec)-dot+2),size=Math.min(two?30:32,h*.42),s=win?two?fmtPRTime(o.sec):'':off(o.back)+(two?'':' back');
        p.font(size,600);const w=s?c.measureText(s).width:0,right=!win&&x1-14-at>w+34,gap=right||!s?0:(w+22)*said;
        c.save();c.lineCap='round';c.strokeStyle=on?RV_PINK:RV_PAPER;c.globalAlpha*=on?1:.3;c.lineWidth=on?two?9:12:two?5:7;if(at-gap-22>x0){c.beginPath();c.moveTo(x0,Y);c.lineTo(at-gap-(gap?22:0),Y);c.stroke();}c.restore();
        c.save();c.fillStyle=on?RV_PINK:RV_PAPER;c.beginPath();c.arc(at,Y,on?dot*1.33:dot,0,7);c.fill();c.restore();
        if(s)p.text(s,right?at+dot+16:at-dot-14,Y+size*.36,{size,w:win?800:600,align:right?'left':'right',k:said});});});
    p.text(two?`How far back ${all||!same||who(R0)!==R0.top?'they all are':'the rest are'} as ${same?R0.top.y:'the quickest'} finishes`:`Where ${who(R0)===R0.top?'the rest are':'they all are'} as ${R0.top.y} crosses the line in ${fmtPRTime(R0.top.sec)}`,RV_P,1246,{size:38,w:600,max:RV_CW,k:p.at(3.1)});
    p.text(two?'Each at an even pace, and only the end of each race is drawn':`The last ${near}, each at an even pace`,RV_P,1294,{size:30,a:.85,max:RV_CW,k:p.at(3.25)});
  }};
}
/* The same way round, every time it was gone, laid over each other in one frame. Shape and
 * count only: nothing on it says where. */
function rvLoopCard(r){
  const L=r.loop,g=L.g,word=({Run:'run',Ride:'ride',Walk:'walk'})[g],last=L.acts.reduce((d,a)=>a.date>d?a.date:d,''),old=r.all&&daysBetween(last,todayISO())>365;
  const S=r.spot,spot=S&&S.n>=20&&S.n>L.n*1.2?`${rvInt(S.n)} of ${rvInt(S.of)} outings went past the same spot, over ${unit==='km'?'a kilometre':'a mile'} from home`:'';
  return{key:'loop',kicker:'Your usual',bg:RV_PINK,ink:RV_INK,alt:`The same ${word} ${rvInt(L.n)} times: ${rvShort(L.dist)} ${rvDistUnit()} each.`,draw(p){
    const f=p.fig(rvInt(L.n),RV_P-8,350,{size:250,k:p.raw(.1,1)});
    p.text('times',RV_P+f.w+22,284,{size:50,w:600,k:p.at(.5)});p.text(`the same ${word}`,RV_P+f.w+22,344,{size:50,w:600,k:p.at(.6)});
    const h=665,y=460,sets=rvOver(L,RV_CW/h),k=1.7/sets.length;
    sets.forEach((s,i)=>p.route(s,RV_P,y,RV_CW,h,p.at(.4+i*k,1),i===sets.length-1?{w:7,c:'#ffffff'}:{w:5,a:Math.max(.12,Math.min(.55,4/sets.length))}));
    p.text(`${rvShort(L.dist)} ${rvDistUnit()} a time, ${rvInt(rvDist(L.mi))} in all`,RV_P,spot?1190:1212,{size:42,w:700,max:RV_CW,k:p.at(1.8)});
    p.text(old?`Not since ${RV_MONTHS[+last.slice(5,7)-1]} ${last.slice(0,4)}`:`Last on ${rvDay(last)}${r.all?' '+last.slice(0,4):''}, in white`,RV_P,spot?1240:1266,{size:34,k:p.at(1.95)});
    if(spot)p.text(spot,RV_P,1290,{size:34,max:RV_CW,k:p.at(2.1)});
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
const rvTogether=q=>{const d=Math.round(rvDist(q.mi)),h=Math.round(q.sec/3600);return[d&&(d===1?(unit==='km'?'1 kilometre':'1 mile'):`${rvInt(d)} ${rvDistUnit()}`),h<1?rvHm(q.sec):rvPlural(h,'hour','hours')].filter(Boolean).join(', ');};
function rvPeopleCard(r){const top=r.people.slice(0,5);
  return{key:'people',kicker:'Good company',bg:RV_SPORT.Walk,alt:`Out with someone ${rvPlural(r.social,'time','times')}, most often ${top[0].name}.`,draw(p){
    p.text(`Out with someone ${rvPlural(r.social,'time','times')}`,RV_P,214,{size:72,w:700,max:RV_CW,k:p.at(.1)});
    let y=290;top.forEach((q,i)=>{const size=[124,98,80,66,58][i],k=p.at(.4+i*.14);y+=size*.95;p.text(q.name,RV_P,y,{size,w:700,max:700,k});p.text(rvInt(q.n),RV_W-RV_P,y,{size:size*.7,w:400,fig:true,align:'right',k});
      p.text(rvTogether(q),RV_P,y+size*.2+32,{size:28,a:.75,k});y+=size*.2+50;});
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

// Sleep score and resting heart rate, from Garmin, so as private as the body card: it is drawn on
// the owner's own screen and never into a saved picture, a video or a zip.
function rvSleepCard(r){
  const b=r.body;if(!b||(!b.score&&!b.rhrFrom))return null;
  const rows=[];if(b.rhrFrom)rows.push(['Resting heart rate',`${Math.round(b.rhrFrom)} to ${Math.round(b.rhrTo)}`,'first 30 days against the last 30']);
  const so=r.partial&&!r.all?' so far':'';
  return{key:'sleep',kicker:'Only you can see this one',priv:true,bg:'#2b2f42',ink:RV_PAPER,alt:`Private: average sleep score ${b.score?Math.round(b.score):'not known'}.`,draw(p){
    if(b.score){p.fig(rvInt(Math.round(b.score)),RV_P-8,360,{size:250,max:RV_CW,k:p.raw(.1,1)});p.text(`average sleep score${so}`,RV_P,470,{size:52,w:600,k:p.at(.6)});p.text(`over ${rvInt(b.scoreNights)} nights`,RV_P,530,{size:34,a:.75,k:p.at(.7)});}
    rows.forEach(([l,v,s],i)=>{const y=640+i*200,k=p.at(.8+i*.16);p.line(RV_P,y,RV_P+RV_CW*k,y,.4);p.text(l,RV_P,y+66,{size:40,w:600,k});p.text(s,RV_P,y+112,{size:30,a:.75,k});p.fig(v,RV_W-RV_P,y+104,{size:86,w:400,align:'right',max:470,k:p.raw(.9+i*.16,.8)});});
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
function rvPlaces(held){
  let names={};try{names=JSON.parse(held)||{};}catch(e){}
  const at=v=>(Math.round(v*100)/100).toFixed(2);
  return q=>{const n={};q.at.forEach(([a,b])=>{const k=names[at(a)+','+at(b)];if(k&&k!=='Unknown')n[k]=(n[k]||0)+1;});
    const top=Object.entries(n).sort((a,b)=>b[1]-a[1])[0];return top?top[0].replace(/^City of |^(Greater )?(?=London)| (Prefecture|Province|County|District)$/g,''):'';};
}
// A trip is called after the places in it, busiest first: "Girona, Banyoles". One spot in each
// place is looked up ahead of the rest, so a trip whose own spot is not in yet borrows it.
function rvTripName(held,away,acts){
  const of=rvPlaces(held);
  return t=>{const names=[];reviewAway(t.acts,acts).sort((a,b)=>b.n-a.n).forEach(q=>{const near=away.find(x=>x.acts.includes(q.acts[0])),s=of(q)||near&&of(near);if(s&&!names.includes(s))names.push(s);});return names.slice(0,3).join(', ');};
}
/* A new device knows no place names, and they come one a second, so the places these cards
 * need are asked for ahead of the rest: one spot each, the busiest, is enough to name it. */
function rvUnnamed(r){
  const names=placeNames(),at=v=>(Math.round(v*100)/100).toFixed(2);
  return (r.away||[]).map(q=>{const n={};q.at.forEach(([a,b])=>{const k=at(a)+','+at(b);n[k]=(n[k]||0)+1;});
    const ks=Object.keys(n);return ks.some(k=>names[k])?'':ks.sort((a,b)=>n[b]-n[a])[0];}).filter(Boolean);
}
/* ── BETWEEN THE LINES ──
 * Not how far or how long, but what the routes say without meaning to. The figures are in
 * calc.js under the same heading; each gives nothing back when there is too little to go on,
 * and then there is no card. These sit in a part of their own after the numbers. */
const RV_BETWEEN=new Set(['door','turn','land','daylight','temps','still','tenth','twins','emoji','like','hand']);
const RV_ORDER=[...RV_BETWEEN];
// The numbers as they were added, then these in the order above, and the finale last.
const rvOrder=cards=>{const mid=cards.filter(c=>RV_BETWEEN.has(c.key)).sort((a,b)=>RV_ORDER.indexOf(a.key)-RV_ORDER.indexOf(b.key)),end=cards.filter(c=>c.key==='finale');return[...cards.filter(c=>!RV_BETWEEN.has(c.key)&&c.key!=='finale'),...mid,...end];};
// The page in the same two parts, each of which plays from its own start. The finale ends the second.
function rvParts(cards){
  const all=cards.map((c,i)=>[c,i]),at=all.findIndex(([c])=>RV_BETWEEN.has(c.key));
  if(at<1||all.filter(([c])=>RV_BETWEEN.has(c.key)).length<3)return[{name:'',cards:all}];
  return[{name:'In numbers',say:'How far, how long, and against every other year.',from:0,cards:all.slice(0,at)},{name:'Between the lines',say:'What the routes say by accident.',from:at,cards:all.slice(at)}];
}
/* Loops that look like countries (reviewLookalikes). The outlines are Natural Earth's, which are
 * in the public domain, thinned to seventy points: the ones people know by sight, and each as three
 * letters a point on a grid 480 a side. */
const RV_LANDS={
  Afghanistan:'Uv4WuuXXYYuoZfCZuobAEbAKcI9d2Yd2SdXQdHjdepfPJgeqh9nh20iHTj9ciHPiebhmMg9ieemcuEdWgcWZceBaeIbGqZtaZWCZW4YtHYOMXduWdtWtKWOKVOPUW5UVrUGLQdhPlXNtNL9BMm7MWkL1sL9pKf5LHuKXUKXcKn9LAOKuxLXlLvBMQ6N2oNfSOIBOuwP2nQXkRQ1RvDTAfTXy',
  Africa:'TVaT8ST0rS8qS8vSloSOmSWXRHJReZRWqRWzR9nQX3PmhO2ENPYMPZKunKAUKAWJfZJfbK2pJnLJQAJvGJfvKQYLg5LvhMgCMvlOB9P3ORYGS3DRncUIJVAcXPtYuoZAEYufYPmaP6bePbOsc1Ye1Te1Qd1GadsaOKaGWalJastaVbZ0aZFtYNdYNXXkiWcwUVHU85U8B',
  Algeria:'ZfYZIHZPzZPvZXZZPlYfDYfBYuaZHmZPSa9qaWoaP3atsatgalsatWaWEb15bGScVqcsxYdMX0VUdLUNtUVfUNzT8dSVzSW2N9eJAGJASKfULASLIEMIBMfUNuyO2jNnGNv4OXoOnKQIEQIGQQ1Q2qPvBPndPIiPvRR3DRQRRniSfxTvOUIdV36W32WXyXfiY2uYQ9YQAZ2q',
  Argentina:'a2CZHDaOkaGwallZdtXGjWGoW8oV8pU1CU8mUVxV0yV8dU8hUddTt6TVhSVjS0eSdFTNfT86TNZS81RkfQsSRFfQV2RN8OV6O83NVLN8GNsoOdXOtDOOIP8mOW6OGnOWZOu1PP2P22PeqPexQA3PfTQAaQIYRQPRIySBFSJ9TBTUQqUgFV3ZVo1XIha2pZI7bfCcPlcXdd2bdA8bf6',
  Australia:'YnAZADZucaX1bu5cOsctreGkeW1e8adGDcVTbNlaVTZl7Z0aXlDWt6WdlW12W19VOLVtWUdvTteS9LPOxO1gM1nKu2JPCJmcIPtIn5IXfIuqIXlInRIv8KIRMfcNQBNQGNnXO2wO32OnTOY4PQNQApQXwQnTRQ9RvKT32SfsUIRUnRUv8VAeVQ7UXiXHpYIH',
  Austria:'CAbCXyCAnD31EnFEfRFPxFfaHPwI2ZJ2WKfHMPhMXWNf8OPbOf4OuUPetPmlPA6PPhOfOOuwR2hRXpSPzSnOTQ2TfSWAIWXdX2cXIHaXSbPZcezdHjeepeuEeWqfeFfGtfOXeGqdWRctgde5dtVddxctTd0vcVxbO9b0oaGNZ0uWtGVdhNWgMHSMPIKuKImhIPSHmcFmoFHwEXODXWDPpCPv',
  Belgium:'RQGSQASXvSQFTAlTv9UfgVIIVnGWIJWn7XPkY2RZ2PZmkaeub9oaeda1naHCaePc9Ide0d8ydGheGXeO7dGLcsyclHc0qbO1adNaVUbNUasOZ7yXl0W8UVO3V8iUtIVGjV1HUOUU19TOOSGhR1JRGwQtmR9OQP1OmPOHONetM2HLmpLXVKnCJATHflHfsHB4LQcMB6MQTMfuNY9PXvRAg',
  Brazil:'MIoN3EOB1NQiOYLPntQB6QQVQAvQnWSQDSQGU2tUvFVnCUI6VALVXUWADVufWn0XHyYf3YewZPSbHYe1ge9DcGkbtXblQalBa8OYdUWNxWNjUVLVNeV0STklTsaTd9RNvTVlTdZT8eTGVSdoSORRGmR9DRWYR1jQ1nPmUNHmN2TLHyKAJKAQJIBIfWIIQIvKKY1KvTKYOL3MKgDM3P',
  Bulgaria:'e8WddYcO6bOHZ16YdmY8nY10X8oX12XOAXGLWVqW0sU8hT8qSdtSONRGpPluPWOO9BMm1MOkLWZLu3LHVKPNJXJJmoKA6Jn0JusKn6LnEK33JYGJntKQdKYSKnyM3HLQULYAMfrV2RWABXfFamtc2Dd9rdeqeHReu7gHGg9Nfm4fH8eeOdtodlndGncGid15',
  Canada:'Lf4K2iJXgIQ7IQqKB9LnvKnsMIvN3HNIoNQVQAmQAhRfcSXgSIJSv5SAdVPqVPuVujWfLVfXWINXXVYI0YPcZ2XaHsaA0ZA3ZXDYf3YPTXHqYXDYHeWXFXPNWHUWmBZtaatBalkbe4b9YcWjdm2dtXelmfGtgOAhO3gVlhO1hsqgdGedOdG6dFyZsXZspY8fX8iW8sNm8NHJMP9M9sLet',
  China:'VlGUdiT10T0vSOERlhRGiRlwQWeNOxK27J2GJADHAYGnUJfjJYBKfsKvVM3BMg2O35OIPQIDQn4UXFWPRXXCXXIb2BaPZZ2PZfFamwb2cdXTeHhfenfmShWqgmCfmFfeLbWbbtya1iaeIc9Dae8btLb19btHb8mbtCblLZVcY8TWl7WVj',
  Colombia:'Wg7Vg8UYITY1UQCV2iUuqVfCYXFZelceac1XctVc1Cd8nddYdGHclVc0zbW3bdkZ1AZ12ZlUa0tYdiYdZZGCZdIYkUYFbXcuYd4XFzU8PT0xS8pRGmP1YOeINHAMmHKmZLPJLPQMevNmpN2RNPmN2iNXjNAaNIPMY5MfvN37NYANIoOAsO3GQ3IQBCPvhRJ3S3URvhSJ2TgBW3VWnwX3N',
  Croatia:'FAzGnXHQKJIQKIXLXmOI6O2iOQ0O2rPnLQ2tPnfSAxSvPTQWVflYXRb9pe1qfWtgmLgWlgtlhe8hOYjODi14hdmhlKh0ogGPfW7c98b99aH2ZWXXeSWWsVu6UWxTHLRX9QevQP2SGwTGVXNPYNHYUsaEzZzRWNMTkuRdHRVfNWPN9GP1PMWtM21LmtKICJ2oHHwGfFFXpEvS',
  Cuba:'GBbIvvJYYLvgNB0PnYPflSPoVA6a9PatraOxatucWPbOhc1Kclqe19dtMeW5hdUjG7jskjVSjsej8BjFrnFYozlqcLqk0qEzoMqm7NlzilFBh7lZkuaVVcdKc8WXtNW9BVeRV1rS22Nn0MfUMXiK2sJIYIvEGAyF3PGnsGvfGBHBw38vw6R45oD3Yk3Yq1w81oR4R84Br5gx9RPEwC',
  Cyprus:'OfkOnQPv1RXaSPlTfHVI0XHxYPaZmjamhbX5c9gcH9cOsdOvf1Wg1Rh1Ri99itejWRk97lGim1CmGcmlQklVilchWDgWHd8mbGUZ8mX17VtRUtRUGcUGWU0wSlYSGkROdPOiOH2KuAJuIJHjHXqHIjIvHKQILvONfq',
  Czechia:'hVtgVwet7edUdGBcGCat3aG9a0lYdfY0uWlVVtOSlxSWIRtZRWEQlnPe5P98OtiN9XMmIKmiKPUJuaInAJIFI2zHfvIIXJQNKvILAqLnYMY6MnZNIcQQJQ3BR36RITRffSfeSnUTnOUAVVXbWfBXf9Y2MYA4Y2HXPUZ1taP9a24b1yc1od9XdHDceSctudlzeOkfOagOUgW9hOE',
  Denmark:'W01VNMTNQT0FRVPQFzQ0gPlJQGJPtQNH4NmVNHkNXoOAXPfMQHzQfORPySPzTAJTQCSfmS32QnFPv2PAWO2xOApOvRQ3HR3DSIhTfqUQKV37XIuYvbaIuansZvXZvSaQIaIIZ2ZZ25a9dc1lcWdc1UbWSaOiZm6ZWaZ9JYOQXWFWtVXW6WtKVGPVdMUVOV86VklW0CVsP',
  Finland:'RI6QnIRAjQftQnkQQWQgCPgQOgXMwLNZ3NZ7OBrPBaQJERBUSJ5TJATgeUJSVw9XYeXo3XBEXIvWgAX3NWg0WvNXnWYXpXPrYerYHaY1qYeTYWeZGwYWMaVuZlFVsZUFsUFxU0OTVSTFtQVSPsgQ8FPl5PG3PNvNt6O8yNWeOHFO1pP1oPHQQejRmgSmeSmsS2VRup',
  France:'c1hb1jZOiaeCb91alkbGbaW3b0xat4c0hbl6ZdHY0kWGOUt2V8NTGESlLRGVR8iQ12NlnNtaNOfNlwOOyO9UOPEPHGOHXOX2OPSNPaMuhMfJNPmMI8MPvLnGJQDIvJJQKJ38JY6IfxLAuLvGO2uNIlOAxOQMPvEQnTQIWQQJSfpSnlU3FUQNV35Vv8WfZWfUXICXfUXn7YmyZueaf0cmYc1r',
  Germany:'SVkQlSQVuP10P8wQ1QNWfMu3N9fMPJMuPM2QMXRMfHMARNXeO2kNXsO2sOITOAsOQTPndQ33QQKQfjQvORvJSv8RY7RQUQvXRYKQvkSg7TQVT3DVAnUvAVnLXv9ZuuaAHamwb9zaX9bPEbeYbOyc9Dbe6atib1PYWOXlwXGtX1SXllXWDY14a0iZstZNwZG7Y8LYd5X8GV8HU0fTdLTGC',
  'Great Britain':'TddRlPQ1AOtRO96QWPQeQPOxQHJSmCSmHTOvSmJT9qSX7Rf8SujPAQOurOPyPQCPB1OIhOnpNvXNAmOJ7NQoMQxNBTNJeORNNwUOwfSogSZ3QwFQYqSJIVJ3U3BSIfTfmSAmRIbUnIVn4WesZ1hZWQXtpZlmZGcbOFclHcVWa88c7ybFZZcqWFsUsaSslS0XRVNQNmOVTNNoQO8SdV',
  Greece:'ifCjmgietimThmNduXYXTZ2EauBYPSZHPXHjYHTX9oWmjVADVI5UALU2IWtnW9IWH9VHEVtmTtnZO3ZkwZNeXdVVlHXVOWFsUVdWFIUV8TciS0SRFoQdBQ0cQO2OGlPGtR1NV0sWGPTGnPeCP1bOWXMmVO9gO9lMerJnFKnAL2qMQ5NvKNfzQ36RfvTfmUnbZnPbXoePfh2Ii2JhfG',
  Hungary:'e9ueX8euFfWvfmMgWngtuftqeeOdeIdeEcOYcGlbdublbb14atDa0tZ0xYdfY0yX8jUlgTGeSlhSGgRGjQORO1MNGzMH7KeiJHfImnIPiHn0II3J2XJAMIuwJ2oJfYJv6JnPIvGJY1KIQLINLAjLfoMIWNv0RXXRnASAQUI5Un8Vn0XPlY2dZPoaAEbXQcXD',
  Iceland:'af5cf4bXDcX5c9gd9dd1ketqf1HdtNd8vcdjTlNQORPtdPOdOH5L1iKu9MHJNegMHTNHcM28LPbIPlI2cMfCMumLI8MnDKQCIITH38IQIHnkJfrIQVJ3FIYNJIpJIvLQMKQdLQbK3UKQmLYSNnXNnLNAcOPjP2hPn6QQARuqSAXTQ2UudUXgWACXAIYXSYPtZ2e',
  India:'KARMfLLQFMAoNQEQIoPBFPBQQgJSQoTQbTfsSvQTIVVAUUPsWf4b9ebHabuIc9deWjeHMgmOi1piHBj9MitjhH1gOVflofOLelpeGmdtdf1Tcm9ceWbWtbHKc1hb9Qbm6c1Gbe6bGob99a8yYlkWGWUW1U89TNbTkmT0JS80RNeOeFO1wOPPNf1NX8M9wKuhMADLAFKPtKn9',
  Iran:'TXmUPzVAXXARYI1ZXPaewbX7begamBbH7atpb92c1Dc8sb8lcGDdG6dFwdscdd3cFpbkfakmZ88XG4WdaW0sUO8TOES1DR1KPP4OmLO9iO1tNWvN9lN9rMmdMuVMPeL2ZKuuKIIKQ9L2wKvHLAnKAuJQjIvnJJ6IoJJBXJR5KQtLBKNBKNQlNIzNQhNBBO3JOIfPQIQXrRfWTfQ',
  Ireland:'XQXWArUndVQGTvFW2bX2WYIAZf3bPQamdbtTaGLasyYdYYO8UGJStCT8YRO2NVxOdnMONOOTLWLLOfNH0LOsLWgNm4NHEOHIRWgQeYQ1kN9dOmRPXAQuPOmpNPkNfHMXcMPzNuvNIKOXoOXrNIRNQMMYHOYDQAmQfoSQASAlU38RYKT3PTQqVo2WB9VnnWQZWIzXBHYQb',
  Italy:'HgVJYdL3lMIvNBPNgIOgFP3PP3ZPo0PvsRBGRo3U3SUYGXfjWvAXXqXAXYAJWXjUIFUAPUukUABUXCXOzYOXZlVbGHddMd0Uhs3j7HirdhcPfN8eUdfrdfzDebxeU3dMAcMHdjpcUracqaFnZFpZVNYVTXlCW8ZSlyRWbRePQ1wPHvLnLK2jInGJAeHQLHYIGgDHvlH3i',
  Jamaica:'Un0Wf3YX9ZHba9lbtydH2iVzkG0kd6jFshVTfsoeNzdlKc8icVzbtJb16aGVZVwY8nXdvWtQWOOVdfUW7TGoReDOeQN1oLuMLPSKA6IuwIXkFAlEYCEg4FnuGIvIB2JvTKfzLYERuxTPr',
  Kazakhstan:'WOGUlPUOFTW3T94SOiQOoO1zMHWMH2L1lK1kK1sJ9jIXCJHeJHlKPRKPdJ2VHmzHI3H2iG2sGIXGfqHQEHQJIncKXyLQ3LQ7MAVNXjOn4PfIQALP2kPfVPnKQQ3Pv7PvDSXpVAYWIDWXYYHvYA6aPaaA3cWjd1ldWeem6g1Lh1JhWBgOPgGVeW8eGNcODctAd0hcdLbsyYdkY8fX12',
  Kenya:'LX2Lf6LucMACMfEMn1N2XNXXNXZNurNuuNfeNXuNQEN32MvLMncMfwMnkMB5MB6M3MLnyOYeOYdOgMOvrPYXPgEPYOQB0S37UfUXfFY2VYPoaPnbAAcmobeuamcalac0oc0mbO0b8Vat1alGadWadSa8PZdRZ8RZ8OZ8LZ0XYdHYNjY88Xd2XNVX82X0GX0GU0kTlITVpTlMTdhLuF',
  Libya:'KArKY7KvPL3BKvWL3ILInLg4MQaMQiNQbNvYOYHPYBPvNQfoQvFR2uRIMRnISXjTn6UAJUmxVHtVueWPhWPjWI3WAMWI9WfQXXgXuuYAPYn7Zn0Zuha2Qaf7b2Kc2FcHgbuPc23bejc1mc0EasYasSReEPWTOm7N1nMPDLX3LHZL25KuOKf0K2QKACKXSKXWKPrKfPKXtKIVJvM',
  Madagascar:'ZnzaYGbAVbfMbXUb2QaXba2caPZaHkZuUZXAZejZP7WOAVdKUscU0KSsdRVNQkvOVjNlTNliN99MtoN1gNP3O1pPHaPPTOubOugOXaOQ6PITPQMQIZQvKRAnRfmRvJSvGTQBTAkTY2UQJUnTUnYVIdVY8VY3WArWY4WAwWg1WQZWYMWg7XB3YIqYYSYJ4YYZZ3d',
  Mexico:'EC1GgtKgQNnyNo2PgARQNRvBTAWTv5VAVXHmXepZmNZ1Ob8RcdFesffsZgkuh8OkdFl0Pk0FkFijsIjctiNJgNRgNMg08gztfcjf7Wckhd7scFkaVFStOQm2QWcR1cQeQR1kQPDNukMusN2fMXgMfYJYOIYmGZ1GoFKAkLAJMPbLmoLPgJXkJITIQOHvOGQeHQZHQgFgV',
  Mongolia:'GAzGYGHQSIIlKIlL3AM36MQENfeOnHPXoPfbPITQAqTAWTI8UAGUuhW2RXHpXmjYPRYPOZ22au8cmKe9df9Vg1hgHAfGwfGtfWLgOZgtUhGmhtUj11j8ggtJgtHg8ofODeOGdVxbtNbW1c0sb8cadYZdYXGRVdfVGSVGUUW1T8vSWHNtrN1wMPFLPPJ2MImwJALIXoHfgHISGQM',
  Morocco:'fn9gfFguKhHPi1lheVhmBeeceHKcu8cmFd9Rd1fcWgaeQZeMXmBXOtWOyTWeTGiS92ROWQWKPWROOiOWONlnN93MOHL8jKlOJddJ0XIFxI0NDdODt0Et8FGVG19FdtFlgHe3HtjIePKHCL1uLPCO1tQ9iQemReuRf0RHrRPnSIASQ3Tv9Wv9Y33Ynna3Fa3AbISbnQd2sdfZeQ4efT',
  'the Netherlands':'VsKUVBTsYUVOUslUl6TlDT0rS8eRdhR14QdyQ8wPdyP96OWJNlvN99NGpN1KL1ZK1aImDI1rIedJeZKP0Lm1MWVL1jM1gKmULX9M9wNf7OnNPIUPv9QnPSQDTQLVIaaILbAPcPmcPSbWra1wZeba1kbH7bWYbOgbGsZlpZlmaGgZtNXlfWlnVe2X0nWG5WdEVVQV8CW7z',
  Norway:'cYGbfoZYHXfsUn8U9cRmKSddR02PkxMclKcsJFxKNyIlCL8nIlMIeALtWIlxIWkKm6ImLMWpKmRLuGNHKN9sQmTOX7SfCRfHUAUSv2TfkVvEUfpWAlVQYWg5X3AagQbJ0cBObnvcYceIydQvg3PhgSj3YiB4lQkmAsmvZoY9pfemvGpfNnAKnQ4lY5i2jenVdnm',
  Pakistan:'fPlfmrfA4dmqb2Zb2QbXMbA5b9yc9kd9dc1qc9Pa9HXtTW92Ve8UGlUGgV8oV8gW0oWdEUdJT8RT0cS0dR8UQdhPtHPGkP1EPWBMloLlvI1cIP4KP2KeeJmTJmhIXLGv0JPkLuaP9yPPgQAER2QSAETHrTueUANVPsUnJWfSWXpXXuWneYIicvEe2oePrf2a',
  Peru:'aPhZAIWAIVf9VmpUuYUuTUXCW1pVeWWtvX9KYWUZWWZOUatPc8WblEbdLbsjbFubVJb80bNOc04akUazuaUuaN4ZcaYNIY09St5RlYR1FRGoPHLNfCLv9KAuKYCJvgK3VLQpLgDLBDLB9MQYMnhNIeNnhOItOYMOvfQg8SIySgNSBVSoEV3MW34YvAaAVZI6Zn4',
  Poland:'blhblccdecO8cdWbNxa0YaFqYl1YVaY8NX0hWdRVlHV8UUdWUdaU0yTVvT8hSOQROYR93QlsQtgQGxPH5PWVOtkO9POWhOHFNmGMWuMPELuHLuELX0LuNLeyLPVLA9LPiL2bLAPKILKnRKY9LApL3AKQTKQVKniO39OnhRY7S36SnUSAnSXwTAaUQ3aPdbPTcHFcH7bOratnbltbe2',
  Portugal:'QYnRJKSgYTJCSvrTBIUBHWQbXIpXYNZnha38aAjbAebXnYXbYufYmgZ25Y22YedYHFXeSVu3Wm6XOZY8yY17X12WddXl6YNoY0UXNkWFsW0HWNDUUxRFkQ82PkmPVIQNmQO0Q0wQOQQ1IR1DQOZOe8OWYPWYPmDQOzPmEP1ZO1bNWfO20NuKOuPQHzQAMQvAR39QQqQgMQBPQ3h',
  Romania:'be0btSd15d17dGaeW4fGRet2ddZdlPdVwdGQdO7d8WdGGclBcdCbl0bG4asuaVgZlFZ0rWtBW0sVGOPlpP1MOtfPGxOWZO1hO9TOWiOeTO1oN1oMedLPHLmXLHcLeuKXJJufJunJn2IfXJIGJXjJv0KnDMvKMvNNYBOIePYDQIcS2yT2vTnHVAWWnCXAWYAUYn9aHgbPCbmHbOlbWMbOb',
  'Saudi Arabia':'c8MYt0Xt0XGCX8OWl9WdPWNyV0oUdbTGQSlUSVzSO8S0rRW4QtQQGpPm2P1fOeSO9ZNuENuLNHoMfAMHxLuoM2ZLutJfxJB0JAzJQfKg4LB5LQcMB6MQdMnsLgMNvnO3YPQgRIgUASXAEXPeYHqYeyYewZ9sZ27ZHZa9gZuCa9ca9aa1qaWfb1YbWWbOkbeDbeBclgfVxfdig8ZfNo',
  Somalia:'JspJsrIVvIX5JPOLA4MuVNA0NXINmnOuYPuVS9rV2KZPqbnObnxcnvdQfeYNfQdfnvgB9hIngvPh2wgv9gnOhAchAehfahfZhAbgXsgI6fHzeXKduYdXAcPHc9gc1rb1ia1bZOlWlnUlfUGeS19QdqOW0L0jKNs',
  'South Africa':'ZQ8c2gcHxcmlcmSc9mbuHbHSbP8bu0cWictwcu1e1hdOgc1LadsXVwVtAUlTUVwTlVTVyTGUS16QWCPWCNtXNGlMGrM1QLeCLeFLH1LGyL1YL9MKP4L1qKuFJmoJI3IfUJ2kJAYJQ3JnEJutKn3MHxMfFNAENAwNnZOIOOATPPtQfSRIJRfYSICTPpUI3UuwVXgWASWXoXQ4Xv8',
  'South America':'UIcVIPWQ6WIAXXgY2VX2QXfAYA3YubZuUZuPbeodP4deQc9GbGbYOMYOCX8bXVvWO1V0rUtEUlOVVhUsvTO0TNtSGDSspSNrS8GRNlS0MQsaQklR7xQ0CPczQ0FPNWPsWP0KPVJOdCP89Ol4PG2ONuP0hP8NPVhP8qQ1HQPFOA6MQ8MvHMQONnmNgGOo6Q3aPvgQYYRIuTYHTB3TvRTfu',
  Spain:'XAPXn3Xn0Y2VaHjbX9bewcmZd1yf9Yg9Wg9Ne9IcH6beKc1WbOmZlna18alUZOCZ0kY0oXO2WNuVsyVNxSVuS0rR0uQGKPVvOtMP8vOtQO1MN1OMtmNttN9XNmQMmfNmeNmlOA2NulPAMOfQOXlLnOLY1KY1KfuKYEKAzKInJntJvgLYPLYSMYRNg3PvRSITTv9WAR',
  'Sri Lanka':'PRKQgkR3xRw1U3PVAqVQEW2uXAMXI3XHyY2OYHqYeoa9RaH5aWWb1Mb94bWBbVxbO7alAaNrZsoYG1Xl1VdJU8JSdNR8WQ0yPWBP98OWdOA2NXjNfZNv9NuwO2fOAQOXxP3AP3KPvhQ3XQBNQ3qQgWRYeSBNRvwRBXPoPPJUPBmPJZ',
  Sweden:'NlcO8oO91P1NOtvPHAPWkOefOfHPPrQunQuuQPzRQ9RQQSY9SQTTYKTIxU3ZUgLVJ0VoAXgEYBMXvvYQubvKbfgcIBc2WcXLaXUaHvZPdZXJZ2FZX6YeiW9fVu5VHMVWlUmHV1gUOlUWDVONWVoVNyW0hVl7UG4TNsU8HTsmTkaT7bRcgQzsQzjPUpP09PNMPVDNde',
  Switzerland:'bPTbuNb9Vd9JdGzelng1MgWEgO7fVwf8meW3eGRel9eGBddbbOBalfa8yZlWYO4YdPY8OX8dXOCWOIVOVV9ETGvTWISlgRduQ94NtbNWPLu2M9dLmYK2BIuPJ9oIemHPJHPNI9tIHkHuZIXTJunKATLIFMv8NAhMfnNY5OfhPXvQfkVASVuwV2oW2qXn6ZPl',
  Taiwan:'UNsTNfTFnTFeSzvS7lRkdRd2QsoQ8SPO3OlPOt9OOHO8tNOjMttMmDMu2NPDNHcNHlRIRSIYSvMTYAU3GUg5V3MXIoXvdYQdZ3LZngbAlbXvbnJbAWauxan7auca9tZPGZHRYtzYWYY93XW3WdcVVj',
  Thailand:'S3bSvlSvZUQTUfnTuuUI7WPwXfFZ2aaXScPLcWmeOfe16d8pcOQYtdWtWYG8XVpVlZTliTtgT1XRm3RdxPlGPl6Q0RRFrSFVSrtSN4RzoScPTzSUzPWMNVrHV6rU6qTzHSF1RzTQzfQkKQFMOkiO0FNkpOtBQldPm5PmHNf3PAMOfOLnyMgBNJFPJ7PgRQYeQYi',
  Turkey:'d1yeu7g9NgGvhOZi1ChdzhGgglhhO9h0phsrh8Lgswet5eO3e0sbtDZlUY8uX1AVlmVldV15UWFV92UtcTtbStiROfQ1SNu2Mu7MWkLP2KmNKPFI29JHeHmjIA0HXPHmyGPtGXiGurHfLH2hHPyGv6HIOG2xGApH37KQ9K2xKITLfeKY1KfqNnMPIPQnOTPyTn7UunVPeW2OYPNZuKb9i',
  Ukraine:'e0haVnZViZlIZ8VZG7XdcVlRUlZV16UOQVW4VtLV8tUe5UtPUOUTGkSW6RdrRlTRGYQOJPWAQe1Qe8SOVQtuQu3OeqKmcK9yIHtHucGn7HPyHnBHfbJfkIvbJQYK3LMIiO33OnQPXvQIJQv5RAVSPwSuqTXmXXbYXOYA8YHkZmbaHNbmEctxdm1e9Hgljgldg8rgdmg8kgVsgGHf0reGK',
  'the United States':'f9Nh1Whm9iOpilshGtgtZhOUfWHfWKf8vf1Gelkf18edoedzeOPe1DeW6e17elSedmedkeGWelSe8jeOAcO6c8XckucVJc0Ob0laGIZ0wY0yYOBYO6XGUVtKUdjUlMU0wStWS1GQeJOWfMmOLehL26K2CJHyJfFJ2WIPzIYBIvOIYBIB7JB2JAxJ3MVunXXLYuWauGbedbWc',
  Vietnam:'YgCWQdV3UVIsT3ES2vUXOUA5b10ccbbzvc7ObMiWcAVroVjyUk4VEyUMmVEuUjqTUYUjlU71ScHTbzPbxProQcOOkRPsAQV0SNATUmSctUFYUFeXFcXdFWlJXlfWOiX1VUu4UX1QnHQnONIrNgEPB6QBCOYiPBUNwBMYvL46KRXKhAJwiIS4JKPKpCLhWNRoRCNSh7VJeUgpV3r',
};
let _rvLands=null;
const rvLands=()=>_rvLands||(_rvLands=Object.entries(RV_LANDS).map(([n,s])=>({n,P:s.match(/.../g).map(t=>{const v=[...t].reduce((q,ch)=>{const i=ch.charCodeAt(0);return q*62+i-(i>96?61:i>64?55:48);},0);return[Math.floor(v/480),v%480];})})));
const RV_DID={Ride:'rode',Run:'ran',Walk:'walked',Swim:'swam',Other:'went'};
function rvLikeCard(add,r,list){
  // The first has to be plain to anyone. The rest can be a little further off.
  const T=list[0];if(!T||T.s<.71)return;
  const more=list.slice(1,r.all?7:4),bare=n=>n.replace(/^the /,''),head=`You ${RV_DID[typeGroup(T.a.type)]} the shape of ${T.n}`,when=a=>r.all||r.roll&&a.date.slice(0,4)!==r.to.slice(0,4)?rvDay(a.date,true):rvDay(a.date);
  const far=a=>`${rvShort(a.dist_mi)} ${rvDistUnit()}`;
  // The route first, on its own, and then what it looks like comes up underneath.
  const one=(p,h,x,y,w,t,lw,k,under)=>{const c=p.c,all=h.P.concat(h.L),X=all.map(q=>q[0]),Y=all.map(q=>q[1]),a=Math.min(...X),b=Math.max(...X),d=Math.min(...Y),e=Math.max(...Y),s=Math.min(w/(b-a),t/(e-d)),at=q=>[x+(q[0]-(a+b)/2)*s,y-(q[1]-(d+e)/2)*s];
    c.save();c.lineJoin=c.lineCap='round';if(under>0){c.save();c.globalAlpha*=under;c.fillStyle=RV_PAPER;c.beginPath();h.L.forEach((q,i)=>i?c.lineTo(...at(q)):c.moveTo(...at(q)));c.closePath();c.fill();c.restore();}
    const n=Math.min(h.P.length,Math.ceil(h.P.length*k));if(n>1){c.strokeStyle=RV_INK;c.lineWidth=lw;c.beginPath();for(let i=0;i<n;i++)i?c.lineTo(...at(h.P[i])):c.moveTo(...at(h.P[i]));c.stroke();}c.restore();};
  add({key:'like',kicker:'Lookalikes',bg:RV_SPORT.Virtual,ink:RV_INK,alt:`${head}: ${far(T.a)}, ${when(T.a)}.${more.length?` Also ${more.map(h=>h.n).join(', ')}.`:''}`,draw(p){
    const y0=p.lines(head,RV_P,206,{size:72,w:700,max:RV_CW,lines:2,lh:82,k:p.at(.1)}),rows=more.length>3?2:more.length?1:0,foot=1296,cell=rows>1?176:262,big=foot-60-rows*cell-(y0+56)-64;
    one(p,T,RV_W/2,y0+56+big/2,RV_CW*.94,big,12,p.at(.3,1.7),p.at(1.7,.8));
    p.text(`${far(T.a)}, ${when(T.a)}`,RV_W/2,y0+56+big+52,{size:38,w:600,align:'center',max:RV_CW,k:p.at(2)});
    const per=rows>1?Math.ceil(more.length/2):more.length;
    more.forEach((h,i)=>{const k=p.at(2+i*.12,.8),x=RV_P+RV_CW*(i%per+.5)/per,y=foot-46-(rows-Math.floor(i/per))*cell;one(p,h,x,y+(cell-92)/2+16,RV_CW/per-50,cell-102,rows>1?5:6,k,k);
      p.text(bare(h.n),x,y+cell-40,{size:rows>1?28:33,w:700,align:'center',max:RV_CW/per-16,k});p.text(r.all?`${rvWay(rvWord(h.a))}, ${h.a.date.slice(0,4)}`:`${rvWay(rvWord(h.a))}, ${far(h.a)}`,x,y+cell-(rows>1?10:4),{size:rows>1?24:27,a:.85,align:'center',max:RV_CW/per-16,k});});
    p.text(`The two overlap by ${Math.round(T.share*100)}%. North is up, and nothing is stretched`,RV_P,foot+6,{size:28,a:.85,max:RV_CW,k:p.at(2.4)});
  }});
}
async function rvBetween(acts,mine,r){
  const breath=()=>new Promise(ok=>setTimeout(ok,0));
  for(let i=0;i<mine.length;i+=400){mine.slice(i,i+400).forEach(routeGist);await breath();}
  const b={turn:reviewTurns(mine),door:reviewDoor(mine),land:reviewLand(mine),still:reviewStill(mine),tenth:reviewTenths(mine,unit),twins:reviewTwins(mine,acts),hand:null};await breath();
  b.like=reviewLookalikes(mine,rvLands(),r.all?7:4);await breath();
  if(r.loop)r.spot=reviewSpot(mine,reviewHome(acts));
  if(r.all){const ys={};mine.forEach(a=>{(ys[a.date.slice(0,4)]=ys[a.date.slice(0,4)]||[]).push(a);});
    b.years=Object.entries(ys).map(([y,l])=>({y,turn:reviewTurns(l)}));}
  // Only the routes there had been by then, and Zwift's roads are not his own.
  if(/^\d{4}$/.test(r.year||'')){const had=acts.filter(a=>a.date<=r.to&&typeGroup(a.type)!=='Virtual');
    for(let i=0;i<had.length;i+=400){had.slice(i,i+400).forEach(routeGist);await breath();}
    b.hand=reviewDigits(had,r.year,r.from);}
  return b;
}
function rvBetweenCards(add,r,b){
  if(!b)return;
  if(b.door)rvDoorCard(add,r,b.door);if(b.turn)rvTurnCard(add,r,b);if(b.land)rvLandCard(add,r,b.land);
  if(b.still)rvStillCard(add,r,b.still);if(b.tenth)rvTenthCard(add,r,b.tenth);if(b.twins)rvTwinsCard(add,r,b.twins);if(b.like)rvLikeCard(add,r,b.like);if(b.hand)rvHandCard(add,r,b.hand);
}
const rvWay=s=>s[0].toUpperCase()+s.slice(1);
function rvKey(p,gs,y,cols){let x=RV_P;gs.forEach(g=>{p.rect(x,y-20,22,22,cols[g]);x+=32+p.text(g,x+32,y,{size:28,w:500})+26;});}
function rvDoorCard(add,r,D){
  const top=COMPASS[D.top],low=COMPASS[D.low],share=D.by[D.top]/D.n,fewer=D.by[D.low]/D.n<.06,gs=[...new Set(D.list.map(o=>o.g))];
  const head=share>=.3?`Mostly ${top}`:`${rvWay(top)} more than anywhere`,sub=`${Math.round(share*100)}% of ${rvInt(D.n)} outings from home went that way`,note=fewer?`${rvWay(low)}: ${D.by[D.low]?rvPlural(D.by[D.low],'time','times'):'never'}${r.partial&&!r.roll?' so far':''}`:`Fewest went ${low}: ${rvInt(D.by[D.low])}`;
  add({key:'door',kicker:'Out of the door',bg:RV_INK,alt:`${head}. ${sub}. ${note}.`,draw(p){
    const c=p.c,cx=RV_W/2,cy=728,R=348,kms=D.list.map(o=>o.km).sort((a,b)=>a-b),far=Math.max(kms[Math.floor((kms.length-1)*.985)],2),q=km=>Math.sqrt(Math.min(1,km/far))*R,rad=d=>(d-90)*Math.PI/180;
    p.text(head,RV_P,206,{size:68,w:700,max:RV_CW,k:p.at(.1)});p.text(sub,RV_P,264,{size:38,a:.8,max:RV_CW,k:p.at(.3)});
    c.save();c.globalAlpha*=p.at(.2,.8);c.fillStyle='#2a2a30';c.beginPath();c.moveTo(cx,cy);c.arc(cx,cy,R+14,rad(D.top*45-22.5),rad(D.top*45+22.5));c.fill();
    c.strokeStyle='#5c5c66';c.lineWidth=1.5;const per=unit==='km'?1:1.60934,rings=[1,5,20,50].filter(v=>v*per<far*.8);rings.forEach(v=>{c.beginPath();c.arc(cx,cy,q(v*per),0,7);c.stroke();});c.restore();
    ['N','NE','E','SE','S','SW','W','NW'].forEach((s,i)=>{const x=cx+Math.cos(rad(i*45))*(R+64),y=cy+Math.sin(rad(i*45))*(R+52),hot=i===D.top,v=D.by[i]/D.n*100;p.text(s,x,y-2,{size:28,w:700,align:'center',a:hot?1:.7});p.text(`${v&&v<1?'<1':Math.round(v)}%`,x,y+34,{size:hot?38:30,w:700,align:'center',c:hot?RV_PINK:null,k:p.at(1+i*.08)});});
    // A line for each, out to the furthest it got. One ride in a hundred would shrink the rest to
    // a dot, so those run to the rim and off it, with no end marked.
    const n=D.list.length,shown=D.list.slice(0,Math.ceil(n*p.raw(.5,2.2))),a=Math.max(.16,Math.min(.8,9/Math.sqrt(n)));
    c.save();c.lineWidth=n>1500?1.6:2.6;c.lineCap='round';shown.forEach(o=>{const x=cx+Math.cos(rad(o.deg))*q(o.km),y=cy+Math.sin(rad(o.deg))*q(o.km);c.globalAlpha=a*.7;c.strokeStyle=c.fillStyle=RV_LINE[o.g];c.beginPath();c.moveTo(cx,cy);c.lineTo(x,y);c.stroke();if(o.km>far)return;c.globalAlpha=Math.min(1,a*1.8);c.beginPath();c.arc(x,y,n>1500?3:5,0,7);c.fill();});c.restore();
    rings.slice(1).forEach(v=>p.text(`${v} ${unit==='km'?'km':'mi'}`,cx+6,cy-q(v*per)-8,{size:23,w:700,a:.9,k:p.at(1.4)}));
    p.text(note,RV_P,1226,{size:38,w:700,max:RV_CW,k:p.at(1.9)});rvKey(p,gs,1284,RV_LINE);
  }});
}
function rvTurnCard(add,r,b){
  const T=b.turn,s=T.share,pc=v=>`${Math.round(v*100)}%`,head=s>=.6?'Clockwise, mostly':s<=.4?'Anticlockwise, mostly':Math.abs(s-.5)<.03?'Both ways round, evenly':s>.5?'Clockwise, only just':'Anticlockwise, only just';
  const ys=(b.years||[]).filter(o=>o.turn&&o.turn.n>=40).map(o=>({y:o.y,v:o.turn.share})),hi=ys.length>2&&ys.reduce((x,o)=>o.v>x.v?o:x),now=ys[ys.length-1];
  const sub=hi&&hi!==now&&hi.v-now.v>.1?`${pc(hi.v)} of loops were clockwise in ${hi.y}, and ${pc(now.v)} in ${now.y}`:`${rvInt(s<.47?T.n-T.cw:T.cw)} of ${rvInt(T.n)} loops went ${s<.47?'anti':''}clockwise`;
  add({key:'turn',kicker:'Which way round',bg:RV_PAPER,ink:RV_INK,alt:`${head}. ${sub}. ${T.by.map(o=>`${RV_NAME[o.g]} ${pc(o.cw/o.n)} clockwise`).join(', ')}.`,draw(p){
    const c=p.c,R=196,cy=548;p.text(head,RV_P,206,{size:72,w:700,max:RV_CW,k:p.at(.1)});p.text(sub,RV_P,264,{size:38,a:.75,max:RV_CW,k:p.at(.3)});
    [[false,RV_P+R+14,'anticlockwise'],[true,RV_W-RV_P-R-14,'clockwise']].forEach(([cw,cx,word])=>{
      const L=T.loops.filter(l=>l.cw===cw),n=Math.ceil(L.length*p.raw(.5,2.2)),pick=L.length>700?L.filter((_,i)=>i%Math.ceil(L.length/700)===0):L,a=Math.max(.07,Math.min(.8,4/Math.sqrt(pick.length)));
      c.save();c.lineWidth=pick.length>200?1.5:2.4;c.lineJoin='round';pick.slice(0,Math.ceil(pick.length*p.raw(.5,2.2))).forEach(({a:act})=>{c.globalAlpha=a;c.strokeStyle=RV_SPORT[typeGroup(act.type)];c.beginPath();rvRound(act).forEach(P=>P.forEach((q,i)=>i?c.lineTo(cx+q[0]*R*.88,cy+q[1]*R*.88):c.moveTo(cx+q[0]*R*.88,cy+q[1]*R*.88)));c.stroke();});c.restore();
      // The way round, as an arrow round the outside.
      const k=p.at(.4,1.4),d=cw?1:-1,from=-Math.PI/2-d*.9,to=from+d*5.2*k,ax=cx+Math.cos(to)*R,ay=cy+Math.sin(to)*R,h=to+d*Math.PI/2;
      c.save();c.globalAlpha*=Math.min(1,k*8);c.strokeStyle=c.fillStyle=RV_INK;c.lineWidth=6;c.beginPath();c.arc(cx,cy,R,from,to,!cw);c.stroke();c.beginPath();c.moveTo(ax+Math.cos(h)*26,ay+Math.sin(h)*26);c.lineTo(ax+Math.cos(h+2.3)*22,ay+Math.sin(h+2.3)*22);c.lineTo(ax+Math.cos(h-2.3)*22,ay+Math.sin(h-2.3)*22);c.fill();c.restore();
      p.fig(rvInt(n),cx,858,{size:92,w:400,align:'center'});p.text(word,cx,904,{size:34,w:600,align:'center'});});
    const rows=T.by.slice(0,4),step=Math.min(84,312/rows.length);rows.forEach((o,i)=>{const y=972+i*step,k=p.at(1.4+i*.12,.9),v=o.cw/o.n,x=RV_P+230,w=RV_CW-230;p.text(RV_NAME[o.g],RV_P,y+step*.44,{size:32,w:600,max:216,k});
      p.rect(x,y,w,step*.62,'#dcdce0',k);p.rect(x+w*(1-v*k),y,w*v*k,step*.62,RV_SPORT[o.g]);const wide=v>.26;p.text(pc(v)+' clockwise',wide?x+w-16:x+w*(1-v)-14,y+step*.44,{size:28,w:700,c:wide?onFill(RV_SPORT[o.g]):RV_INK,align:'right',k});});
  }});
}
const rvArea=km2=>`${rvInt(unit==='km'?km2:km2/2.58999)}`,rvAreaUnit=()=>unit==='km'?'square km':'square miles';
function rvLandCard(add,r,L){
  const home=reviewHome(ALL_DATA),line=landLine(L.km2),big=L.big,near=[];if(!home)return;
  // Every loop gone the same way round, so that filling them all at once fills the lot rather
  // than cancelling where two cross.
  L.loops.forEach(a=>{const g=routeGist(a);if(haversineMi(home,[a.lat,a.lng])>45)return;let P=evenly(routeKm(a),g.len>40?150:60);const ox=(a.lng-home[1])*Math.cos(home[0]*Math.PI/180)*111.32,oy=(a.lat-home[0])*110.57;P=P.map(q=>[q[0]+ox,q[1]+oy]);if(g.area<0)P.reverse();near.push({a,P,far:Math.max(...P.map(q=>Math.hypot(...q)))});});
  if(near.length<5)return;
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;near.forEach(o=>o.P.forEach(([x,y])=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}));
  add({key:'land',kicker:'Land circled',bg:RV_SPORT.Walk,ink:RV_INK,alt:`${rvArea(L.km2)} ${rvAreaUnit()} inside your loops. ${line}. The biggest, ${rvArea(big.km2)}, on ${rvDay(big.a.date,r.all)}.`,draw(p){
    const c=p.c,f=p.fig(rvArea(L.km2),RV_P-8,300,{size:200,max:600,k:p.raw(.1,1)});p.text(rvAreaUnit(),RV_P+f.w+20,238,{size:44,w:600,max:RV_CW-f.w-20,k:p.at(.4)});p.text('inside your loops',RV_P+f.w+20,292,{size:36,a:.8,max:RV_CW-f.w-20,k:p.at(.5)});
    if(line)p.text(line,RV_P,378,{size:42,w:700,max:RV_CW,k:p.at(.7)});
    const S=Math.min(RV_CW/(x1-x0),730/(y1-y0)),X=e=>RV_W/2+(e-(x0+x1)/2)*S,Y=n=>800-(n-(y0+y1)/2)*S,reach=Math.pow(p.raw(.4,2.2),.6),lim=near.reduce((v,o)=>Math.max(v,o.far),0)*reach;
    const trace=o=>{o.P.forEach((q,i)=>i?c.lineTo(X(q[0]),Y(q[1])):c.moveTo(X(q[0]),Y(q[1])));c.closePath();},on=near.filter(o=>o.far<=lim+.01);
    if(on.length){c.save();c.fillStyle=RV_INK;c.beginPath();on.forEach(trace);c.fill();c.strokeStyle=RV_SPORT.Walk;c.globalAlpha*=near.length>600?.22:.5;c.lineWidth=near.length>600?1:1.6;c.beginPath();on.forEach(trace);c.stroke();c.restore();}
    const b=near.find(o=>o.a===big.a);if(b){const k=p.at(2.2,.8);if(k>0){c.save();c.globalAlpha*=k;c.strokeStyle='#ffffff';c.lineWidth=6;c.lineJoin='round';c.beginPath();trace(b);c.stroke();c.restore();}}
    p.text(`Biggest loop: ${rvArea(big.km2)} ${rvAreaUnit()}, ${rvDay(big.a.date,r.all)}`,RV_P,1240,{size:38,w:700,max:RV_CW,k:p.at(2)});p.text(`${rvInt(L.loops.length)} loops, and ground circled twice counted once`,RV_P,1288,{size:30,a:.85,max:RV_CW,k:p.at(2.1)});
  }});
}
function rvStillCard(add,r,S){
  const all=r.all?daysBetween(r.first.date,todayISO()):r.through,days=S.still/86400,head=days>=3?rvInt(days):rvInt(S.still/3600),what=days>=3?'days standing still':'hours standing still',rows=S.by.filter(o=>o.still>=1800&&o.move>S.by.reduce((s,x)=>s+x.move,0)*.03).slice(0,4),who=S.alone?[{name:'On your own',share:S.alone.share,n:S.alone.n},...S.rows.slice(0,3).map(o=>({...o,name:'With '+o.name}))]:[];
  const pc=v=>`${v>0&&v<.01?'under 1':Math.round(v*100)}%`,sub=`with the watch running, ${pc(S.share)} of the time out`;
  add({key:'still',kicker:'Going nowhere',bg:RV_SPORT.Ride,alt:`${head} ${what}, ${sub}. ${rows.map(o=>`${RV_NAME[o.g]} ${pc(o.still/(o.still+o.move))}`).join(', ')}.${who.length>1?` Of a ride: ${who.map(o=>`${o.name[0].toLowerCase()+o.name.slice(1)} ${pc(o.share)}`).join(', ')}.`:''}`,draw(p){
    const f=p.fig(head,RV_P-8,316,{size:220,max:480,k:p.raw(.1,1)});p.text(what,RV_P+f.w+22,250,{size:48,w:700,max:RV_CW-f.w-22,k:p.at(.4)});p.text(sub,RV_P+f.w+22,304,{size:32,a:.85,max:RV_CW-f.w-22,k:p.at(.5)});
    const two=who.length>1,step=two?Math.min(150,430/rows.length):Math.min(250,820/rows.length),top=Math.max(...rows.map(o=>o.still+o.move));
    rows.forEach((o,i)=>{const y=400+i*step,k=p.at(.7+i*.15,1),t=o.still+o.move,w=Math.max(8,t/top*RV_CW),sw=w*o.still/t,h=step*.36;p.text(`${RV_NAME[o.g]}: ${pc(o.still/t)} still`,RV_P,y+30,{size:34,w:700,k});p.text(`${rvInt(o.still/3600)} of ${rvInt(t/3600)} hours`,RV_W-RV_P,y+30,{size:30,a:.85,align:'right',k});
      p.rect(RV_P,y+46,w*k,h,'#7f9fe0');p.rect(RV_P,y+46,sw*k,h,'#ffffff');});
    if(two){const y0=400+rows.length*step+62,st=Math.min(96,(1236-y0-24)/who.length),most=Math.max(...who.map(o=>o.share));{const lw=p.text('Stopped, on a typical ride',RV_P,y0,{size:38,w:700,k:p.at(1.4)});p.text(`of ${unit==='km'?'32 km':'20 miles'} or more`,RV_P+lw+18,y0,{size:28,a:.85,max:RV_CW-lw-18,k:p.at(1.5)});}
      who.forEach((o,i)=>{const y=y0+30+i*st,k=p.at(1.5+i*.12,.9),x=RV_P+330,w=Math.max(6,o.share/most*(RV_CW-330-130));p.text(o.name,RV_P,y+st*.5,{size:32,w:600,max:310,k});p.rect(x,y+st*.08,w*k,st*.6,i?'#ffffff':'#7f9fe0');p.text(pc(o.share),x+w+16,y+st*.5,{size:32,w:700,k});});}
    // The whole time as one speed: every hour there was, not only the ones spent moving.
    if(all>=60)p.text(`Every hour ${r.all?'since the first':`of the ${r.roll?'time':'year'}`}, asleep or awake: ${(rvDist(r.mi)/all/24).toFixed(2)} ${unit==='km'?'km/h':'mph'}`,RV_P,1290,{size:34,w:600,max:RV_CW,k:p.at(2)});
  }});
}
function rvTenthCard(add,r,T){
  const u=unit==='km'?'kilometre':'mile',head=`${rvInt(T.past)} runs ended just past a whole ${u}, ${rvInt(T.short)} just short`;
  add({key:'tenth',kicker:'Where runs stop',bg:RV_PINK,ink:RV_INK,alt:`${head}. By chance the two would be about the same.`,draw(p){
    const y=p.lines(head,RV_P,212,{size:62,w:700,max:RV_CW,lines:3,lh:74,k:p.at(.1)}),N=20,b=Array.from({length:N},(_,i)=>{let s=0;for(let j=0;j<5;j++)s+=T.at[(50+i*5+j)%100];return s;}),top=Math.max(...b),w=RV_CW/N,base=1100,h=base-y-130;
    b.forEach((v,i)=>{const k=p.at(.6+Math.abs(i-9.5)*.08,.9),hh=v/top*h*k,past=i===10||i===11,sh=i===8||i===9;p.rect(RV_P+i*w+3,base-hh,w-6,hh,past?'#ffffff':sh?RV_INK:'#b3213d');if((past||sh)&&v)p.text(v,RV_P+(i+.5)*w,base-hh-14,{size:28,w:700,align:'center',k});});
    const mx=RV_P+RV_CW/2;p.rect(mx-2,base+4,4,20,RV_INK,p.at(.4));p.text(`a whole ${u}`,mx,base+58,{size:32,w:700,align:'center',k:p.at(.5)});p.text(`half a ${u} before`,RV_P,base+58,{size:28,a:.85,k:p.at(.6)});p.text('and after',RV_W-RV_P,base+58,{size:28,a:.85,align:'right',k:p.at(.6)});
    p.text('By chance the two would be about the same',RV_P,1236,{size:38,w:700,max:RV_CW,k:p.at(1.7)});p.text(`${rvInt(T.n)} runs of 2 ${rvDistUnit()} or more, by where in the ${u} they ended`,RV_P,1284,{size:30,a:.85,max:RV_CW,k:p.at(1.8)});
  }});
}
const rvClock=s=>{const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(Math.round(s%60)).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`;};
function rvTwinsCard(add,r,W){
  const word=rvWord(W.a),head=W.off?`The same ${word}, ${W.off===1?'one second':W.off+' seconds'} apart`:`The same ${word}, to the second`;
  const d=W.days,gap=d<60?rvPlural(d,'day','days'):d>345&&d<390?'a year':d<700?`${rvInt(d/30.44)} months`:`${rvInt(d/365.25)} years`;
  add({key:'twins',kicker:'Déjà vu',bg:RV_PAPER,ink:RV_INK,alt:`${head}: ${rvClock(W.a.mt)} on ${rvDay(W.a.date,true)} and ${rvClock(W.b.mt)} on ${rvDay(W.b.date,true)}.`,draw(p){
    const y=p.lines(head,RV_P,206,{size:70,w:700,max:RV_CW,lines:2,lh:80,k:p.at(.1)});p.text(`${rvShort(W.a.dist_mi)} ${rvDistUnit()}, with ${gap} in between`,RV_P,y+58,{size:38,a:.75,max:RV_CW,k:p.at(.3)});
    // Both of them, one inside the other: where they part is GPS, not the road.
    const s=Math.min(620,1000-y-100),x=(RV_W-s)/2,top=y+104;p.route(rvShape(W.a,1),x,top,s,s,p.raw(.5,2.2),{w:22,c:'#ffb3c0'});p.route(rvShape(W.b,1),x,top,s,s,p.raw(.8,2.2),{w:6,c:RV_INK});
    [[W.a,RV_P,'#ffb3c0'],[W.b,RV_P+RV_CW/2+12,RV_INK]].forEach(([a,x,col],i)=>{const k=p.at(1.2+i*.3);p.rect(x,1066,(RV_CW/2-12)*k,10,col);p.fig(rvClock(a.mt),x-4,1186,{size:112,w:500,max:RV_CW/2-24,k:p.raw(1.3+i*.3,.9)});p.text(rvDay(a.date,true),x,1236,{size:34,w:600,max:RV_CW/2-24,k});});
    if(W.n>1)p.text(`${rvInt(W.n)} pairs like it${r.all?'':', one half or both this '+(r.roll?'time':'year')}`,RV_P,1290,{size:29,a:.75,max:RV_CW,k:p.at(2)});
  }});
}
const rvWord=a=>{const g=typeGroup(a.type);return g==='Other'?'outing':RV_ROUTES[g][0];};
function rvHandCard(add,r,D){
  const kinds=new Set(D.map(e=>e.a)).size;
  add({key:'hand',kicker:'Signed',bg:RV_INK,alt:`${r.year}, written in ${kinds} of your own routes: ${[...new Set(D)].map(e=>`${e.d}, a ${rvWord(e.a)} on ${rvDay(e.a.date,true)}`).join('; ')}.`,draw(p){
    p.text(`${r.year}, in your own routes`,RV_P,206,{size:66,w:700,max:RV_CW,k:p.at(.1)});
    D.forEach((e,i)=>{const cw=RV_CW/2,cx=RV_P+(i%2+.5)*cw,top=278+Math.floor(i/2)*484,H=360,P=e.shape||(e.shape=turnedUp(routeKm(e.a),e.t)),s=Math.min(H,(cw-60)/P.w),g=typeGroup(e.a.type),k=p.at(1.3+i*.35);
      p.route([P.map(([u,v])=>[u,1-v])],cx,top+(H-s)/2,s,s,p.raw(.3+i*.35,1.6),{w:11,c:RV_LINE[g]});
      p.text(`${rvWay(rvWord(e.a))}, ${rvShort(e.a.dist_mi)} ${rvDistUnit()}`,cx,top+H+50,{size:32,w:600,align:'center',max:cw-20,k});p.text(rvDay(e.a.date,true),cx,top+H+90,{size:28,a:.75,align:'center',max:cw-20,k});});
    p.text('Turned the right way up, but never bent, stretched or flipped',RV_P,1290,{size:30,a:.8,max:RV_CW,k:p.at(2.6)});
  }});
}
/* ── EVERY YEAR AT ONCE ──
 * careerReview() in calc.js. The same drawing, but most cards are a row or a column a year,
 * because what thirteen years have to say that one does not is what changed. */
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

  if(r.milestones){const M=r.milestones,rows=M.rows,most=Math.max(...rows.map(x=>x.days)),quick=rows.reduce((b,x)=>x.days<b.days?x:b),du=rvDistUnit();
    const long=d=>{if(d<75)return rvPlural(d,'day','days');const m=Math.round(d/30.44),y=Math.floor(m/12);return[y&&rvPlural(y,'year','years'),m%12&&rvPlural(m%12,'month','months')].filter(Boolean).join(' ');};
    add({key:'milestones',kicker:`Every ${rvInt(M.step)} ${du}`,bg:RV_SPORT.Walk,ink:RV_INK,alt:`The first ${rvInt(M.step)} ${du} took ${long(rows[0].days)}. The quickest took ${long(quick.days)}, up to ${rvShortDay(quick.to)} ${quick.to.slice(0,4)}.`,draw(p){
      const y=p.lines(`The first ${rvInt(M.step)} took ${long(rows[0].days)}`,RV_P,210,{size:66,w:700,max:RV_CW,lines:2,lh:76,k:p.at(.1)});
      p.text(`The quickest took ${long(quick.days)}`,RV_P,y+58,{size:40,w:500,max:RV_CW,k:p.at(.3)});
      const y0=y+110,step=Math.min(104,(1230-y0)/rows.length),lx=150;
      rows.forEach((x,i)=>{const yy=y0+i*step,k=p.at(.5+i*.1,.9),hot=x===quick,w=Math.max(6,(RV_CW-lx)*x.days/most);p.text(rvInt(x.goal),RV_P,yy+step*.58,{size:32,w:hot?700:600,k});p.rect(RV_P+lx,yy+step*.14,w*k,step*.66,hot?'#ffffff':RV_INK);
        const t=long(x.days),inside=w>560;p.text(t,inside?RV_P+lx+w-20:RV_P+lx+w+16,yy+step*.58,{size:28,w:hot?700:500,c:inside?'#ffffff':RV_INK,align:inside?'right':'left',k});});
      p.text(`and ${rvInt(M.over)} on the way to the next`,RV_P,1284,{size:34,w:600,k:p.at(2)});
    }});}

  if(r.streak&&r.streak.len>=30){const S=r.streak,ds=r.streakDays;
    add({key:'streak',kicker:'Days in a row',bg:RV_PAPER,ink:RV_INK,alt:`${rvInt(S.len)} days in a row, from ${rvDay(S.from,true)}${S.live?' and still going':` to ${rvDay(S.to,true)}`}.`,draw(p){
      p.fig(rvInt(S.len),RV_P-8,340,{size:240,max:RV_CW+10,k:p.raw(.1,1.1)});
      p.text(S.live?`days in a row since ${rvDay(S.from,true)}`:`days in a row, ${rvDay(S.from,true)} to ${rvDay(S.to,true)}`,RV_P,424,{size:42,w:600,max:RV_CW,k:p.at(.6)});
      // A square a day, in the order they came.
      const h=730;let cols=10;while(Math.ceil(ds.length/cols)*RV_CW/cols>h)cols++;const s=RV_CW/cols,gap=Math.min(6,s*.18),rows=Math.ceil(ds.length/cols);
      ds.forEach((g,i)=>{const k=p.at(.6+(i/cols|0)*(1.6/rows)+(i%cols)*.004,.3);if(k>0)p.rect(RV_P+(i%cols)*s,480+Math.floor(i/cols)*s,(s-gap),(s-gap),RV_SPORT[g],k);});
      let x=RV_P;[...new Set(ds)].slice(0,6).forEach(g=>{p.rect(x,1242,22,22,RV_SPORT[g]);x+=32+p.text(rvDayKey(g,new Set(ds).size),x+32,1262,{size:28,w:500})+26;});
    }});}

  if(r.sec>3600)add({key:'hours',kicker:'Time',bg:RV_INK,alt:`${rvInt(r.sec/3600)} hours: ${r.sports.slice(0,4).map(s=>`${RV_NAME[s.g].toLowerCase()} ${Math.round(s.share*100)}%`).join(', ')}.`,draw(p){
    const f=p.fig(rvInt(r.sec/3600),RV_P-8,310,{size:200,k:p.raw(.1,1)});p.text('hours',RV_P+f.w+18,250,{size:46,w:600,k:p.at(.6)});p.text(`${Math.round(r.sec/86400)} days without stopping`,RV_P+f.w+18,304,{size:34,a:.75,max:RV_CW-f.w-18,k:p.at(.7)});
    const w=RV_CW/n,g=Math.min(14,w*.18),top=Math.max(...ys.map(o=>o.sec)),base=1050,h=640;
    ys.forEach((o,i)=>{let y=base;const k=p.at(.6+i*.06,.9);r.sports.forEach(s=>{const v=(o.by[s.g]||0)/top*h*k;if(v>0)p.rect(RV_P+i*w+g/2,y-v,w-g,Math.max(1,v-(v>6?2:0)),RV_SPORT[s.g]);y-=v;});p.text(yy(o),RV_P+(i+.5)*w,base+42,{size:28,w:600,a:.75,align:'center'});});
    let x=RV_P,row=1152;r.sports.slice(0,6).forEach(s=>{p.font(28,500);const lw=p.c.measureText(RV_NAME[s.g]).width;if(x+lw+34>RV_W-RV_P){x=RV_P;row+=44;}p.rect(x,row-20,22,22,RV_SPORT[s.g]);p.text(RV_NAME[s.g],x+32,row,{size:28,w:500});x+=lw+62;});
    // What it was, and what it has become.
    const a=used[0],z=last,most=used.reduce((b,o)=>o.sec>b.sec?o:b),pc=o=>Math.round((o.by[o.main]||0)/o.sec*100),name=o=>RV_NAME[o.main];
    p.text(r.sports.length===1?`${most.y} had the most: ${rvInt(most.sec/3600)} hours`:a.main===z.main?`${name(z)} is still most of it: ${pc(z)}% of ${z.y}`:`${name(a)} was ${pc(a)}% of ${a.y}. ${name(z)} is ${pc(z)}% of ${z.y}.`,RV_P,1268,{size:34,w:600,max:RV_CW,k:p.at(1.8)});
  }});
  if(rvRatesWorth(r))add(rvRatesCard(r));
  add(rvEachDayCard(r));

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
  if(rvSquaresWorth(env.squares))add(rvSquaresCard(r,env.squares));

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
    const head=then===now?`${r.type==='Virtual'?'Riding':'Out'} at ${rvHour(now)}, year after year`:`It used to be ${rvHour(then)}. Now it is ${rvHour(now)}.`;
    add({key:'clock',kicker:'When',bg:RV_INK,alt:head,draw(p){
      p.lines(head,RV_P,220,{size:72,w:700,max:RV_CW,lines:2,lh:84,k:p.at(.1)});
      const lx=84,w=(RV_CW-lx)/24,h=Math.min(72,840/used.length),y0=410;
      [[0,'midnight','left'],[6,'6am','center'],[12,'noon','center'],[18,'6pm','center']].forEach(([i,s,al])=>p.text(s,RV_P+lx+i*w+(i?w/2:0),y0-16,{size:26,a:.7,align:al}));
      used.forEach((o,i)=>{const y=y0+i*h,top=Math.max(...o.hours);p.text(o.y,RV_P,y+h/2+8,{size:28,w:600,a:.75});
        o.hours.forEach((v,j)=>{const k=p.at(.3+i*.06+j*.015,.4),hot=j===o.topHour;p.rect(RV_P+lx+j*w,y,w-4,h-5,'#ffffff',.05);if(v&&k>0)p.rect(RV_P+lx+j*w,y,w-4,h-5,hot?RV_PINK:'#ffffff',(hot?1:.12+.7*v/top)*k);});});
      p.text(`Pink is the hour you ${r.type==='Virtual'?'rode':'went out'} most, that year`,RV_P,1290,{size:30,a:.75,k:p.at(1.6)});
    }});}

  if(env.pace&&env.pace.rows.length>2)add(rvPaceCard(r,env.pace));

  if(r.pbs.length){const fell=r.pbs.reduce((s,b)=>s+b.steps-1,0),rows=r.pbs.map(b=>({l:b.label,v:fmtPRTime(b.now),w:b.steps>1?`from ${fmtPRTime(b.was)} in ${b.since}`:`in ${b.since}`}));
    if(fell)add({key:'records',kicker:'Records',bg:RV_SPORT.Run,alt:`Personal bests beaten ${fell} times: ${rows.map(x=>`${x.l} ${x.v}`).join(', ')}.`,draw(p){
      const f=p.fig(rvInt(fell),RV_P-6,300,{size:210,k:p.raw(.1,.8)});p.text(fell===1?'time':'times',RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text('you beat your own best',RV_P+f.w+20,294,{size:36,a:.9,max:RV_CW-f.w-20,k:p.at(.5)});rvRows(p,rows.slice(0,6));}});}

  {const list=r.firsts.length>10?r.firsts.slice().sort((a,b)=>b.rank-a.rank).slice(0,10).sort((a,b)=>a.act.date.localeCompare(b.act.date)):r.firsts;
  if(env.versus)add(rvVersusCard(r,env.versus));
  if(list.length>2)add({key:'firsts',kicker:'Firsts',bg:RV_SPORT.Virtual,ink:RV_INK,alt:list.map(f=>`${f.label}, ${rvDay(f.act.date,true)}`).join('. ')+'.',draw(p){
    p.text('The first time you ever',RV_P,200,{size:60,w:700,max:RV_CW,k:p.at(.1)});
    const step=Math.min(150,1050/list.length);let was='';
    list.forEach((f,i)=>{const y=250+i*step,k=p.at(.3+i*.12),yr=f.act.date.slice(0,4);p.line(RV_P,y,RV_P+RV_CW*k,y,.35);
      if(yr!==was)p.fig(yr,RV_P-2,y+66,{size:52,w:500,k:p.raw(.3+i*.12,.7)});was=yr;
      p.text(f.label.replace(/^First (.)/,(m,c)=>c.toUpperCase()),RV_P+190,y+48,{size:36,w:700,max:RV_CW-190,k});p.text(rvTitled(f.act)+rvDay(f.act.date),RV_P+190,y+86,{size:26,a:.8,max:RV_CW-190,min:.9,k});});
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

  if(r.temps.length>=60)add(rvTempCard(r));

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

  if(rvEmojiWorth(r.emoji))add(rvEmojiCard(r));

  add(rvBodyCard(r));
  {const s=rvSleepCard(r);if(s)add(s);}

  const facts=rvFacts(r);
  rvBetweenCards(add,r,env.between);
  add({key:'finale',kicker:'The whole story',bg:RV_INK,alt:`${r.from} to ${r.to}: ${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours, ${rvInt(rvElv(r.ft))} ${rvElvUnit()}, ${rvInt(r.n)} activities.${facts.length?' '+facts.map(([l,v])=>`${l}: ${v}`).join('. ')+'.':''}`,draw(p){
    p.fig(`${r.from}–${r.to.slice(2)}`,RV_P-10,330,{size:250,max:RV_CW+16,k:p.raw(.1,1)});p.text(r.headline,RV_P,410,{size:44,w:600,max:RV_CW,k:p.at(.6)});
    // The years as one bar, each as wide as the hours in it.
    let x=RV_P;const k=p.at(.6,1.4);used.forEach((o,i)=>{const w=o.sec/r.sec*RV_CW;let y=460;const kk=p.at(.6+i*.08,.8);r.sports.forEach(s=>{const h=(o.by[s.g]||0)/o.sec*150*kk;if(h>0)p.rect(x,y,Math.max(1,w-3),h,RV_LINE[s.g]);y+=h;});if(w>52)p.text('’'+o.y.slice(2),x,646,{size:26,w:600,a:.75,k});x+=w;});
    const cells=[[rvInt(rvDist(r.mi)),rvDistUnit()],[rvInt(r.sec/3600),'hours'],[rvInt(rvElv(r.ft)),rvElvUnit()+' climbed'],[rvInt(r.n),'activities'],[rvInt(r.activeDays),'active days'],r.streak?[rvInt(r.streak.len),'days in a row']:[String(r.used),'years']];
    rvCells(p,cells,facts.length>3?752:800,facts.length?136:200);rvFactRows(p,facts,facts.length>3?968:1010);
  }});
  return rvOrder(cards);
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
  const r=all?careerReview(acts,{unit,days}):yearReview(acts,year,{unit,routes:type==='All'||type==='Virtual'||type==='Ride'?ZWIFT_DATA:[],days,seen:NOTES&&NOTES.seen,every:type==='All'?null:ALL_DATA});
  if(!r)return null;
  // Minutes asleep on an average night of each year, for All time's dials.
  if(r&&all&&days){r.sleepBy={};r.years.forEach(o=>{const b=reviewBody(days,{from:o.y+'-01-01',to:o.y+'-12-31'});if(b&&b.sleep)r.sleepBy[o.y]=b.sleep/60;});}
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
    const made={r,cards:rvAllCards(r,{versus:type==='All'||type==='Run'?reviewVersus(acts):null,between:await rvBetween(acts,acts,r),squares:reviewSquares(acts,{from:'0000',to:'9999'},rvInUk),pace:r.pace,places:rvPlaces(held)})};
    _rvHeld.set(key,made);return made;
  }
  rvOnlyHead(r);
  const mine=acts.filter(a=>a.date>=r.from&&a.date<=r.to);
  r.lines=mine.filter(a=>(a.polylines||[]).length).sort((a,b)=>a.date.localeCompare(b.date));
  r.pile=await rvPiled(r.lines);
  const [photo]=await Promise.all([rvPhoto(r.gear[0]&&r.gear[0].name),rvFonts()]);
  r.longSec=Math.max(...mine.map(a=>a.mt||0));
  r.five=mine.reduce((b,a)=>a.pr_5km>0&&a.pr_5km<b?a.pr_5km:b,Infinity);
  const made={r,cards:rvCards(r,{versus:!r.roll&&(type==='All'||type==='Run')?reviewVersus(acts,r.year):null,gap:reviewGap(mine),half:reviewHalf(mine),between:await rvBetween(acts,mine,r),squares:reviewSquares(acts,r,rvInUk),photo,pace:r.pace,places:rvPlaces(held),trip:rvTripName(held,r.away,acts)})};
  if(_rvHeld.size>6)_rvHeld.clear();
  _rvHeld.set(key,made);return made;
}
function rvFonts(){
  if(!document.fonts||!document.fonts.load)return Promise.resolve();
  const want=['400 40px Sora','500 40px Sora',"500 40px 'Plus Jakarta Sans'","600 40px 'Plus Jakarta Sans'","700 40px 'Plus Jakarta Sans'"];
  return Promise.race([Promise.all(want.map(f=>document.fonts.load(f,'0123 Year').catch(()=>null))),new Promise(ok=>setTimeout(ok,2500))]);
}
function rvPaint(cv,made,i,t,fmt,own){
  const H=RV_FMT[fmt],c=cv.getContext('2d'),s=cv.width/RV_W;
  c.setTransform(s,0,0,s,0,0);rvDraw(c,made.cards[i],t,fmt,made.r,own);return H;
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
  const paint=()=>rvPaint(s.cv,made,s.i,rvStill()?RV_DONE:s.t,'story',true);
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
    ${rvParts(cards).map(P=>`${P.name?`<div class="rv-part"><h3>${P.name}</h3><p class="rv-p">${P.say}</p><button type="button" class="rv-from" data-rv-open="${P.from}">Play from here</button></div>`:''}<div class="rv-grid" data-fmt="${_rvFmt}">${P.cards.map(([c,i])=>c.video?'':`<figure class="rv-card"><button type="button" class="rv-thumb" data-rv-open="${i}" aria-label="${escapeAttr(c.alt)}"><canvas data-rv-card="${i}"></canvas></button><figcaption><span>${escapeHtml(c.priv?'Your body':c.kicker)}</span>${c.priv?'<em>Private</em>':`<button type="button" data-rv-one="${i}" data-rv-job="one|${i}">Save</button>`}</figcaption></figure>`).join('')}</div>`).join('')}`+(r.all?rvYearsHtml(r):'');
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
  if(!arrive){cv._run=null;rvPaint(cv,made,i,RV_DONE,fmt,true);return;}
  // Only the routes have a speed here. `_run` is the drawing in progress; a new one ends it.
  const card=made.cards[i],end=rvRun(card);let t=0,last=0;
  const run=cv._run=now=>{
    if(!cv.isConnected||made.cards[i]!==card||cv._run!==run)return;
    if(last)t+=(now-last)/1000*(card.video?_rvSpeed:1);last=now;
    rvPaint(cv,made,i,t>end?RV_DONE:t,fmt,true);if(t<=end)requestAnimationFrame(run);else cv._run=null;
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
