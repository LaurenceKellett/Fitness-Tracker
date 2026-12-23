/* Year in review: the drawing, the story player and the saved pictures.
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
  // Text in one line, shrunk to `max` rather than cut, and cut only past 60% of its size.
  p.text=(s,x,y,o)=>{
    o=o||{};s=String(s);let size=o.size||34;const k=o.k==null?1:o.k;if(k<=0)return 0;
    p.font(size,o.w,o.fig);let w=c.measureText(s).width;
    if(o.max&&w>o.max){size=Math.max(size*.6,size*o.max/w);p.font(size,o.w,o.fig);w=c.measureText(s).width;
      if(w>o.max){while(s.length>1&&c.measureText(s+'…').width>o.max)s=s.slice(0,-1);s=s.trimEnd()+'…';w=c.measureText(s).width;}}
    c.save();c.globalAlpha*=(o.a==null?1:o.a)*k;c.fillStyle=o.c||ink;c.textAlign=o.align||'left';c.textBaseline='alphabetic';
    c.fillText(s,x,y+(1-k)*(o.rise==null?18:o.rise));c.restore();return w;
  };
  p.lines=(s,x,y,o)=>{
    p.font(o.size,o.w,o.fig);const out=[''];
    String(s).split(/\s+/).forEach(w=>{const l=out[out.length-1],n=l?l+' '+w:w;if(l&&c.measureText(n).width>o.max)out.push(w);else out[out.length-1]=n;});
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
function rvDraw(ctx,card,t,fmt,r){
  const H=RV_FMT[fmt],ink=card.ink||onFill(card.bg);
  ctx.save();ctx.fillStyle=card.bg;ctx.fillRect(0,0,RV_W,H);ctx.translate(0,(H-RV_BOX)/2);
  const p=rvPen(ctx,t,ink,H);
  p.bleed=(H-RV_BOX)/2;
  p.rect(RV_P,64,24,24,card.bg===RV_PINK?RV_INK:card.bg===RV_SPORT.Run?'#ffffff':RV_PINK);
  p.text(card.kicker||'',RV_P+42,87,{size:32,w:600});
  p.text(r.only?`${r.only[0].toUpperCase()+r.only.slice(1)}, ${r.year}${r.partial?' so far':''}`:r.partial?`${r.year}, to ${rvDay(todayISO())}`:r.year,RV_W-RV_P,87,{size:32,w:500,a:.75,align:'right'});
  card.draw(p);
  ctx.restore();
}

/* ── THE CARDS ── */
function rvCards(r,env){
  const cards=[],add=o=>cards.push(o),so=r.partial?' so far':'';
  const drawn=r.lines||[];
  const vs=(now,was)=>was>0?Math.round((now-was)/was*100):null;
  const lastYear=String(+r.year-1);
  const against=(now,was)=>{const d=vs(now,was);return d==null||Math.abs(d)>400?'':d===0?`Level with ${lastYear}${r.partial?' at this point':''}`:`${Math.abs(d)}% ${d>0?'up on':'down on'} ${lastYear}${r.partial?' at this point':''}`;};

  add({key:'cover',kicker:'Year in review',bg:RV_INK,alt:`${r.year} in review. ${r.headline}.`,draw(p){
    const cols=8,rows=6,s=RV_CW/cols,n=Math.min(cols*rows,drawn.length);
    const top=r.epic&&drawn.includes(r.epic)?r.epic:null;
    let pick=drawn;if(drawn.length>n)pick=Array.from({length:n},(_,i)=>drawn[Math.floor(i*drawn.length/n)]);
    if(top&&!pick.includes(top))pick[Math.floor(n*.6)]=top;
    if(n>=cols*2)pick.forEach((a,i)=>{const x=RV_P+(i%cols)*s,y=150+Math.floor(i/cols)*s;
      p.route(rvShape(a,1),x+14,y+14,s-28,s-28,p.at(.1+i*.028,1.1),{w:a===top?5:2.5,c:a===top?RV_PINK:'#f7f7f7',a:a===top?1:.72});});
    // Nothing with a line to draw (a year of Zwift, a year in the pool): the days themselves.
    if(n<cols*2){const per=22,q=RV_CW/per;r.days.forEach((v,i)=>{const k=p.at(.1+i*.003,.5),x=RV_P+(i%per)*q,y=160+Math.floor(i/per)*q,e=(q-6)*(.4+.6*k);
      p.rect(x+(q-6-e)/2,y+(q-6-e)/2,e,e,v.g?RV_SPORT[v.g]:'#2a2a2f',i<r.through?k:k*.4);});}
    p.fig(r.year,RV_P-12,1130,{size:330,max:RV_CW+24,k:p.raw(.5,1.1)});
    p.lines(r.headline,RV_P,1222,{size:50,w:600,max:RV_CW-114,lines:2,lh:60,k:p.at(1.3,.7)});
  }});

  {const d=against(r.mi,r.prev&&r.prev.mi),peak=Math.max(...r.months.map(m=>m.mi)),bi=r.months.findIndex(m=>m.mi===peak);
  if(r.mi>=1)add({key:'distance',kicker:'Distance',bg:RV_PINK,ink:RV_INK,alt:`${rvInt(rvDist(r.mi))} ${rvDistUnit()}${so}. ${reviewDistanceLine(r.mi)}.`,draw(p){
    p.fig(rvInt(rvDist(r.mi)),RV_P-10,390,{size:290,max:RV_CW+16,k:p.raw(.1,1.1)});
    p.text(rvDistUnit()+so,RV_P,514,{size:58,w:600,k:p.at(.7)});
    p.lines(reviewDistanceLine(r.mi),RV_P,582,{size:40,w:500,max:RV_CW,lines:2,k:p.at(.95)});
    const w=60,g=(RV_CW-12*w)/11,base=1130,h=360;
    r.months.forEach((m,i)=>{const x=RV_P+i*(w+g),k=p.at(.8+i*.05,.8),hh=peak?Math.max(m.mi?4:0,m.mi/peak*h)*k:0;
      p.rect(x,base-hh,w,hh,i===bi?'#ffffff':RV_INK);p.text(RV_MONTHS[i][0],x+w/2,base+46,{size:30,w:600,align:'center',a:i>=+todayISO().slice(5,7)&&r.partial?.4:1});});
    if(peak)p.text(rvInt(rvDist(peak)),RV_P+bi*(w+g)+w/2,base-h-20,{size:32,w:700,align:bi>10?'right':bi<1?'left':'center',k:p.at(1.7)});
    p.text(d||`${RV_MONTHS[bi]} was the longest month`,RV_P,1268,{size:36,w:600,max:RV_CW,k:p.at(1.9)});
  }});}

  {const st=r.streak,run=r.run&&r.run.from<`${r.year}-01-01`&&r.run.len>r.activeDays*.9?r.run:null;
  add({key:'days',kicker:'Days',bg:RV_PAPER,ink:RV_INK,alt:`${r.activeDays} active days${so}${run?`, and day ${run.len} in a row since ${rvDay(run.from)} ${run.from.slice(0,4)}`:st&&st.len>2?`, the longest streak ${st.len} days`:''}.`,draw(p){
    // A run that was already going on 1 January is the better story, so it takes the card.
    const f=p.fig(rvInt(run?run.len:r.activeDays),RV_P-8,330,{size:220,k:p.raw(.1,1)});
    p.text(run?'days in a row':'active days',RV_P+f.w+18,276,{size:46,w:600,max:RV_CW-f.w-10,k:p.at(.6)});p.text(run?`since ${rvDay(run.from)} ${run.from.slice(0,4)}`:`out of ${r.through}${r.partial?' so far':''}`,RV_P+f.w+18,328,{size:36,a:.65,max:RV_CW-f.w-10,k:p.at(.7)});
    const lx=74,cw=(RV_CW-lx)/31,ch=56;let doy=0;
    for(let m=0;m<12;m++){const n=new Date(+r.year,m+1,0).getDate(),y=430+m*ch;
      p.text(RV_MONTHS[m].slice(0,3),RV_P,y+34,{size:28,w:600,a:.7});
      for(let d=0;d<n;d++,doy++){const v=r.days[doy],k=p.at(.5+doy*.0042,.4),x=RV_P+lx+d*cw;
        p.rect(x,y,cw-4,ch-9,'#e4e4e6',doy<r.through?1:.45);if(v&&v.g&&k>0)p.rect(x,y+(ch-9)*(1-k),cw-4,(ch-9)*k,RV_SPORT[v.g]);}}
    let x=RV_P;const row=1160;r.sports.slice(0,6).forEach(s=>{p.rect(x,row-20,22,22,RV_SPORT[s.g]);x+=32+p.text(s.g,x+32,row,{size:28,w:500})+26;});
    if(run)p.text(r.activeDays===r.through?`Every day of ${r.year}${r.partial?' so far':''}`:`${r.activeDays} active days out of ${r.through}`,RV_P,1256,{size:36,w:600,max:RV_CW,k:p.at(2)});
    else if(st&&st.len>2)p.text(`Longest streak: ${st.len} days, ${rvDay(st.from)} to ${rvDay(st.to)}`,RV_P,1256,{size:36,w:600,max:RV_CW,k:p.at(2)});
  }});}

  if(r.sports.length>1&&r.sec>3600)add({key:'sports',kicker:'Time',bg:RV_INK,alt:`${rvInt(r.sec/3600)} hours${so}: ${r.sports.slice(0,4).map(s=>`${RV_NAME[s.g].toLowerCase()} ${Math.round(s.share*100)}%`).join(', ')}.`,draw(p){
    const f=p.fig(rvInt(r.sec/3600),RV_P-8,310,{size:200,k:p.raw(.1,1)});
    p.text('hours'+so,RV_P+f.w+18,250,{size:46,w:600,k:p.at(.6)});
    const dd=r.sec/86400;p.text(dd>=1.5?`${dd.toFixed(1)} days without stopping`:'',RV_P+f.w+18,304,{size:34,a:.75,max:RV_CW-f.w-18,k:p.at(.7)});
    const tiles=squarify(r.sports.map(s=>({...s,v:s.sec})),0,0,RV_CW,860);
    tiles.forEach((q,i)=>{const k=p.at(.5+i*.12,.8),x=RV_P+q.x,y=390+q.y,w=q.w-4,h=(q.h-4),fill=RV_SPORT[q.g],ink=onFill(fill);if(k<=0)return;
      p.c.save();p.c.beginPath();p.c.rect(x,y,w*k,h);p.c.clip();p.rect(x,y,w,h,fill);
      const big=Math.min(118,w*.3,h*.42);
      if(w>120&&h>70){p.text(RV_NAME[q.g],x+22,y+46,{size:w>260?34:26,w:600,c:ink,max:w-40});
        if(h>150)p.fig(Math.round(q.share*100)+'%',x+20,y+h-(h>240?66:26),{size:Math.max(40,big),w:400,c:ink,max:w-40});
        if(h>240)p.text(`${rvHm(q.sec)} · ${rvPlural(q.n,'time','times')}`,x+22,y+h-24,{size:28,c:ink,max:w-40});}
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
    r.away.forEach(q=>{const name=env.places?env.places(q):'',o=name&&got.find(x=>x.name===name);if(o){o.n+=q.n;if(q.from<o.from)o.from=q.from;}else got.push({name,n:q.n,from:q.from,mi:q.mi});});
    const list=got.slice(0,5),top=list[0],named=q=>q.name||rvDay(q.from);
    add({key:'away',kicker:'Away from home',bg:RV_PAPER,ink:RV_INK,alt:`As far as ${rvInt(rvDist(top.mi))} ${rvDistUnit()} from home: ${list.map(named).join(', ')}.`,draw(p){
      p.fig(rvInt(rvDist(top.mi)),RV_P-8,350,{size:240,max:RV_CW+10,k:p.raw(.1,1.1)});
      p.text(`${rvDistUnit()} from home, at the furthest`,RV_P,456,{size:44,w:600,max:RV_CW,k:p.at(.6)});
      // Each line is as long as the journey, on a square root so Cornwall is not lost beside Japan.
      const step=Math.min(152,760/list.length);
      list.forEach((q,i)=>{const y=540+i*step,k=p.at(.7+i*.16,1);p.rect(RV_P,y,Math.max(8,RV_CW*Math.sqrt(q.mi/top.mi))*k,8,RV_PINK);
        p.text(named(q),RV_P,y+62,{size:44,w:700,max:RV_CW-250,k});p.text(rvPlural(q.n,'outing','outings')+(q.name?`, from ${rvDay(q.from)}`:''),RV_P,y+104,{size:30,a:.65,max:RV_CW-250,k});
        p.fig(rvInt(rvDist(q.mi)),RV_W-RV_P,y+88,{size:70,w:400,align:'right',max:230,k:p.raw(.8+i*.16,.8)});});
    }});}

  if(r.ft>=1000){const wk=r.weekFt,peak=Math.max(...wk),pi=wk.indexOf(peak),d=against(r.ft,r.prev&&r.prev.ft);
    add({key:'climbing',kicker:'Climbing',bg:RV_SPORT.Ride,alt:`${rvInt(rvElv(r.ft))} ${rvElvUnit()} climbed${so}. ${reviewClimbLine(r.ft)}.`,draw(p){
      const base=1190,h=400,k=p.at(.4,1.6),c=p.c,x=i=>i/52*RV_W,y=v=>base-v/peak*h*k;
      const ridge=(f,a)=>{c.save();c.globalAlpha=a;c.fillStyle='#fff';c.beginPath();c.moveTo(-20,2000);wk.forEach((v,i)=>c.lineTo(x(i),y(f(v,i))));c.lineTo(RV_W+20,y(f(wk[52],52)));c.lineTo(RV_W+20,2000);c.fill();c.restore();};
      ridge((v,i)=>((wk[i-1]||v)+v*2+(wk[i+1]||v))/4*1.12,.16);ridge(v=>v,.9);
      const px=x(pi),py=y(peak);p.rect(px-13,py-40,26,26,RV_PINK,p.at(1.7));
      p.text(`Biggest week: ${rvInt(rvElv(peak))} ${rvElvUnit()}`,Math.max(RV_P,Math.min(RV_W-RV_P,px)),py-64,{size:32,w:600,align:pi>38?'right':pi<14?'left':'center',k:p.at(1.8)});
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

  {const rows=r.pbs.slice().reverse().map(b=>({l:b.label,v:fmtPRTime(b.now),w:`from ${fmtPRTime(b.was)}, ${rvDay(b.act.date)}`}))
     .concat(r.furthest.map(f=>({l:`Longest ${({Ride:'ride',Virtual:'indoor ride',Run:'run',Walk:'walk',Swim:'swim'})[f.g]}`,v:`${rvShort(f.now)} ${unit}`,w:`from ${rvShort(f.was)}, ${rvDay(f.act.date)}`})))
     .concat(r.edd.map(e=>({l:`Eddington, ${e.word}`,v:String(e.now),w:`from ${e.was}`})));
  if(rows.length)add({key:'records',kicker:'Records',bg:RV_SPORT.Run,alt:`${rvPlural(rows.length,'record','records')} broken: ${rows.map(x=>`${x.l} ${x.v}`).join(', ')}.`,draw(p){
    const list=rows.slice(0,6),f=p.fig(String(rows.length),RV_P-6,300,{size:210,k:p.raw(.1,.8)});
    p.text(rows.length===1?'record':'records',RV_P+f.w+20,240,{size:50,w:600,k:p.at(.4)});p.text('better than any year before it',RV_P+f.w+20,294,{size:36,a:.9,max:RV_CW-f.w-20,k:p.at(.5)});
    const step=Math.min(230,900/list.length);
    list.forEach((x,i)=>{const y=390+i*step,k=p.at(.7+i*.16);p.line(RV_P,y,RV_P+RV_CW*k,y,.45);
      p.text(x.l,RV_P,y+58,{size:40,w:600,max:500,k});p.text(x.w,RV_P,y+102,{size:30,a:.9,max:500,k});p.fig(x.v,RV_W-RV_P,y+96,{size:92,w:400,align:'right',max:390,k:p.raw(.8+i*.16,.8)});});
  }});}

  // A place worth having is said; tenth of ten is not a thing anyone needs telling.
  {const of=r.only?r.only:r.rank.n,place=r.rank.sec===1?`Your biggest year of ${of}`:r.rank.sec<=3?`Your ${rvTh(r.rank.sec)} biggest year of ${of}`:`${r.year} against the rest`;
  const ys=(r.years.slice(0,12).some(o=>o.y===r.year)?r.years.slice(0,12):r.years.slice(-12)).reverse(),peak=Math.max(...ys.map(o=>o.sec));
  if(ys.length>=3)add({key:'years',kicker:'Against the others',bg:RV_PAPER,ink:RV_INK,alt:`${place}, by hours${so}.`,draw(p){
    p.lines(place,RV_P,220,{size:80,w:700,max:RV_CW,lines:2,lh:92,k:p.at(.1)});
    p.text(`Hours moving${so}`,RV_P,380,{size:36,a:.7,k:p.at(.3)});
    const step=Math.min(100,860/ys.length);
    ys.forEach((o,i)=>{const y=430+i*step,k=p.at(.4+i*.07,.9),me=o.y===r.year,w=(RV_CW-260)*o.sec/peak*k;
      p.text(o.y,RV_P,y+step*.55,{size:34,w:me?700:500,a:me?1:.7});p.rect(RV_P+110,y+step*.12,w,step*.62,me?RV_PINK:'#c9c9ce');
      p.text(rvInt(o.sec/3600),RV_P+110+w+16,y+step*.55,{size:32,w:me?700:500,a:me?1:.7,k});});
  }});}

  if(r.people.length&&r.social>=3){const top=r.people.slice(0,5);
    add({key:'people',kicker:'Good company',bg:RV_SPORT.Walk,alt:`Out with someone ${r.social} times, most often ${top[0].name}.`,draw(p){
      p.lines(`Out with someone ${rvPlural(r.social,'time','times')}`,RV_P,220,{size:72,w:700,max:RV_CW,lines:2,lh:84,k:p.at(.1)});
      let y=430;top.forEach((q,i)=>{const size=[132,104,84,70,60][i],k=p.at(.4+i*.14);y+=size*.95;p.text(q.name,RV_P,y,{size,w:700,max:700,k});p.text(rvInt(q.n),RV_W-RV_P,y,{size:size*.7,w:400,fig:true,align:'right',k});y+=26;});
      if(r.kudos)p.text(`${rvInt(r.kudos)} kudos`,RV_P,1210,{size:44,w:700,k:p.at(1.3)});
      if(r.liked&&r.liked.kudos>2)p.text(`Most for ${r.liked.name} (${r.liked.kudos})`,RV_P,1262,{size:34,max:RV_CW,k:p.at(1.45)});
    }});}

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
      if(img){const w=RV_W,h=620,s=Math.max(w/img.width,h/img.height)*(1.12-.12*k);c.save();c.globalAlpha=rvClamp(k*2);c.beginPath();c.rect(0,140,w,h);c.clip();c.drawImage(img,w/2-img.width*s/2,140+h/2-img.height*s/2,img.width*s,img.height*s);c.restore();y=870;}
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
  if(q.length===4&&r.n>=20)add({key:'extremes',kicker:'The edges of the year',bg:RV_INK,alt:q.map(([l,v,a])=>`${l} ${v}, ${a.name}`).join('. ')+'.',draw(p){
    q.forEach(([l,v,a,col],i)=>{const w=RV_CW/2-5,h=555,x=RV_P+(i%2)*(w+10),y=150+Math.floor(i/2)*(h+10),k=p.at(.15+i*.16,.8),ink=onFill(col);if(k<=0)return;
      p.c.save();p.c.beginPath();p.c.rect(x,y+h*(1-k),w,h*k);p.c.clip();p.rect(x,y,w,h,col);p.text(l,x+30,y+62,{size:36,w:600,c:ink});p.fig(v,x+26,y+270,{size:150,w:400,c:ink,max:w-52,k:p.raw(.5+i*.16,.8)});
      p.lines(a.name||'',x+30,y+h-124,{size:32,w:600,c:ink,max:w-60,lines:2,lh:40});p.text(rvDay(a.date),x+30,y+h-36,{size:30,c:ink,a:.85});p.c.restore();});
  }});}

  if(r.body){const b=r.body,rows=[];
    if(b.sleep)rows.push(['An average night',rvHm(b.sleep),`over ${b.nights} nights`]);
    if(b.rhrFrom)rows.push(['Resting heart rate',`${Math.round(b.rhrFrom)} to ${Math.round(b.rhrTo)}`,'first 30 days against the last 30']);
    if(b.topSteps)rows.push(['Most steps in a day',rvInt(b.topSteps.n),rvDay(b.topSteps.d)]);
    if(b.steps||rows.length)add({key:'body',kicker:'Only you can see this one',priv:true,bg:RV_INK,alt:`Private: ${rvInt(b.steps)} steps.`,draw(p){
      if(b.steps){p.fig(rvInt(b.steps),RV_P-8,360,{size:250,max:RV_CW,k:p.raw(.1,1)});p.text('steps'+so,RV_P,470,{size:52,w:600,k:p.at(.6)});}
      rows.forEach(([l,v,s],i)=>{const y=560+i*200,k=p.at(.7+i*.16);p.line(RV_P,y,RV_P+RV_CW*k,y,.4);p.text(l,RV_P,y+66,{size:40,w:600,k});p.text(s,RV_P,y+112,{size:30,a:.75,k});p.fig(v,RV_W-RV_P,y+104,{size:86,w:400,align:'right',max:470,k:p.raw(.8+i*.16,.8)});});
      p.text('From Garmin, so it stays on this screen.',RV_P,1262,{size:32,a:.75,k:p.at(1.4)});
    }});}

  if(r.partial&&r.reach.length)add({key:'reach',kicker:'Still in reach',bg:RV_PINK,ink:RV_INK,alt:`${r.daysLeft} days left. In reach: ${r.reach.map(x=>`${rvInt(x.left)} more for ${rvInt(x.goal)} ${x.unit}`).join(', ')}.`,draw(p){
    const f=p.fig(String(r.daysLeft),RV_P-8,350,{size:250,k:p.raw(.1,.9)});p.text(r.daysLeft===1?'day left':'days left',RV_P+f.w+20,344,{size:56,w:600,k:p.at(.5)});
    r.reach.forEach((x,i)=>{const y=470+i*220,k=p.at(.5+i*.18);p.line(RV_P,y,RV_P+RV_CW*k,y,.5);p.fig(rvInt(x.goal),RV_P-4,y+112,{size:104,w:500,k:p.raw(.6+i*.18,.8)});p.text(x.unit,RV_P,y+176,{size:36,w:500,k});
      p.text(`${rvInt(x.left)} to go`,RV_W-RV_P,y+110,{size:44,w:700,align:'right',k});});
    p.text('Come back on 1 January for the whole thing.',RV_P,1262,{size:36,w:600,max:RV_CW,k:p.at(1.4)});
  }});

  add({key:'finale',kicker:r.partial?'So far':'The whole year',bg:RV_INK,alt:`${r.year}: ${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours, ${rvInt(rvElv(r.ft))} ${rvElvUnit()}, ${rvInt(r.n)} activities.`,draw(p){
    p.fig(r.year,RV_P-10,380,{size:290,max:RV_CW+16,k:p.raw(.1,1)});
    p.lines(r.headline,RV_P,466,{size:46,w:600,max:RV_CW,lines:2,lh:56,k:p.at(.6)});
    // The year as a barcode: a line a day, in the colour of whatever filled it.
    const w=RV_CW/r.len,top=Math.max(...r.days.map(d=>d.sec),1);r.days.forEach((d,i)=>{const k=p.at(.5+i*.0035,.5);p.rect(RV_P+i*w,560,Math.max(1.4,w-.5),190,d.g?RV_SPORT[d.g]:'#2b2b2f',d.g?k*(.72+.28*Math.sqrt(d.sec/top)):1);});
    const cells=[[rvInt(rvDist(r.mi)),rvDistUnit()],[rvInt(r.sec/3600),'hours'],[rvInt(rvElv(r.ft)),rvElvUnit()+' climbed'],[rvInt(r.n),'activities'],r.run&&r.run.from<`${r.year}-01-01`?[rvInt(r.run.len),'days in a row']:[rvInt(r.activeDays),'active days'],r.pbs.length?[String(r.pbs.length),r.pbs.length===1?'personal best':'personal bests']:[String(r.streak?r.streak.len:0),'day streak']];
    cells.forEach(([v,l],i)=>{const x=RV_P+(i%2)*(RV_CW/2+10),y=885+Math.floor(i/2)*162;p.fig(v,x-3,y,{size:92,w:400,max:RV_CW/2-20,k:p.raw(.9+i*.1,.8)});p.text(l,x,y+54,{size:32,w:500,a:.8,k:p.at(1+i*.1)});});
  }});
  return cards;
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
function rvGround(acts,year){
  // Newness means new against everything before it, so the whole history is walked once.
  const seen=new Set(),segs=a=>a.polylines||[],out={total:0,fresh:0,best:null};let most=0;
  [...acts].filter(a=>a.date.slice(0,4)<=year&&(a.polylines||[]).length).sort((a,b)=>a.date.localeCompare(b.date)).forEach(a=>{
    const cells=cellsOf(a,segs),mine=a.date.slice(0,4)===year;let f=0;cells.forEach(k=>{if(!seen.has(k)){f++;seen.add(k);}});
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
async function rvPrepare(year,type){
  // Place names are looked up as the page loads and kept on the device; the card uses what is there.
  let held='{}';try{held=localStorage.getItem(LOC_GEO_CACHE)||'{}';}catch(e){}
  const key=[year,type,unit,held.length,ALL_DATA.length,ALL_DATA[0]&&ALL_DATA[0].id,ZWIFT_DATA.length,hasAdminKey()&&HEALTH?HEALTH.updatedAt:'',todayISO()].join('|');
  if(_rvHeld.has(key))return _rvHeld.get(key);
  const acts=type==='All'?ALL_DATA:ALL_DATA.filter(a=>mapFilterMatches(a));
  const r=yearReview(acts,year,{unit,routes:type==='All'||type==='Virtual'||type==='Ride'?ZWIFT_DATA:[],days:type==='All'&&hasAdminKey()&&HEALTH?HEALTH.days:null});
  if(!r)return null;
  // One sport picked in the header: every card has to say so, because a picture leaves
  // the page and takes no filter with it.
  r.only=type==='All'?'':(RV_NAME[type]||type).toLowerCase();
  if(r.only)r.headline=r.headline.replace(/^Your biggest year yet$/,`Your biggest year of ${r.only} yet`).replace(/^(One of your three biggest years)$/,`$1 of ${r.only}`);
  r.lines=acts.filter(a=>a.date.slice(0,4)===r.year&&(a.polylines||[]).length).sort((a,b)=>a.date.localeCompare(b.date));
  const [photo]=await Promise.all([rvPhoto(r.gear[0]&&r.gear[0].name),rvFonts()]);
  const made={r,cards:rvCards(r,{ground:rvGround(acts,r.year),photo,places:rvPlaces(held)})};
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
 * A phone gets its own share sheet, which is where Instagram is; a computer gets a file.
 * Garmin's card is refused here as well as having no button, so no route to a picture of
 * health data exists. */
const rvStill=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
function rvBlob(made,i,fmt){
  if(made.cards[i].priv)return Promise.reject(new Error('That card is private.'));
  const cv=document.createElement('canvas');cv.width=RV_W;cv.height=RV_FMT[fmt];rvPaint(cv,made,i,RV_DONE,fmt);
  return new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(new Error('The picture could not be made.')),'image/png'));
}
async function rvFile(made,i,fmt){return new File([await rvBlob(made,i,fmt)],`${made.r.year}-${String(i+1).padStart(2,'0')}-${made.cards[i].key}-${fmt}.png`,{type:'image/png'});}
const rvCanShare=files=>{try{return matchMedia('(pointer:coarse)').matches&&!!navigator.canShare&&navigator.canShare({files});}catch(e){return false;}};
function rvDownload(f){const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000);}
let _rvReady=null;                 // pictures already made, waiting for the tap a share needs
async function rvSave(btn,made,idx,fmt){
  const say=s=>{if(btn){btn.dataset.was=btn.dataset.was||btn.textContent;btn.textContent=s;}};
  const back=()=>{if(btn&&btn.dataset.was){btn.textContent=btn.dataset.was;delete btn.dataset.was;}};
  try{
    const key=made.r.year+fmt+idx.join();let files=_rvReady&&_rvReady.key===key?_rvReady.files:null;
    if(!files){if(idx.length>1)say('Making the pictures…');files=[];for(const i of idx)files.push(await rvFile(made,i,fmt));}
    _rvReady=null;
    if(rvCanShare(files)){
      try{await navigator.share({files});back();return;}
      catch(e){
        if(e.name==='AbortError'){back();return;}
        // The pictures took longer than the tap was good for: they are ready now, so ask for another.
        if(e.name==='NotAllowedError'){_rvReady={key,files};say(`Ready: share ${rvPlural(files.length,'picture','pictures')}`);return;}
      }
    }
    for(const f of files){rvDownload(f);if(files.length>1)await new Promise(ok=>setTimeout(ok,260));}
    say('Saved');setTimeout(back,1600);
  }catch(e){console.error('Could not save the picture:',e);say('Could not save it');setTimeout(back,2400);}
}

/* ── THE STORY ── */
let _rvPlay=null;
function rvOpen(made,from){
  rvClose();
  const el=document.createElement('div');el.className='rv-play';el.id='rvPlay';el.tabIndex=-1;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',`${made.r.year} in review`);
  el.innerHTML=`<div class="rv-stage"><canvas class="rv-canvas" width="1080" height="1920" aria-hidden="true"></canvas>
    <div class="rv-segs" aria-hidden="true">${made.cards.map(()=>'<i><b></b></i>').join('')}</div>
    <div class="rv-sr" role="status" aria-live="polite"></div>
    <button type="button" class="rv-x" aria-label="Close"><span class="ms">close</span></button>
    <div class="rv-bar"><button type="button" class="rv-btn" data-rv="prev" aria-label="Previous"><span class="ms">chevron_left</span></button>
      <button type="button" class="rv-btn" data-rv="pause" aria-label="Pause"><span class="ms">pause</span></button>
      <button type="button" class="rv-btn" data-rv="next" aria-label="Next"><span class="ms">chevron_right</span></button><span class="rv-gap"></span>
      <button type="button" class="rv-btn" data-rv="story">Save story</button><button type="button" class="rv-btn" data-rv="post">Save post</button></div></div>`;
  document.body.appendChild(el);document.body.style.overflow='hidden';
  const s=_rvPlay={el,made,i:0,t:0,last:0,paused:rvStill(),held:false,raf:0,cv:el.querySelector('canvas')};
  const fit=()=>{const box=el.querySelector('.rv-stage'),k=Math.min(2,window.devicePixelRatio||1),w=Math.round(Math.min(RV_W,box.clientWidth*k));if(s.cv.width!==w){s.cv.width=w;s.cv.height=Math.round(w*16/9);}paint();};
  const paint=()=>rvPaint(s.cv,made,s.i,rvStill()?RV_DONE:s.t,'story');
  const marks=()=>{el.querySelectorAll('.rv-segs b').forEach((b,j)=>{b.style.transform=`scaleX(${j<s.i?1:j>s.i?0:rvStill()?1:rvClamp(s.t/RV_SEC)})`;});};
  const pauseIcon=()=>{const b=el.querySelector('[data-rv="pause"]');b.setAttribute('aria-label',s.paused?'Play':'Pause');b.firstElementChild.textContent=s.paused?'play_arrow':'pause';};
  const go=i=>{
    if(i>=made.cards.length){s.i=made.cards.length-1;s.t=RV_SEC;s.paused=true;pauseIcon();paint();marks();return;}
    s.i=Math.max(0,i);s.t=0;const c=made.cards[s.i];el.style.background=c.bg;el.dataset.ink=(c.ink||onFill(c.bg))===RV_INK?'dark':'light';
    el.querySelector('.rv-sr').textContent=`${s.i+1} of ${made.cards.length}. ${c.alt}`;
    el.querySelectorAll('[data-rv="story"],[data-rv="post"]').forEach(b=>{b.hidden=!!c.priv;});paint();marks();
  };
  const step=now=>{
    if(_rvPlay!==s)return;const dt=s.last?Math.min(.1,(now-s.last)/1000):0;s.last=now;
    if(!s.paused&&!s.held&&!document.hidden){s.t+=dt;if(s.t>=RV_SEC&&s.i<made.cards.length-1)go(s.i+1);else{if(s.t<3.4)paint();marks();}}
    s.raf=requestAnimationFrame(step);
  };
  Object.assign(s,{go,fit,toggle:()=>{s.paused=!s.paused;pauseIcon();}});
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b){if(s.swallow){s.swallow=false;return;}const q=s.cv.getBoundingClientRect();go(e.clientX<q.left+q.width*.33?s.i-1:s.i+1);return;}
    if(b.classList.contains('rv-x'))return rvClose();
    const what=b.dataset.rv;if(what==='prev')go(s.i-1);else if(what==='next')go(s.i+1);else if(what==='pause')s.toggle();
    else if(what==='story'||what==='post'){if(!s.paused)s.toggle();rvSave(b,made,[s.i],what);}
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
let _rvFmt='post',_rvTabKey='';
function rvYear(){
  if(isYearScope(activeYear))return activeYear;
  // January looks back; the rest of the year looks at itself.
  const y=reviewYears(ALL_DATA),t=todayISO(),want=t.slice(5,7)==='01'?String(+t.slice(0,4)-1):t.slice(0,4);
  return y.includes(want)?want:y[0];
}
async function rvRenderTab(){
  const el=document.getElementById('tab-review');if(!el)return;
  const year=rvYear(),made=await rvPrepare(year,activeType);
  if(activeTab!=='review')return;
  const years=reviewYears(ALL_DATA),peak={};years.forEach(y=>{peak[y]=0;});
  ALL_DATA.forEach(a=>{if(activeType==='All'||mapFilterMatches(a))peak[a.date.slice(0,4)]+=a.mt||0;});
  const top=Math.max(...Object.values(peak),1);
  const shelf=`<div class="rv-shelf" role="group" aria-label="Pick a year">${years.map(y=>`<button type="button" class="rv-year${y===year?' active':''}" aria-pressed="${y===year}" onclick="setYear('${y}')"><i><b style="height:${Math.max(3,Math.round(peak[y]/top*100))}%"></b></i>${y}</button>`).join('')}</div>`;
  if(!made){el.innerHTML=shelf+`<div class="mex-empty">Nothing logged in ${escapeHtml(year)} for this filter.</div>`;return;}
  const {r,cards}=made,shared=cards.map((c,i)=>c.priv?-1:i).filter(i=>i>=0);
  el.innerHTML=shelf+`<div class="rv-hero"><button type="button" class="rv-poster" data-rv-open="0" aria-label="Play ${r.year} in review"><canvas width="540" height="675" data-rv-card="0"></canvas><span class="rv-go"><span class="ms">play_arrow</span></span></button>
    <div class="rv-side"><div class="stat-label">${r.only?`${r.only[0].toUpperCase()+r.only.slice(1)}, `:''}${r.partial?`${r.year} so far`:`${r.year} in review`}</div><h2 class="rv-head">${escapeHtml(r.headline)}</h2>
    <p class="rv-p">${rvInt(rvDist(r.mi))} ${rvDistUnit()}, ${rvInt(r.sec/3600)} hours and ${rvInt(rvElv(r.ft))} ${rvElvUnit()} of climbing over ${rvPlural(r.n,'activity','activities')}, told in ${cards.length} cards.${r.partial?` ${rvPlural(r.daysLeft,'day','days')} left, so the figures will move until 31 December.`:''}</p>
    <div class="rv-acts"><button type="button" class="rv-main" data-rv-open="0">Play ${r.year}</button></div>
    <div class="rv-save"><div class="stat-label">Pictures for Instagram</div>
      <div class="chart-ctl rv-fmt" role="group" aria-label="Picture size"><button type="button" class="chart-ctl-btn${_rvFmt==='story'?' active':''}" data-rv-fmt="story" aria-pressed="${_rvFmt==='story'}">Story 9:16</button><button type="button" class="chart-ctl-btn${_rvFmt==='post'?' active':''}" data-rv-fmt="post" aria-pressed="${_rvFmt==='post'}">Post 4:5</button></div>
      <button type="button" class="rv-all" data-rv-all="${shared.join()}">Save all ${shared.length}</button></div></div></div>
    <div class="rv-grid" data-fmt="${_rvFmt}">${cards.map((c,i)=>`<figure class="rv-card"><button type="button" class="rv-thumb" data-rv-open="${i}" aria-label="${escapeAttr(c.alt)}"><canvas data-rv-card="${i}"></canvas></button><figcaption><span>${escapeHtml(c.priv?'Your body':c.kicker)}</span>${c.priv?'<em>Private</em>':`<button type="button" data-rv-one="${i}">Save</button>`}</figcaption></figure>`).join('')}</div>`;
  el._made=made;
  const key=year+activeType+unit,arrive=_rvTabKey!==key&&!rvStill();_rvTabKey=key;
  rvThumbs(el,made,arrive);
}
// Each card draws itself as it comes into view, once, and is then a still picture.
let _rvIo=null;
function rvThumbs(el,made,arrive){
  if(_rvIo)_rvIo.disconnect();
  const show=cv=>{
    const i=+cv.dataset.rvCard,hero=!!cv.closest('.rv-poster'),fmt=hero?'post':_rvFmt,w=hero?540:400;cv.width=w;cv.height=Math.round(w*RV_FMT[fmt]/RV_W);
    if(!arrive){rvPaint(cv,made,i,RV_DONE,fmt);return;}
    const t0=performance.now(),run=now=>{if(!cv.isConnected)return;const t=(now-t0)/1000;rvPaint(cv,made,i,t>3.4?RV_DONE:t,fmt);if(t<=3.4)requestAnimationFrame(run);};requestAnimationFrame(run);
  };
  const all=[...el.querySelectorAll('canvas[data-rv-card]')];
  if(!('IntersectionObserver'in window)){all.forEach(show);return;}
  _rvIo=new IntersectionObserver((es,o)=>es.forEach(e=>{if(e.isIntersecting){o.unobserve(e.target);show(e.target);}}),{threshold:.05});
  all.forEach(cv=>{const fmt=cv.closest('.rv-poster')?'post':_rvFmt;cv.width=400;cv.height=Math.round(400*RV_FMT[fmt]/RV_W);_rvIo.observe(cv);});
}
document.addEventListener('click',e=>{
  const tab=e.target.closest&&e.target.closest('#tab-review');if(!tab||!tab._made)return;
  const b=e.target.closest('button');if(!b)return;const m=tab._made;
  if(b.dataset.rvOpen!=null)rvOpen(m,+b.dataset.rvOpen);
  else if(b.dataset.rvOne!=null)rvSave(b,m,[+b.dataset.rvOne],_rvFmt);
  else if(b.dataset.rvAll!=null)rvSave(b,m,b.dataset.rvAll.split(',').map(Number),_rvFmt);
  else if(b.dataset.rvFmt){_rvFmt=b.dataset.rvFmt;tab.querySelectorAll('[data-rv-fmt]').forEach(x=>{const on=x.dataset.rvFmt===_rvFmt;x.classList.toggle('active',on);x.setAttribute('aria-pressed',on);});tab.querySelector('.rv-grid').dataset.fmt=_rvFmt;rvThumbs(tab,m,false);}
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
