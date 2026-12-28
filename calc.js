/* calc.js — the dashboard's pure derivations and formatters.
 *
 * Everything here is a function of its arguments and the scope state declared at
 * the top, with no reference to the DOM, to fetch, or to Chart.js. That is the
 * whole point of the file: it is the part of the dashboard that can be asserted
 * on in a test runner, which for a 6,000-line single-file app is otherwise
 * nothing at all.
 *
 * Loaded as a classic script by index.html — these declarations share the global
 * lexical scope with the inline script that follows, so nothing there had to
 * change to keep using them. The module.exports at the bottom is what lets Vitest
 * require the same file; it is skipped in the browser, where `module` is undefined.
 *
 * If you add a function here, add a test for it in test/calc.test.js.
 */

/* ── SCOPE STATE ──
 * Unit, period and sport filter. Declared here rather than in index.html because
 * the formatters below read `unit` directly and a second declaration of the same
 * name in a later classic script is a SyntaxError, not a shadow. index.html
 * assigns to these as before.
 */
let unit='mi',activeYear='All',activeType='All',activeTab='summary';

const SOC_EMOJI=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}]/gu;

function fmtDist(v){if(v==null)return'—';const d=unit==='mi'?v:v*1.60934;return parseFloat(d>=100?d.toFixed(0):d.toFixed(1)).toLocaleString('en-GB');}

function distUnit(){return unit;}

function fmtElv(ft){if(!ft&&ft!==0)return'—';if(unit==='km')return Math.round(ft*0.3048).toLocaleString('en-GB')+'m';return Math.round(ft).toLocaleString('en-GB')+'ft';}

function fmtElevUnit(){return unit==='km'?'m':'ft';}

function fmtElevVal(ft){return unit==='km'?ft*0.3048:ft;}

function fmtTime(s){if(!s)return'—';const h=Math.floor(s/3600),m=Math.floor((s%3600)/60);return h>0?h.toLocaleString('en-GB')+'h '+String(m).padStart(2,'0')+'m':m+'m';}

function fmtSpeed(mph){if(!mph||mph<=0)return'—';const v=unit==='mi'?mph:mph*1.60934;return v.toFixed(1)+(unit==='mi'?' mph':' km/h');}

// Round to whole seconds FIRST, then split. Rounding the remainder on its own let
// 479.7 s/mi print as "7:60/mi" — a time that does not exist, and it was on screen
// for roughly one pace in fifty.
function fmtPace(s_per_mi){if(!s_per_mi||s_per_mi<=0||s_per_mi>3600)return'—';const raw=unit==='mi'?s_per_mi:s_per_mi/1.60934;const t=Math.round(raw);const m=Math.floor(t/60),sec=t%60;return m+':'+String(sec).padStart(2,'0')+'/'+(unit==='mi'?'mi':'km');}

function fmtDate(d){if(!d)return'—';const[y,m,dn]=d.split('-');return dn+'/'+m+'/'+y;}

function fmtNum(n){return n!=null?Math.round(n).toLocaleString('en-GB'):'—';}

function fmtCal(c){return c?c.toLocaleString('en-GB'):'—';}

// ── RECORDS ──
// Garmin times come with thirteen decimals. Rounded before it is split, so 59.7 seconds is
// the next minute rather than ":60".
function fmtPRTime(s){s=Math.round(s);if(!s)return'—';const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;return h>0?`${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`:m+':'+String(sec).padStart(2,'0');}

function fmtHours(sec){
  if(sec<3600)return Math.round(sec/60)+'m';
  const h=sec/3600;
  return (h<10?h.toFixed(1):Math.round(h))+'h';
}

// "12,480" from 12480.4, in the app's locale. Chips are figures, not prose.
function chipNum(v,dp){return Number(dp?(+v).toFixed(dp):Math.round(v)).toLocaleString('en-GB');}

function artFor(n){return /^(8|11|18)(\D|$)/.test(String(n))?'an':'a';}

function escapeAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// Swim means swimming. Kayaking used to be folded in here on the grounds that it
// happens in water, and the Records tab then reported a paddled distance as a
// swimming best — 5km "swims" nobody swam. Being on the water and being in it are
// different sports with different speeds, and nothing downstream can tell them
// apart once they share a group. Strava has one `Swim` type covering pool, indoor
// and open water; the boats (Kayaking, Canoeing, Rowing, StandUpPaddling, Surfing,
// Kitesurf, Windsurf, Sail) are craft you sit on and go to Other with the rest.
function typeGroup(t){
  if(t==='VirtualRide')return'Virtual';
  if(['Ride','EBikeRide','Velomobile'].includes(t))return'Ride';
  if(['Run','TrailRun'].includes(t))return'Run';
  if(t==='Walk')return'Walk';
  if(t==='Swim')return'Swim';
  return'Other';
}

// Map tab only: Ride folds in Virtual, everything not Ride/Walk/Run/Swim is Other
function mapTypeGroup(t){
  if(t==='Ride'||t==='VirtualRide')return'Ride';
  if(t==='Walk')return'Walk';
  if(t==='Run')return'Run';
  if(t==='Swim')return'Swim';
  return'Other';
}

// The Map used to match the raw Strava type, so choosing Ride silently excluded
// VirtualRide and EBikeRide while every other tab folded them in.
// Does this activity pass the header's sport filter? The rule — All matches
// everything, Ride folds Virtual in with it, anything else is exact — was written
// out by hand in three places, which is two too many for something every tab
// depends on agreeing about.
function typeMatches(a){
  if(activeType==='All')return true;
  const g=typeGroup(a.type);
  if(activeType==='Ride')return g==='Ride'||g==='Virtual';
  return g===activeType;
}

function isFootSport(g){return g==='Run'||g==='Walk';}

// Strava's workout_type: 1 is a race for runs, 11 is a race for rides.
function isRace(a){return a.wtype===1||a.wtype===11;}

// The highest point an activity reached, or 0 when the barometer made it up. Nobody stands
// further above the lowest point of a ride than the ride climbed, give or take what the
// climbing figure smooths away: a 16,000 ft summit with 2,000 ft of climbing is a fault.
// The price is a one-way descent, which starts at its top and is turned away with them.
function highPoint(a){
  const hi=a.elev_hi||0;
  if(!hi||a.elev_lo==null)return hi;
  return hi-a.elev_lo<=(a.elv||0)*1.15+150?hi:0;
}

// ── DAY OF YEAR ──
// The unit that makes a part-finished year comparable with a finished one. A
// year-to-date total held up against a full previous year is not a comparison,
// it is a subtraction with nine months missing from one side.
function dayOfYear(dateStr){
  const[y,m,d]=dateStr.split('-').map(Number);
  return Math.round((Date.UTC(y,m-1,d)-Date.UTC(y,0,1))/86400000)+1;
}

function daysBetween(d1,d2){return Math.round((new Date(d2)-new Date(d1))/86400000)+1;}

// How long a thing was in service, in calendar years and months. Calendar rather
// than averaged (365.25 days, 30.44 days): "first worn in March, last worn in
// September" is seven months to anyone counting on their fingers, and a figure
// that disagrees with the two dates printed either side of it reads as a bug
// rather than as a rounding convention.
//
// Note this measures first logged use to last logged use — the only span the
// activity data actually supports. It is not purchase to retirement: Strava's
// gear record carries neither date.
function fmtServiceSpan(first,last){
  if(!first||!last)return'\u2014';
  const[y1,m1,d1]=first.split('-').map(Number);
  const[y2,m2,d2]=last.split('-').map(Number);
  let months=(y2-y1)*12+(m2-m1);
  // Not a whole month until the day of the month comes round again.
  if(d2<d1)months--;
  if(months<0)return'\u2014';
  // Under a month there is nothing to round to, so say it in days. daysBetween
  // counts inclusively, so a thing used once reads "1d" rather than "0d".
  if(months===0)return daysBetween(first,last)+'d';
  const y=Math.floor(months/12),m=months%12;
  if(!y)return m+'m';
  return m?`${y}y ${m}m`:`${y}y`;
}

// Enumerate every month from first to last inclusive, including the empty ones —
// a rolling total that skipped a month with no activities would quietly shorten
// its own window and overstate the result.
function monthsBetween(first,last){
  const out=[];let [y,m]=first.split('-').map(Number);
  const [ly,lm]=last.split('-').map(Number);
  while(y<ly||(y===ly&&m<=lm)){out.push(y+'-'+String(m).padStart(2,'0'));m++;if(m>12){m=1;y++;}}
  return out;
}

function monthLabel(m){const[y,mo]=m.split('-');return new Date(y,mo-1).toLocaleDateString('en-GB',{month:'short',year:'2-digit'});}

// ── ROUTE SHAPE ──
// Loop, out-and-back, or point-to-point, read off the polyline the map already
// decodes. No new field is needed: end_latlng would only tell you whether the
// finish is near the start, which cannot separate a loop from an out-and-back —
// both return to where they began. The retrace test below can.
function haversineMi(a,b){
  const R=3958.8,toRad=d=>d*Math.PI/180;
  const dLat=toRad(b[0]-a[0]),dLng=toRad(b[1]-a[1]);
  const s1=Math.sin(dLat/2),s2=Math.sin(dLng/2);
  const h=s1*s1+Math.cos(toRad(a[0]))*Math.cos(toRad(b[0]))*s2*s2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}

function decodePolylinePts(str){
  let i=0,lat=0,lng=0;const pts=[];
  while(i<str.length){
    let b,shift=0,val=0;
    do{b=str.charCodeAt(i++)-63;val|=(b&0x1f)<<shift;shift+=5;}while(b>=0x20);
    lat+=(val&1)?~(val>>1):(val>>1);shift=val=0;
    do{b=str.charCodeAt(i++)-63;val|=(b&0x1f)<<shift;shift+=5;}while(b>=0x20);
    lng+=(val&1)?~(val>>1):(val>>1);
    pts.push([lat/1e5,lng/1e5]);
  }
  return pts;
}

// GEAR_IMAGES is hand-keyed on the Strava nickname, so any rename, case change or stray
// punctuation used to drop the photo silently. Match on a normalised key instead.
function gearKey(s){return String(s).toLowerCase().replace(/[^a-z0-9]/g,'');}

// The filename a photo for this item should have. Adding a picture used to mean
// editing the GEAR_IMAGES map above as well as dropping the file in; now the
// file alone is enough, because an unlisted item is guessed at by name and the
// existing onerror handler quietly swaps in the sport icon when the guess is
// wrong. The map stays for the cases a slug cannot reach — "Eddy Merckx" and
// "Merckx EMX-3" being one bike with one photo.
function gearSlug(name){
  return String(name||'').toLowerCase()
    .replace(/[''’]/g,'')
    .replace(/[^a-z0-9]+/g,'-')
    .replace(/^-+|-+$/g,'');
}

function socCanon(name){
  return String(name||'')
    .replace(SOC_EMOJI,' ')
    .normalize('NFD').replace(/[̀-ͯ]/g,'')
    .replace(/['’`.]/g,'')
    .replace(/[^A-Za-z0-9 ]+/g,' ')
    .trim().replace(/\s+/g,' ')
    .toLowerCase();
}

function socInitials(name){
  return String(name).trim().split(/\s+/).map(w=>w[0]||'').slice(0,2).join('').toUpperCase();
}

function extractPartners(name){
  if(!name)return[];
  const m=name.match(/\bw\/\s*(.+)/i);
  if(!m)return[];
  return m[1].trim().split(/,\s*|\s+&\s+|\s+and\s+/i).map(p=>p.trim().replace(/\s*[-–—#].*/,'')).filter(p=>p.length>1&&p.length<35);
}

function formatUpdatedAt(isoString) {
  if (!isoString) return '';
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diff < 60)  return 'Updated just now';
  if (diff < 3600) return `Updated ${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `Updated ${Math.floor(diff / 3600)}h ago`;
  return `Updated ${Math.floor(diff / 86400)}d ago`;
}

// Longest run of consecutive active days, and whether it is the one you are on.
function recLongestStreak(acts){
  const days=[...new Set(acts.map(a=>a.date))].sort();
  if(!days.length)return null;
  let bestLen=0,bestTo=null,len=0,prev=null,startOf={};
  let curStart=null;
  days.forEach(d=>{
    if(prev&&(new Date(d)-new Date(prev))/86400000===1)len++;
    else{len=1;curStart=d;}
    if(len>bestLen){bestLen=len;bestTo=d;startOf[d]=curStart;}
    prev=d;
  });
  if(!bestTo)return null;
  const last=days[days.length-1];
  const daysSinceEnd=Math.floor((new Date()-new Date(last+'T12:00:00'))/86400000);
  return{len:bestLen,from:startOf[bestTo],to:bestTo,current:bestTo===last&&daysSinceEnd<=1};
}

// Rounded DOWN, never to nearest: a 14.7 run fills 14, not 15. One activity fills one
// bucket, so a second 12-unit ride adds nothing.
function mexBuckets(acts){
  const b=new Map();
  acts.forEach(a=>{
    const d=actDistIn(a);
    if(!(d>=1))return;
    const n=Math.floor(d),g=typeGroup(a.type);
    const cur=b.get(n)||{counts:{}};
    cur.counts[g]=(cur.counts[g]||0)+1;
    b.set(n,cur);
  });
  return b;
}

function mexOf(buckets){let n=1;while(buckets.has(n))n++;return n-1;}

/* ── ZWIFT ROUTE TIME ESTIMATE ──
 *
 * Every completed route carries the time it actually took, so the outstanding ones
 * do not need a guess from first principles — they need the same rider's own history
 * fitted and extrapolated.
 *
 * The model is deliberately the simplest thing that respects the physics:
 *
 *     seconds = a x distance_mi + b x elevation_ft
 *
 * Two coefficients, no intercept, fitted by ordinary least squares. No intercept
 * because a route of no length takes no time, and letting the line float gave a
 * meaningless positive constant that made every short segment look slow.
 *
 * `a` is seconds per flat mile (3600/a is a speed you can sanity-check) and `b` is
 * the seconds each foot of climbing adds on top. Both are interpretable, which
 * matters more here than squeezing out the last of the variance: if the fit ever
 * reports 40 mph or a negative climbing cost, something is wrong with the data and
 * the numbers say so out loud.
 *
 * Fitted on 313 completed routes this reads ~24.8 mph on the flat and ~7.3 minutes
 * per 1000 ft climbed, R2 0.984, typical error under six minutes.
 *
 * WHY THE SPEED FILTER: the logged times are hand-entered and some are impossible —
 * a 19.8-mile route recorded as 60 seconds, a 6.5-mile one as 44. Three such rows
 * dragged the fitted flat speed up and the climbing cost with it. Anything implying
 * an average outside 4-40 mph is refused a vote; it is not a real ride time and the
 * fit is better without it.
 */
const ZW_MIN_MPH=4, ZW_MAX_MPH=40, ZW_MIN_FIT=8;

// A completed route only informs the fit if it has all three numbers and the time it
// claims is one a person could actually have ridden.
function zwiftFitRows(routes){
  return (routes||[]).filter(r=>{
    const d=r.distance_mi,e=r.elevation_ft,t=r.time_sec;
    if(!(d>0)||!(t>0)||e==null||!isFinite(e))return false;
    const mph=d/(t/3600);
    return mph>=ZW_MIN_MPH&&mph<=ZW_MAX_MPH;
  });
}

/* Least squares through the origin. Returns null when there is not enough to fit,
 * so a caller shows nothing rather than a confident number built on four rides.
 *
 * If the two columns are collinear — every route climbing the same feet per mile —
 * the determinant collapses and the split between "distance" and "climbing" is
 * arbitrary. The same happens if the fit comes back saying climbing makes you
 * faster. Both fall back to distance alone, which is worse but never absurd.
 */
function zwiftFit(routes){
  const rows=zwiftFitRows(routes);
  if(rows.length<ZW_MIN_FIT)return null;
  let sdd=0,sde=0,see=0,sdt=0,set_=0,stt=0;
  rows.forEach(({distance_mi:d,elevation_ft:e,time_sec:t})=>{
    sdd+=d*d;sde+=d*e;see+=e*e;sdt+=d*t;set_+=e*t;stt+=t*t;
  });
  const det=sdd*see-sde*sde;
  let a=null,b=0;
  if(Math.abs(det)>1e-6){
    a=(sdt*see-set_*sde)/det;
    b=(sdd*set_-sde*sdt)/det;
  }
  if(a==null||!(a>0)||b<0){a=sdd?sdt/sdd:null;b=0;}
  if(!(a>0))return null;
  // Uncentred R2 and the typical miss, so the tab can say how much to trust this.
  const ssRes=stt-2*(a*sdt+b*set_)+(a*a*sdd+2*a*b*sde+b*b*see);
  return {
    a,b,n:rows.length,
    mph:3600/a,
    minPer1000ft:b*1000/60,
    r2:stt?Math.max(0,1-ssRes/stt):0,
    rmseSec:Math.sqrt(Math.max(0,ssRes)/rows.length),
  };
}

function zwiftPredictSec(fit,distanceMi,elevationFt){
  if(!fit||!(distanceMi>0))return null;
  return fit.a*distanceMi+fit.b*(elevationFt>0?elevationFt:0);
}

// H:MM:SS, or M:SS under an hour — the same shape the logged times already use.
function fmtEstTime(sec){
  if(sec==null||!isFinite(sec)||sec<0)return'—';
  const t=Math.round(sec);
  const h=Math.floor(t/3600),m=Math.floor((t%3600)/60),s=t%60;
  return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
          :`${m}:${String(s).padStart(2,'0')}`;
}

/* ── EDDINGTON ──
 *
 * E is the largest number for which you have E days of at least E units. It is
 * governed by the MIDDLE of a history rather than its top: one enormous ride does
 * nothing for it, and neither does a thousand short ones. Every step costs at
 * least one more qualifying day than the last, which is the whole appeal and also
 * why it flattens off — going from 80 to 81 means another day at 81+, and you
 * already need 80 of them.
 *
 * Counted by DAY by default, which is Eddington's own definition — he counted
 * days, not rides. Per activity is offered alongside because it is how most people
 * describe it out loud.
 *
 * Neither basis dominates the other, which is not obvious and is worth stating.
 * Splitting a day across two rides lowers each distance but raises the COUNT of
 * entries, and E is capped by both: two 30s and a 50 give days of [60,50] and an E
 * of 2, but rides of [50,30,30] and an E of 3. Per day is usually the higher figure
 * for a history of single-outing days; it is not a rule, and the tab shows whichever
 * basis you asked for rather than the flattering one.
 *
 * Like Mex, this follows the mi/km switch and is a different number in each. Only
 * the mile figure is comparable with what cyclists usually quote.
 */
function eddDistances(acts,basis){
  if(basis==='ride')return acts.map(actDistIn).filter(d=>d>0).sort((a,b)=>b-a);
  const byDay={};
  acts.forEach(a=>{const d=actDistIn(a);if(d>0)byDay[a.date]=(byDay[a.date]||0)+d;});
  return Object.values(byDay).sort((a,b)=>b-a);
}

// `sorted` descending. Once an entry falls below its own rank nothing after it can
// recover — the entries only get smaller and the rank only gets bigger — so the
// walk stops there rather than scanning a whole history.
function eddingtonOf(sorted){
  let e=0;
  for(let i=0;i<sorted.length;i++){if(sorted[i]>=i+1)e=i+1;else break;}
  return e;
}

// How many further qualifying days a target would take. The honest version of
// "what do I do next": reaching E+1 is not one more ride, it is however many days
// at E+1 or more you are still short of.
function eddingtonNeed(sorted,target){
  if(!(target>0))return 0;
  let have=0;
  while(have<sorted.length&&sorted[have]>=target)have++;
  return Math.max(0,target-have);
}

// The curve behind the number: for every threshold, how many days clear it. Your
// Eddington is where that falling count meets the rising threshold. Walks one
// pointer down the sorted list rather than counting the list again per threshold.
function eddingtonCurve(sorted,upTo){
  const out=[];let i=sorted.length;
  for(let n=1;n<=upTo;n++){
    while(i>0&&sorted[i-1]<n)i--;
    out.push({n,days:i});
  }
  return out;
}

function actDistIn(a){
  if(unit==='mi')return a.dist_mi||0;
  return a.dist_km!=null?a.dist_km:(a.dist_mi||0)*1.60934;
}

// Distance in the displayed unit, summed. Every chart below works in whatever the
// header is set to rather than converting at the last moment and rounding twice.
function distIn(a){return unit==='mi'?(a.dist_mi||0):(a.dist_mi||0)*1.60934;}

/* Walks back from today until it finds a day with nothing logged.
 *
 * This replaces an inline loop that carried a `if(k>400)break` guard, which was
 * not a safety net but a ceiling: a streak longer than 401 days reported exactly
 * 401, every time, while the longest-streak figure beside it — which has no such
 * guard — happily reported the true length. Two algorithms, one answer each, and
 * the wrong one was the headline.
 *
 * There is no bound here and none is needed: the set of trained days is finite, so
 * the walk always reaches a day that is missing from it and stops.
 */
function recCurrentStreak(acts,today){
  const days=new Set((acts||[]).map(a=>a.date));
  if(!days.size)return 0;
  const d=new Date((today||todayISO())+'T00:00:00Z');
  let cur=0;
  for(let k=0;;k++){
    const iso=d.toISOString().slice(0,10);
    if(days.has(iso))cur++;
    // Today not being logged yet is not a broken streak, so the count may start
    // at yesterday. Any earlier gap ends it.
    else if(k>0)break;
    d.setUTCDate(d.getUTCDate()-1);
  }
  return cur;
}

/* ── SCOPE PERIODS ──
 * The period control used to offer exactly two things: one calendar year, or all
 * time. For training, the calendar year is usually the wrong window — nothing about
 * your form resets on January 1st — so three rolling windows sit alongside the
 * years. They are tokens in the same slot as the year, which is what keeps the URL,
 * the saved view and every consumer on one concept rather than two.
 *
 * `todayISO` is deliberately local, not UTC: "the last 30 days" has to end on the
 * day you think it is, and after 1am BST those two disagree.
 */
const ROLLING_PERIODS={
  '30d':{days:30,label:'Last 30 days',short:'30d'},
  '90d':{days:90,label:'Last 90 days',short:'90d'},
  '12m':{days:365,label:'Last 12 months',short:'12m'},
};
const ROLLING_ORDER=['30d','90d','12m'];

// The calendar date a Date falls on where the reader is. toISOString() alone answers in
// UTC, so through British Summer Time local midnight comes out as the day before.
function localISO(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
function todayISO(){return localISO(new Date());}
function isYearScope(v){return /^\d{4}$/.test(String(v==null?activeYear:v));}
function isRollingScope(v){return ROLLING_ORDER.indexOf(String(v==null?activeYear:v))!==-1;}

// Inclusive of today, so "30 days" spans today and the 29 before it.
function periodStart(scope,today){
  const p=ROLLING_PERIODS[scope];
  if(!p)return null;
  const d=new Date((today||todayISO())+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-(p.days-1));
  return d.toISOString().slice(0,10);
}
function scopeIncludes(dateStr,scope,today){
  if(!dateStr)return false;
  const sc=scope==null?activeYear:scope;
  if(sc==='All')return true;
  if(isYearScope(sc))return String(dateStr).slice(0,4)===String(sc);
  const t=today||todayISO();
  const from=periodStart(sc,t);
  if(!from)return true;               // an unknown token must not hide everything
  const d=String(dateStr).slice(0,10);
  return d>=from&&d<=t;
}
function periodLabel(scope){
  const sc=scope==null?activeYear:scope;
  if(sc==='All')return'All time';
  if(ROLLING_PERIODS[sc])return ROLLING_PERIODS[sc].label;
  return String(sc);
}
// Reads as a sentence fragment after a figure: "142 mi in 2026" / "…in the last 30 days".
function periodPhrase(scope){
  const sc=scope==null?activeYear:scope;
  if(sc==='All')return'across your whole history';
  if(ROLLING_PERIODS[sc])return'in the '+ROLLING_PERIODS[sc].label.toLowerCase();
  return'in '+String(sc);
}
function isValidScope(v){return v==='All'||isYearScope(v)||isRollingScope(v);}

/* ── ROLLING WEEKLY SERIES ──
 * The shape behind both hero charts: for every day in the window, the total over
 * the preceding 7 days and the preceding 28 days put on the same weekly scale.
 *
 * `pick` decides what is being totalled, and returns it in its final unit — hours
 * for training load, miles or kilometres for distance. Keeping the conversion in
 * the caller is what lets one function serve both without knowing about either.
 *
 * Days before the window still count towards a 28-day average that reaches back
 * over its edge, so the first plotted point is a real average rather than a ramp
 * up from zero. Only the plotting starts at the window.
 *
 * Dates are anchored at local noon and stepped in whole days. Midnight would drift
 * across a DST boundary and produce a repeated or skipped day in the series.
 *
 * The 28-day line is WEIGHTED (see CHRONIC_WEIGHTS). A flat 28-day average is a
 * box filter, and a box filter is the worst-behaved smoother there is: every day
 * enters the window at full weight and leaves it at full weight 28 days later. One
 * long ride therefore steps the line up the day you ride it, holds it flat for four
 * weeks, and steps it down again on a day you may not have trained at all — a jolt
 * created by the filter rather than by anything that happened. Tapering the weights
 * to almost nothing at both ends removes both edges.
 */
/* Weights for the 28-day line: a raised cosine (Hann), heaviest in the middle of
 * the window and tapering to almost nothing at both ends.
 *
 * Why this shape, having measured the alternatives on a year of realistic data
 * (roughness = mean day-to-day change, turns = direction changes, step = worst
 * single-day move; all on the same series, lower is smoother):
 *
 *   flat 28 days (what this replaced)   roughness 0.358   turns 138   step 1.98
 *   exponential decay, 28-day constant            0.514   turns 174   step —
 *   triangular, newest day heaviest               0.511   turns 174   step 3.21
 *   raised cosine, 28 days                        0.182   turns  25   step 0.76
 *
 * The two obvious candidates are both WORSE than the flat average, which is the
 * opposite of what you would guess. Exponential decay is the textbook answer for
 * training load and it decays beautifully — but it reacts to each new day with a
 * fixed share of that day's total, so a five-hour ride jolts it harder than the
 * flat average does. Same for any weighting that puts the most weight on the
 * newest day. Smoothness comes from tapering at BOTH ends, not one.
 *
 * The centre of mass is 13.5 days back — identical to the flat average — so this
 * is not a slower line, just a cleaner one. Across the same year the two differ in
 * mean by 0.02 h/wk, which is why the figures under the chart did not move.
 */
const CHRONIC_DAYS=28;
const CHRONIC_WEIGHTS=Array.from({length:CHRONIC_DAYS},(_,k)=>
  0.5-0.5*Math.cos(2*Math.PI*(k+1)/(CHRONIC_DAYS+1)));
const CHRONIC_WEIGHT_SUM=CHRONIC_WEIGHTS.reduce((s,v)=>s+v,0);

function rollingWeekly(acts,pick,opts){
  const o=opts||{};
  const today=o.today||todayISO();
  const scope=o.scope===undefined?activeYear:o.scope;

  const byDay={};
  (acts||[]).forEach(a=>{byDay[a.date]=(byDay[a.date]||0)+(pick(a)||0);});

  // The window ends today for an open-ended scope, or on the last day of the year
  // being looked at — showing "the last 365 days" of 2019 would end the line on a
  // date that has not happened in that year's terms.
  const end=isYearScope(scope)
    ? (String(scope)<today.slice(0,4)?scope+'-12-31':today)
    : today;
  // A rolling scope plots its own length plus the 28-day base it is measured
  // against, so the first point still has a full base behind it.
  const span=isYearScope(scope)?370
    :(isRollingScope(scope)?ROLLING_PERIODS[scope].days+28:365);

  const endMs=new Date(end+'T12:00:00').getTime();
  const startMs=endMs-(span-1)*86400000;
  const dayAt=ms=>{
    const d=new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const sumBack=(ms,days)=>{
    let t=0;
    for(let k=0;k<days;k++)t+=byDay[dayAt(ms-k*86400000)]||0;
    return t;
  };
  // Weighted mean of the same 28 days, back on a weekly scale. Written as a mean
  // times seven rather than a sum over four so the weights can be anything: with
  // CHRONIC_WEIGHTS all ones this is exactly the flat average it replaces.
  const weightedBack=ms=>{
    let t=0;
    for(let k=0;k<CHRONIC_DAYS;k++)t+=(byDay[dayAt(ms-k*86400000)]||0)*CHRONIC_WEIGHTS[k];
    return t/CHRONIC_WEIGHT_SUM*7;
  };

  const labels=[],acute=[],chronic=[];
  for(let ms=startMs;ms<=endMs;ms+=86400000){
    labels.push(dayAt(ms));
    // The 7-day line is left as a plain total. It is the "what have I just done"
    // line and it is supposed to react; smoothing both would leave nothing to read
    // the smooth one against.
    acute.push(+sumBack(ms,7).toFixed(2));
    chronic.push(+weightedBack(ms).toFixed(2));
  }

  const dates=Object.keys(byDay);
  return{
    labels,acute,chronic,end,span,
    hasData:dates.some(d=>d>=labels[0]&&d<=end),
    latest:{acute:acute[acute.length-1]||0,chronic:chronic[chronic.length-1]||0},
    peak:acute.length?Math.max.apply(null,acute):0,
  };
}

/* ── THE CALENDAR WEEK ──
 * "This week" on the Summary tab means the week you are standing in — Monday to
 * today — and not the last seven days. The two are only the same thing on a Sunday
 * evening. A rolling window answers "what have I just done", which is the question
 * the hero CHART answers and why its lines stay rolling; the figure above it
 * answers "how is this week going", and on a Monday morning the honest answer to
 * that is usually nothing yet.
 *
 * Weeks run Monday to Sunday, matching weeklyLoadStats below and the week people
 * actually plan in.
 *
 * ── What it is measured against ──
 * A part-week cannot be held against a whole-week average: on Tuesday you would be
 * "80% below your base" every single week, which is noise dressed as a warning. So
 * the base here is the SAME SLICE of the preceding weeks — Monday-to-Tuesday of the
 * last four weeks, averaged — which is a like-for-like comparison and needs no
 * pro-rating. Pro-rating a weekly average by days elapsed would assume training is
 * spread evenly across the week, and almost nobody's is; it would mark every
 * weekend-loaded week as behind until Saturday.
 *
 * Empty weeks count towards that average. They are real weeks, and dropping them
 * would quietly compare you against your good weeks only.
 *
 * Early in the week the ratio is built on very little — one Monday session against
 * four previous Mondays — so it moves hard. That is a true reading of a small
 * sample rather than a fault, but it is why the figure leads and the ratio follows.
 */
const WEEK_BASE_WEEKS=4;

// Monday of the week containing `iso`. Anchored at local noon like every other date
// step in this file, so a DST boundary cannot move it onto the day before.
function weekStartISO(iso){
  const d=new Date(iso+'T12:00:00');
  d.setDate(d.getDate()-((d.getDay()+6)%7));   // getDay: 0=Sun; (d+6)%7 puts Mon=0
  return isoOf(d.getTime());
}

function isoOf(ms){
  const d=new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function calendarWeek(acts,pick,opts){
  const o=opts||{};
  const today=o.today||todayISO();
  const back=o.weeks===undefined?WEEK_BASE_WEEKS:o.weeks;

  const byDay={};
  (acts||[]).forEach(a=>{byDay[a.date]=(byDay[a.date]||0)+(pick(a)||0);});

  const weekStart=weekStartISO(today);
  const startMs=new Date(weekStart+'T12:00:00').getTime();
  // Days of this week that have happened, today included: Monday is 1, Sunday is 7.
  const elapsed=Math.round((new Date(today+'T12:00:00').getTime()-startMs)/86400000)+1;

  const sliceFrom=(ms,n)=>{let s=0;for(let k=0;k<n;k++)s+=byDay[isoOf(ms+k*86400000)]||0;return s;};

  const total=sliceFrom(startMs,elapsed);

  const prior=[];
  for(let w=1;w<=back;w++){
    const ms=startMs-w*7*86400000;
    prior.push({start:isoOf(ms),toDate:sliceFrom(ms,elapsed),full:sliceFrom(ms,7)});
  }
  const mean=xs=>xs.length?xs.reduce((s,v)=>s+v,0)/xs.length:0;
  const pace=mean(prior.map(p=>p.toDate));
  const fullWeek=mean(prior.map(p=>p.full));

  return{
    weekStart,elapsed,total,pace,fullWeek,prior,
    complete:elapsed===7,
    ratio:pace>0?total/pace:0,
    days:Array.from({length:7},(_,k)=>{
      const date=isoOf(startMs+k*86400000);
      return{date,value:byDay[date]||0,future:k>=elapsed};
    }),
  };
}

/* ── WEEKLY TOTALS ──
 * The last N calendar weeks, Monday to Sunday, oldest first, the current week as far
 * as it has got. What the sparklines under the sport rows are drawn from: weekly,
 * not daily, because a day-by-day series for anything but the main sport is mostly
 * zeros and reads as noise rather than a shape.
 */
function weeklyTotals(acts,pick,opts){
  const o=opts||{};
  const today=o.today||todayISO();
  const weeks=o.weeks||12;
  const start=new Date(weekStartISO(today)+'T12:00:00').getTime();
  const out=new Array(weeks).fill(0);
  (acts||[]).forEach(a=>{
    // Whole days between this week's Monday and the activity, DST-proof at noon.
    const days=Math.round((new Date(a.date+'T12:00:00').getTime()-start)/86400000);
    if(days>6)return;                                   // after this week: not possible, but not counted
    const back=days>=0?0:Math.ceil(-days/7);            // 0 = this week, 1 = last week, …
    if(back>=weeks)return;
    out[weeks-1-back]+=pick(a)||0;
  });
  return out;
}

/* ── THE CALENDAR MONTH AND YEAR ──
 * The hero cards can be read by month or by year as well as by week, and the
 * arithmetic is the calendar week's, one size up: the period you are standing in, from
 * its first day to today, held against the SAME SLICE of the periods before it — the
 * first fourteen days of each of the last three months, or the first 257 days of each
 * of the last three years — averaged. The reasoning holds at every size: a part-month
 * against whole months would call the 3rd of every month a collapse.
 */
const PERIOD_BASE={week:WEEK_BASE_WEEKS,month:3,year:3};

function periodStartISO(iso,unit){
  if(unit==='week')return weekStartISO(iso);
  if(unit==='year')return iso.slice(0,4)+'-01-01';
  return iso.slice(0,7)+'-01';
}
// The first day of the period `n` before the one containing `iso`.
function periodBackISO(iso,unit,n){
  if(unit==='week')return isoOf(new Date(weekStartISO(iso)+'T12:00:00').getTime()-n*7*86400000);
  const d=new Date(iso+'T12:00:00');
  if(unit==='year')return String(d.getFullYear()-n)+'-01-01';
  const m=new Date(d.getFullYear(),d.getMonth()-n,1,12);
  return `${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,'0')}-01`;
}
function periodLength(startISO,unit){
  if(unit==='week')return 7;
  const d=new Date(startISO+'T12:00:00');
  if(unit==='year')return daysInYear(d.getFullYear());
  return new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
}

// The same shape whatever the unit: start, elapsed, length, total, pace (the base's
// same-slice average), fullPeriod (the base's whole-period average), prior, complete,
// ratio. The week is calendarWeek's answer under these names.
function calendarPeriod(acts,pick,opts){
  const o=opts||{};
  const unit=o.unit||'week';
  if(unit==='week'){
    const cw=calendarWeek(acts,pick,o);
    return Object.assign({},cw,{unit:'week',start:cw.weekStart,length:7,fullPeriod:cw.fullWeek});
  }
  const today=o.today||todayISO();
  const back=o.back===undefined?PERIOD_BASE[unit]:o.back;

  const byDay={};
  (acts||[]).forEach(a=>{byDay[a.date]=(byDay[a.date]||0)+(pick(a)||0);});

  const start=periodStartISO(today,unit);
  const startMs=new Date(start+'T12:00:00').getTime();
  const elapsed=Math.round((new Date(today+'T12:00:00').getTime()-startMs)/86400000)+1;
  const length=periodLength(start,unit);
  const sliceFrom=(ms,n)=>{let s=0;for(let k=0;k<n;k++)s+=byDay[isoOf(ms+k*86400000)]||0;return s;};

  const total=sliceFrom(startMs,elapsed);
  const prior=[];
  for(let p=1;p<=back;p++){
    const ps=periodBackISO(today,unit,p);
    const ms=new Date(ps+'T12:00:00').getTime();
    const len=periodLength(ps,unit);
    // A 31-day slice of a 30-day month is the whole of it, never its neighbour's first day.
    prior.push({start:ps,toDate:sliceFrom(ms,Math.min(elapsed,len)),full:sliceFrom(ms,len)});
  }
  const mean=xs=>xs.length?xs.reduce((s,v)=>s+v,0)/xs.length:0;
  const pace=mean(prior.map(p=>p.toDate));
  const fullPeriod=mean(prior.map(p=>p.full));
  return{unit,start,elapsed,length,total,pace,fullPeriod,prior,complete:elapsed>=length,ratio:pace>0?total/pace:0};
}

/* ── PERIOD TOTALS ──
 * The last N calendar months, or every calendar year since the first activity, oldest
 * first, the current one as far as it has got — what the hero chart draws when it is
 * read by month or by year. Anything dated after today is not counted.
 */
function periodTotals(acts,pick,opts){
  const o=opts||{};
  const unit=o.unit||'month';
  const today=o.today||todayISO();
  const byKey={};
  let earliest=null;
  (acts||[]).forEach(a=>{
    if(!a.date||a.date>today)return;
    const k=unit==='year'?a.date.slice(0,4):a.date.slice(0,7);
    byKey[k]=(byKey[k]||0)+(pick(a)||0);
    if(!earliest||a.date<earliest)earliest=a.date;
  });
  const out=[];
  if(unit==='year'){
    const thisYear=+today.slice(0,4);
    const first=earliest?+earliest.slice(0,4):thisYear;
    const count=o.count||(thisYear-first+1);
    for(let y=thisYear-count+1;y<=thisYear;y++){
      const k=String(y);
      out.push({key:k,start:k+'-01-01',value:byKey[k]||0,partial:y===thisYear});
    }
  }else{
    const count=o.count||24;
    const d=new Date(today.slice(0,7)+'-01T12:00:00');
    for(let i=count-1;i>=0;i--){
      const m=new Date(d.getFullYear(),d.getMonth()-i,1,12);
      const k=`${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,'0')}`;
      out.push({key:k,start:k+'-01',value:byKey[k]||0,partial:k===today.slice(0,7)});
    }
  }
  return out;
}

/* ── TRAINING MONOTONY AND STRAIN ──
 * Foster's pair. Monotony is a week's mean daily load divided by the standard
 * deviation of those same seven days; strain is the week's total load multiplied
 * by its monotony.
 *
 * What they add that a total cannot: two weeks can carry identical volume and be
 * completely different training. Ten hours spread evenly across seven days and ten
 * hours in two sessions have the same total and nothing else in common, and the
 * load chart cannot tell them apart, because a total is all it has. Monotony is
 * the number that separates them — high means every day looks like every other
 * day, which is the pattern associated with staleness rather than adaptation.
 *
 * Rest days count as zeros, deliberately. They are most of what creates the
 * variation in the first place, and a week averaged over "the days you trained"
 * would score a hard-easy week and a relentless one identically.
 *
 * Population SD (over n), not the sample estimate (n-1): these seven days are the
 * whole week, not a sample drawn from a larger one.
 */
const MONOTONY_CAUTION=2.0;   // the level the literature flags; drawn on the chart
const MONOTONY_CAP=5;         // seven identical non-zero days divide by zero
function weeklyLoadStats(acts,pick,opts){
  const o=opts||{};
  const end=o.end||o.today||todayISO();
  const byDay={};
  (acts||[]).forEach(a=>{if(a&&a.date)byDay[a.date]=(byDay[a.date]||0)+(pick(a)||0);});
  const dates=Object.keys(byDay).sort();
  if(!dates.length)return[];

  // Anchored at local noon and stepped in whole days, for the same reason
  // rollingWeekly is: midnight drifts across a DST boundary and repeats or skips one.
  const dayAt=ms=>{
    const d=new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  // Weeks run Monday to Sunday, because that is the week people plan in.
  const first=new Date(dates[0]+'T12:00:00');
  first.setDate(first.getDate()-((first.getDay()+6)%7));
  const endMs=new Date(end+'T12:00:00').getTime();

  const out=[];
  for(let ms=first.getTime();ms<=endMs;ms+=7*86400000){
    const days=[];
    for(let k=0;k<7;k++)days.push(byDay[dayAt(ms+k*86400000)]||0);
    // A week still in progress is not a week: its later days are zeros that have
    // not happened yet, which would read as the most varied week of the year.
    if(ms+6*86400000>endMs)break;
    const total=days.reduce((s,v)=>s+v,0);
    if(total<=0)continue;                       // a week off has no monotony to report
    const mean=total/7;
    const sd=Math.sqrt(days.reduce((s,v)=>s+(v-mean)*(v-mean),0)/7);
    const monotony=sd>0?Math.min(mean/sd,MONOTONY_CAP):MONOTONY_CAP;
    out.push({
      week:dayAt(ms),
      total:+total.toFixed(2),
      mean:+mean.toFixed(3),
      sd:+sd.toFixed(3),
      monotony:+monotony.toFixed(2),
      strain:+(total*monotony).toFixed(1),
      days:days.filter(v=>v>0).length,
    });
  }
  return out;
}

// Shared by both hero figures, so "steady" means the same thing in hours and miles.
const RATIO_BANDS=[
  {over:1.5,tone:'danger', word:'stepping up hard'},
  {over:1.3,tone:'warn',   word:'building'},
  {under:0.6,tone:'warn',  word:'backing off'},
  {under:0.8,tone:'warn',  word:'easing off'},
  {tone:'good',            word:'steady'},
];
function ratioBand(ratio){
  for(const b of RATIO_BANDS){
    if(b.over!==undefined){if(ratio>b.over)return b;continue;}
    if(b.under!==undefined){if(ratio<b.under)return b;continue;}
    return b;
  }
  return RATIO_BANDS[RATIO_BANDS.length-1];
}

/* ── YEAR-END PROJECTION ──
 * Where the year lands if it carries on at some rate — and the dial is which rate.
 *
 * At the left, the rate of THIS YEAR SO FAR: every day since 1 January, averaged, run
 * out to 31 December. It is the steadiest guess and the slowest to notice anything —
 * ask it in September after two months off and it still remembers May.
 *
 * At the right, JUST THE LAST SEVEN DAYS at their own rate. It notices everything,
 * including a rest week, and will happily promise you fifty-two of whatever you did
 * this week.
 *
 * In between, the window shrinks from the one to the other. Geometrically, not
 * linearly: halfway on day 257 is about six weeks, not four months, because "the
 * last few weeks" is the question people actually have in the middle of the dial.
 * No other year is consulted — the previous years are on the chart to be read
 * against, not to shape the guess.
 *
 * `mix` runs 0 (this year so far) to 1 (the last seven days).
 */
const PROJ_WINDOW_MIN=7;

// How many days the dial is currently reading, for a year `doy` days in.
function projectionWindow(mix,doy){
  const m=Math.max(0,Math.min(1,mix==null?0.5:mix));
  const whole=Math.max(PROJ_WINDOW_MIN,doy|0);
  const w=Math.exp(Math.log(whole)+(Math.log(PROJ_WINDOW_MIN)-Math.log(whole))*m);
  return Math.max(PROJ_WINDOW_MIN,Math.min(whole,Math.round(w)));
}

function daysInYear(y){return(+y%4===0&&(+y%100!==0||+y%400===0))?366:365;}

/* ── RECOVERY (GARMIN) ──
 * days: { 'YYYY-MM-DD': { steps, rhr, stress, bbMax, bbMin, sleepSec, sleepScore,
 * hrv, hrvWeek, hrvLow, hrvHigh, hrvStatus } } as the Worker's /health keeps them.
 * Garmin files sleep and HRV under the morning you woke up, so the night before an
 * activity is simply that activity's own date.
 */
function healthNight(days,dateIso){
  const r=days&&days[String(dateIso||'').slice(0,10)];
  if(!r)return null;
  return(r.sleepScore!=null||r.sleepSec!=null||r.hrv!=null||r.rhr!=null)?r:null;
}

function healthWindow(days,todayIso,n){
  const out=[];
  for(let i=0;i<n;i++){
    const d=new Date(Date.UTC(+todayIso.slice(0,4),+todayIso.slice(5,7)-1,+todayIso.slice(8,10)-i));
    const k=d.toISOString().slice(0,10);
    if(days&&days[k])out.push(days[k]);
  }
  return out;
}
const avgOf=(xs)=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;

/* Resting heart rate this week against the 60 days before it. Needs four readings in
 * the week and twenty in the baseline, or it says nothing: a rise worked out from
 * two mornings is noise. */
function restingHrTrend(days,todayIso){
  const week=healthWindow(days,todayIso,7).map(r=>r.rhr).filter(v=>v>0);
  const before=healthWindow(days,todayIso,67).slice(7).map(r=>r.rhr).filter(v=>v>0);
  if(week.length<4||before.length<20)return null;
  const avg7=avgOf(week),base=avgOf(before);
  return{avg7:Math.round(avg7),base:Math.round(base),delta:Math.round(avg7-base)};
}

/* Last night's HRV, and how many of the last seven nights fell below the balanced
 * range Garmin keeps for you. */
function hrvRecent(days,todayIso){
  const week=healthWindow(days,todayIso,7).filter(r=>r.hrv!=null);
  if(!week.length)return null;
  const last=week[0];
  const below=week.filter(r=>r.hrvLow!=null&&r.hrv<r.hrvLow).length;
  return{hrv:last.hrv,status:last.hrvStatus||null,low:last.hrvLow,high:last.hrvHigh,below,nights:week.length};
}

/* Breathing rate asleep this week against the 60 days before: it tends to rise a day
 * or two before illness shows. Same thresholds of evidence as resting HR. */
function respTrend(days,todayIso){
  const week=healthWindow(days,todayIso,7).map(r=>r.resp).filter(v=>v>0);
  const before=healthWindow(days,todayIso,67).slice(7).map(r=>r.resp).filter(v=>v>0);
  if(week.length<4||before.length<20)return null;
  const avg7=avgOf(week),base=avgOf(before);
  return{avg7:Math.round(avg7*10)/10,base:Math.round(base*10)/10,delta:Math.round((avg7-base)*10)/10};
}

/* One sentence on whether anything says ease off. Resting HR leads, because a rise
 * of five or more is the earlier and plainer warning; then breathing rate asleep up a
 * breath a minute or more; then a run of low HRV. */
function recoveryVerdict(rhr,hrv,resp){
  if(rhr&&rhr.delta>=5)return`Resting heart rate is ${rhr.delta} bpm above its usual level this week (${rhr.avg7} against ${rhr.base}). That often comes before illness or overreaching, so an easier day or two would be no loss.`;
  if(resp&&resp.delta>=1)return`Breathing rate asleep is up ${resp.delta} a minute on its usual level this week (${resp.avg7} against ${resp.base}). That tends to rise a day or two before illness shows.`;
  if(hrv&&hrv.below>=3)return`HRV has been below its balanced range on ${hrv.below} of the last ${hrv.nights} nights. One low night means little; a run of them is the body asking for less.`;
  if(hrv&&hrv.status==='BALANCED'&&(!rhr||rhr.delta<=2))return'HRV is in its balanced range'+(rhr?' and resting heart rate is at its usual level':'')+': nothing here says hold back.';
  if(hrv&&hrv.status)return`Last night's HRV reads ${hrv.status.toLowerCase()}`+(rhr?`, with resting heart rate ${rhr.delta>=0?rhr.delta+' bpm above':-rhr.delta+' bpm below'} its usual level.`:'.');
  return'';
}

/* ── RECOVERY OVER A PERIOD ──
 * The Recovery charts follow the same period control as every other chart. A period
 * is a date range; within it, days are grouped by day, week (Monday start) or month.
 */
function healthRange(scope,days,today){
  const keys=Object.keys(days||{}).sort();
  if(!keys.length)return null;
  const t=today||todayISO();
  const sc=scope==null?activeYear:scope;
  if(sc==='All')return{from:keys[0],to:t};
  if(isYearScope(sc)){const y=String(sc);return{from:y+'-01-01',to:(y+'-12-31')<t?y+'-12-31':t};}
  return{from:periodStart(sc,t)||keys[0],to:t};
}
// Days for a month or so, weeks for up to a year, months beyond.
function healthAutoUnit(from,to){
  const span=(new Date(to+'T12:00:00')-new Date(from+'T12:00:00'))/86400000+1;
  return span<=45?'day':span<=400?'week':'month';
}
/* Every bucket from `from` to `to`, empty ones included (value null), so a gap in the
 * data shows as a gap rather than closing up. `pick` returns a day's figure or null;
 * `how` is 'avg' (per day with data) or 'sum'. */
function healthBuckets(days,from,to,unit,pick,how){
  const out=[],at={};
  const d=new Date(from+'T12:00:00Z'),end=new Date(to+'T12:00:00Z');
  for(;d<=end;d.setUTCDate(d.getUTCDate()+1)){
    const k=d.toISOString().slice(0,10);
    const key=unit==='day'?k:periodStartISO(k,unit);
    let b=at[key];
    if(!b){b=at[key]={key,sum:0,n:0};out.push(b);}
    const v=days&&days[k]?pick(days[k],k):null;
    if(v!=null&&isFinite(v)){b.sum+=v;b.n++;}
  }
  return out.map(b=>({key:b.key,n:b.n,value:b.n?(how==='sum'?b.sum:b.sum/b.n):null}));
}
/* Bedtimes and wake times on one evening-to-noon axis: minutes after 18:00, so 23:30
 * is 330 and 06:45 the next morning is 765. */
function nightMinutes(wall){
  if(!wall)return null;
  const m=/T?(\d{2}):(\d{2})/.exec(String(wall).slice(10)||String(wall));
  if(!m)return null;
  const t=+m[1]*60+(+m[2]);
  return t>=18*60?t-18*60:t+6*60;
}
function nightClock(mins){
  if(mins==null||!isFinite(mins))return'—';
  const t=((Math.round(mins)+18*60)%1440+1440)%1440;
  return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
}
function sdOf(xs){
  if(xs.length<2)return null;
  const m=avgOf(xs);
  return Math.sqrt(xs.reduce((a,x)=>a+(x-m)*(x-m),0)/(xs.length-1));
}

/* ── GARMIN ACTIVITIES ↔ STRAVA ──
 * The same ride reaches Strava and Garmin Connect separately. They are paired by local
 * start: the same day, within three minutes, and (where both say) moving times within
 * a third of each other, nearest start first and each Garmin activity used once.
 * Returns { stravaId: garminRecord }.
 */
function garminMatch(stravaActs,garminActs){
  const byDay={};
  Object.entries(garminActs||{}).forEach(([id,g])=>{
    if(!g||!g.start)return;
    (byDay[g.start.slice(0,10)]=byDay[g.start.slice(0,10)]||[]).push({id,g});
  });
  const mins=t=>{const m=/^(\d{2}):(\d{2})/.exec(t||'');return m?+m[1]*60+(+m[2]):null;};
  const pairs=[];
  (stravaActs||[]).forEach(a=>{
    const at=mins(a.time),day=a.date&&a.date.slice(0,10);
    if(at==null||!day||!byDay[day])return;
    byDay[day].forEach(({id,g})=>{
      const diff=Math.abs(mins(g.start.slice(11,16))-at);
      if(diff>3)return;
      if(a.mt>0&&g.dur>0){const r=a.mt/g.dur;if(r<0.75||r>1.33)return;}
      pairs.push({sid:String(a.id),gid:id,g,diff});
    });
  });
  pairs.sort((x,y)=>x.diff-y.diff);
  const out={},usedG=new Set();
  pairs.forEach(p=>{if(out[p.sid]||usedG.has(p.gid))return;out[p.sid]=p.g;usedG.add(p.gid);});
  return out;
}
// Garmin's Training Effect labels, in words; anything new is tidied rather than hidden.
const TE_LABELS={RECOVERY:'Recovery',AEROBIC_BASE:'Base',TEMPO:'Tempo',LACTATE_THRESHOLD:'Threshold',
  VO2MAX:'VO2 max',ANAEROBIC_CAPACITY:'Anaerobic',SPRINT:'Sprint',NO_BENEFIT:'No benefit'};
const TE_ORDER=['RECOVERY','AEROBIC_BASE','TEMPO','LACTATE_THRESHOLD','VO2MAX','ANAEROBIC_CAPACITY','SPRINT','NO_BENEFIT'];
function teLabel(k){
  if(!k)return'Unlabelled';
  return TE_LABELS[k]||String(k).toLowerCase().replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
}

/* ── GARMIN: PERFORMANCE AND RUNNING ──
 * Built on the Garmin activity records (garmin.js): HEALTH.acts in the browser, the
 * stored copy in the Worker's weekly email. `start` is the local start, so its first
 * ten characters are the day.
 */
// The durations Garmin keeps a best average power for (the same list as garmin.js).
const PC_SECS=[1,2,5,10,20,30,60,120,300,600,1200,1800,3600,7200,18000];
function pcLabel(s){return s<60?s+'s':s<3600?(s/60)+' min':(s/3600)+' h';}
// The fastest-split distances, in metres, and their names.
const SPLIT_M=[1000,1609,5000,10000,21098,42195];
const SPLIT_NAMES=['1 km','1 mile','5 km','10 km','Half marathon','Marathon'];
function garminIn(acts,from,to){
  return Object.entries(acts||{})
    .filter(([,g])=>g&&g.start&&(!from||g.start.slice(0,10)>=from)&&(!to||g.start.slice(0,10)<=to))
    .map(([id,g])=>Object.assign({id},g))
    .sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
}
const isGarminRun=g=>/run/i.test(g&&g.type||'');
const isGarminRide=g=>/(cycl|bik|ride)/i.test(g&&g.type||'');
// The best average power at each duration in [from, to], and the activity it came from.
/* ── READINGS THAT CANNOT BE RIGHT ──
 * A watch now and then writes a stride of a hundred metres. One of those moves a month's
 * average, an all-time best and the axis of a chart, so it is left out of all three and
 * listed for you to look at (oddReadings), never dropped in silence.
 *
 * The limits are what a body can do rather than what is usual for you: a strange day is not
 * a fault. Splits and power are held to about the world record, power by duration. A stride
 * is also held to the run's own pace and cadence, which between them say what it must have
 * been.
 *
 * Nought is different. Garmin writes it for a figure the watch never took, so it is missing,
 * not wrong, and is neither averaged nor flagged. */
const RUN_LIMITS={cad:[100,240],stride:[40,250],gct:[120,500],gcb:[35,65],vo:[2,25],vr:[2,25],gap:[.8,8]};
const RUN_WORDS={cad:['Cadence',v=>Math.round(v)+' spm'],stride:['Stride',v=>(v/100).toFixed(2)+' m'],gct:['Ground contact',v=>Math.round(v)+' ms'],
  gcb:['Ground contact balance',v=>v.toFixed(1)+'% left'],vo:['Bounce',v=>v.toFixed(1)+' cm'],vr:['Vertical ratio',v=>v.toFixed(1)+'%'],gap:['Grade-adjusted pace',v=>fmtPace(1609.34/v)]};
const SPLIT_LEAST=[130,220,750,1560,3380,7190];
const PC_MOST=[2600,2500,2300,2000,1600,1400,1050,800,650,600,550,530,500,470,420];
// [{k, what, says}] for one Garmin activity. `k` is the figure, or 'split' or 'power'.
function readingFaults(g){
  const out=[],r=g&&g.run;
  if(r){
    const off=(k,v)=>v<RUN_LIMITS[k][0]||v>RUN_LIMITS[k][1];
    Object.keys(RUN_LIMITS).forEach(k=>{
      const v=r[k];if(!v)return;let bad=off(k,v);
      if(!bad&&k==='stride'&&r.cad&&!off('cad',r.cad)&&g.dist>400&&g.dur>120){const want=g.dist*100/(r.cad*g.dur/60);bad=Math.abs(v/want-1)>.5;}
      if(bad)out.push({k,what:RUN_WORDS[k][0],says:RUN_WORDS[k][1](v)});
    });
    (r.splits||[]).forEach((t,i)=>{if(t>0&&t<SPLIT_LEAST[i])out.push({k:'split',i,what:'Fastest '+SPLIT_NAMES[i],says:fmtPRTime(t)});});
  }
  (g&&g.pc||[]).forEach((w,i)=>{if(w>PC_MOST[i])out.push({k:'power',i,what:'Best '+pcLabel(PC_SECS[i])+' of power',says:Math.round(w)+' W'});});
  // What you have said is right after all (the data check) is no longer a fault.
  return g&&g.right?out.filter(f=>!g.right.includes(f.k)):out;
}
// A run's form with what was never measured, and what cannot be right, taken out.
function runForm(g){
  const bad=new Set(readingFaults(g).map(f=>f.k)),out={};
  Object.keys(RUN_LIMITS).forEach(k=>{const v=g&&g.run&&g.run[k];if(v&&!bad.has(k))out[k]=v;});
  return out;
}
/* Every such reading in [from, to], newest first, each with what that figure usually is for
 * you: the middle of every sound one, whatever the dates. */
function oddReadings(acts,from,to){
  const every=garminIn(acts),usual={},mid=k=>{
    if(usual[k]===undefined){const xs=every.map(g=>runForm(g)[k]).filter(Boolean).sort((a,b)=>a-b);usual[k]=xs.length>4?RUN_WORDS[k][1](xs[Math.floor(xs.length/2)]):'';}
    return usual[k];};
  return garminIn(acts,from,to).reverse().flatMap(g=>readingFaults(g).map(f=>({...f,id:g.id,start:g.start,type:g.type,
    why:f.k==='split'?'quicker than the world record':f.k==='power'?'more than anyone has held':mid(f.k)?`usually about ${mid(f.k)}`:''})));
}
function powerCurve(acts,from,to){
  const best=PC_SECS.map(()=>null);
  garminIn(acts,from,to).forEach(g=>{
    if(!Array.isArray(g.pc))return;
    g.pc.forEach((w,i)=>{if(w>0&&w<=PC_MOST[i]&&(!best[i]||w>best[i].w))best[i]={w:Math.round(w),start:g.start,id:g.id};});
  });
  return best;
}
/* A slow-moving figure Garmin re-estimates as you train (VO2 max, FTP, lactate
 * threshold): one value a month, the last one that month held. */
function monthlyLatest(acts,pick){
  const out={};
  garminIn(acts).forEach(g=>{const v=pick(g);if(v!=null&&v>0)out[g.start.slice(0,7)]={month:g.start.slice(0,7),value:v,start:g.start};});
  return Object.values(out).sort((a,b)=>a.month<b.month?-1:1);
}
function fitnessSeries(acts){
  return{
    vo2Ride:monthlyLatest(acts,g=>isGarminRide(g)?g.vo2:null),
    vo2Run:monthlyLatest(acts,g=>isGarminRun(g)?g.vo2:null),
    ftp:monthlyLatest(acts,g=>g.ftp),
    lt:monthlyLatest(acts,g=>g.lt),
  };
}
/* Garmin's recovery heart rate is the fall in the two minutes after you stop on most
 * watches, and the heart rate at two minutes on some. A fall is rarely above 70 and a
 * heart rate rarely below it, so the middle of what was recorded says which this is:
 * 'drop' (higher is better) or 'level' (lower is better). */
function recHrMeaning(values){
  const xs=(values||[]).filter(v=>v>0).sort((a,b)=>a-b);
  if(!xs.length)return'drop';
  return xs[Math.floor(xs.length/2)]>70?'level':'drop';
}
/* Garmin's reasons for moving tonight's sleep need off its baseline, counted over a
 * set of nights. Its codes are short words; anything meaning "no change" is not a
 * reason. Returns [{key, label, nights}] most frequent first, and how many nights
 * needed more than the baseline. */
const NEED_FACTORS=[['needTrain','training load'],['needHist','recent short sleep'],['needHrv','HRV'],['needNap','naps']];
function needAdjusted(v){
  if(v==null||v===0||v==='')return false;
  return!/^(no[_ ]?change|none|no[_ ]?adjustment|neutral|zero|0|normal|n\/a)$/i.test(String(v).trim());
}
function needReasons(recs){
  const rs=(recs||[]).filter(r=>r&&r.sleepNeed);
  const factors=NEED_FACTORS.map(([key,label])=>({key,label,nights:rs.filter(r=>needAdjusted(r[key])).length}))
    .filter(f=>f.nights>0).sort((a,b)=>b.nights-a.nights);
  const raised=rs.filter(r=>r.needBase&&r.sleepNeed>r.needBase).length;
  return{nights:rs.length,raised,factors};
}
// A recommended bedtime (minutes after midnight) on the night axis (minutes after 18:00).
function clockToNight(mins){
  if(mins==null||!isFinite(mins))return null;
  const t=((mins%1440)+1440)%1440;
  return t>=18*60?t-18*60:t+6*60;
}
// Hours a day at each Garmin stress level.
const STRESS_LEVELS=[['stressRest','Rest'],['stressLow','Low'],['stressMed','Medium'],['stressHigh','High']];
/* The fastest time at each split distance in [from, to]. Garmin holds only the runs recorded
 * on a Garmin, so given the Strava activities as well, the quicker of the two stands: without
 * them a race run on another watch is missing and a slow training run is the "best". */
const SPLIT_STRAVA=['pr_1km','pr_1mi','pr_5km','pr_10km','pr_hm','pr_mar'];
function bestSplits(acts,from,to,strava){
  const best=SPLIT_M.map(()=>null);
  garminIn(acts,from,to).forEach(g=>{
    const sp=g.run&&g.run.splits;if(!Array.isArray(sp))return;
    sp.forEach((t,i)=>{if(t>=SPLIT_LEAST[i]&&(!best[i]||t<best[i].sec))best[i]={sec:t,start:g.start,id:g.id};});
  });
  (strava||[]).forEach(a=>{
    if(!a.date||from&&a.date<from||to&&a.date>to||typeGroup(a.type)!=='Run')return;
    SPLIT_STRAVA.forEach((k,i)=>{const t=a[k];if(t>=SPLIT_LEAST[i]&&(!best[i]||t<best[i].sec))best[i]={sec:t,start:a.date+'T'+(a.time||''),id:a.id,strava:true};});
  });
  return best;
}
/* Runs' form by day, shaped like the health days so healthBuckets can group them: the
 * average of each figure over that day's runs. */
function runDays(acts,from,to){
  const out={},n={};
  garminIn(acts,from,to).forEach(g=>{
    if(!isGarminRun(g)||!g.run)return;
    const d=g.start.slice(0,10);out[d]=out[d]||{};n[d]=n[d]||{};
    const form=runForm(g);
    Object.keys(RUN_LIMITS).forEach(k=>{
      const v=form[k];if(v==null)return;
      out[d][k]=((out[d][k]||0)*(n[d][k]||0)+v)/((n[d][k]||0)+1);n[d][k]=(n[d][k]||0)+1;
    });
  });
  return out;
}
// RPE and feel in words. Feel is stored as 0, 25, 50, 75 or 100.
const FEEL_WORDS=['Very weak','Weak','Normal','Strong','Very strong'];
function feelWord(v){return v==null?null:FEEL_WORDS[Math.max(0,Math.min(4,Math.round(v/25)))];}
function rpeWord(v){
  if(!v)return null;
  return v<=2?'very easy':v<=4?'easy':v<=6?'moderate':v<=8?'hard':'maximal';
}

/* ── ZWIFT: A PLANNED DAY'S STATE ──
 * done     the route is Complete, whenever it was planned for
 * overdue  its planned day has gone by and it is not Complete
 * planned  today or later, still to ride
 * The planned value may carry a start time; only its local day is compared, so a
 * ride planned for this evening is not overdue this morning.
 */
function zwiftPlanState(route,todayIso){
  if(!route||!route.planned_ride)return null;
  if(route.status==='Complete')return'done';
  let day=route.planned_ride;
  if(day.length>10){
    const d=new Date(day);
    day=isNaN(d)?day.slice(0,10):d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  return day<todayIso.slice(0,10)?'overdue':'planned';
}

/* ── ZWIFT: READING A TYPED TIME ──
 * Returns HH:MM:SS, '' for nothing typed, or null for something that is not a time.
 * Lenient on purpose: the iOS number pad has no colon, so digits alone are read
 * right to left as seconds, minutes, hours ("10203" is 1:02:03, "3021" is 30:21).
 * With colons, two parts are minutes and seconds, as the estimates are written
 * ("~30:21"), and three are hours, minutes and seconds. Minutes and seconds past
 * 59, and a time of nothing at all, are refused rather than guessed at.
 */
function parseZwiftTime(text){
  const t=String(text==null?'':text).trim();
  if(!t)return'';
  let h,m,s;
  if(/^\d{1,6}$/.test(t)){
    const p=t.padStart(6,'0');
    h=+p.slice(0,2);m=+p.slice(2,4);s=+p.slice(4,6);
  }else{
    const parts=t.split(/[:.]/);
    if(parts.length<2||parts.length>3||parts.some(x=>!/^\d{1,2}$/.test(x)))return null;
    const n=parts.map(Number);
    if(n.length===2){h=0;[m,s]=n;}else[h,m,s]=n;
  }
  if(m>59||s>59||h+m+s===0)return null;
  return[h,m,s].map(v=>String(v).padStart(2,'0')).join(':');
}

/* ── ZWIFT ROUTES BY YEAR ──
 * Completed routes counted by the year of their completion date, every year from
 * the first through the current one (a quiet year is a zero, not a gap). Routes
 * marked Complete with no date are counted, not placed: they cannot be put in a
 * year, and dropping them silently would make the total disagree with the tab.
 *
 * Planned routes sit on top of the year they are planned for. One planned for a
 * day already gone, or with no day yet, is still to do, so it counts towards this
 * year rather than swelling a finished one; only a date in a later year moves it.
 *
 * The current year also gets a pace: what it comes to if the rest of the year
 * goes like the part already done. Before ZW_PACE_MIN_DAYS that is three or four
 * routes multiplied by a hundred and would say nothing, so there is none.
 */
const ZW_PACE_MIN_DAYS=30;
function zwiftYearStats(routes,todayIso){
  const done=(routes||[]).filter(r=>r.status==='Complete');
  const dated=done.filter(r=>/^\d{4}-\d{2}-\d{2}/.test(r.date_completed||''));
  const thisYear=+todayIso.slice(0,4);
  const byYear={};
  dated.forEach(r=>{
    const y=+r.date_completed.slice(0,4);
    const b=byYear[y]||(byYear[y]={count:0,mi:0});
    b.count++;b.mi+=r.distance_mi||0;
  });
  const keys=Object.keys(byYear).map(Number);
  const plan={};
  (routes||[]).filter(r=>r.status==='Planned').forEach(r=>{
    const py=/^\d{4}/.test(r.planned_ride||'')?+r.planned_ride.slice(0,4):thisYear;
    const y=Math.max(py,thisYear);
    const b=plan[y]||(plan[y]={n:0,mi:0});
    b.n++;b.mi+=r.distance_mi||0;
  });
  const planKeys=Object.keys(plan).map(Number);
  const years=[];
  if(keys.length){
    for(let y=Math.min(...keys);y<=Math.max(thisYear,...keys,...planKeys);y++){
      const b=byYear[y]||{count:0,mi:0},p=plan[y]||{n:0,mi:0};
      years.push({year:y,count:b.count,mi:b.mi,planned:p.n,plannedMi:p.mi});
    }
  }
  let pace=null;
  const doy=dayOfYear(todayIso.slice(0,10));
  const cur=years.find(y=>y.year===thisYear);
  if(cur&&doy>=ZW_PACE_MIN_DAYS){
    const k=daysInYear(thisYear)/doy;
    pace={year:thisYear,count:Math.round(cur.count*k),mi:cur.mi*k};
  }
  return{years,pace,complete:done.length,undated:done.length-dated.length,total:(routes||[]).length};
}

/* One sentence on where this year stands, in routes. */
function zwiftYearVerdict(st){
  if(!st||!st.years.length)return'';
  const left=st.total-st.complete;
  if(!st.pace){
    const best=st.years.reduce((b,y)=>y.count>b.count?y:b,st.years[0]);
    return`${best.year} is your best year so far, with ${best.count} route${best.count===1?'':'s'}.`;
  }
  const p=st.pace.count;
  const ahead=st.years.filter(y=>y.year!==st.pace.year&&y.count>p).map(y=>y.year);
  let s=`On pace for about ${p} this year, `;
  if(!ahead.length)s+='which would be your best year yet.';
  else if(ahead.length<=2)s+=`behind ${ahead.join(' and ')}.`;
  else s+=`behind ${ahead.length} earlier years.`;
  if(left>0&&p>0){
    const months=Math.max(1,Math.round(left/(p/12)));
    s+=` ${left} route${left===1?' is':'s are'} left, so at this rate the catalogue is done in about ${months} month${months===1?'':'s'}, unless Zwift adds more first.`;
  }else if(left===0)s+=' Every route in the catalogue is done.';
  const cur=st.years.find(y=>y.year===st.pace.year);
  if(cur&&cur.planned)s+=` ${cur.planned} more ${cur.planned===1?'is':'are'} planned.`;
  return s;
}

/* daily: { '2026': Array(367) of per-day values, ... } — index 1 is 1 January.
 * Returns the projection, the two ends of the dial, and the path to draw.
 */
function yearEndProjection(daily,focus,doy,mix){
  const len=daysInYear(focus);
  const day=Math.max(1,Math.min(doy|0,len));
  const cur=daily[focus]||[];
  let ytd=0;
  for(let d=1;d<=day;d++)ytd+=cur[d]||0;
  const left=len-day;

  // The last `win` days at their own rate, carried to 31 December.
  const carry=win=>{
    let sum=0;
    for(let d=Math.max(1,day-win+1);d<=day;d++)sum+=cur[d]||0;
    return ytd+(sum/win)*left;
  };
  const win=projectionWindow(mix,day);
  const projected=carry(win);
  // The two ends of the dial, so the spread between them can be shown: that gap is
  // the uncertainty, and it belongs on screen rather than in a caveat.
  const yearRate=carry(day);
  const weekRate=carry(Math.min(day,PROJ_WINDOW_MIN));

  // A straight line from today to the projection — a rate carried forward is a
  // straight line, and drawing anything else would claim knowledge the dial has not got.
  const path=new Array(len+1).fill(null);
  for(let d=day;d<=len;d++)path[d]=+(ytd+(projected-ytd)*(left?(d-day)/left:1)).toFixed(2);

  return{
    ytd:+ytd.toFixed(2),
    projected:+projected.toFixed(2),
    yearRate:+yearRate.toFixed(2),
    weekRate:+weekRate.toFixed(2),
    window:win,
    wholeYear:win>=day,
    daysLeft:left,
    path,
  };
}

/* ── YEAR IN REVIEW ──
 * Everything the review says about a year, worked out once from the whole history, so
 * the story, the cards on the tab and the saved pictures cannot disagree. Distances are
 * in miles, climbing in feet and time in seconds, as they arrive; the drawing converts.
 *
 * A part that has nothing behind it is null or empty, and the card for it is not made.
 * `opts.today` decides whether the year is finished. `opts.routes` is the Zwift list,
 * `opts.days` Garmin's days (admin key only: the caller must not pass them otherwise).
 */
const REVIEW_PB=[['pr_1km','1 km',1],['pr_1mi','1 mile',1.609],['pr_5km','5 km',5],['pr_10km','10 km',10],['pr_hm','Half marathon',21.1],['pr_mar','Marathon',42.2]];
const REVIEW_SPORTS=['Ride','Virtual','Run','Walk','Swim','Other'];
const EVEREST_FT=29031.7;          // 8,848.86 m, the 2020 survey
const LEJOG_MI=874;                // Land's End to John o'Groats, the traditional road distance
const EQUATOR_MI=24901;
function reviewYears(acts){return [...new Set((acts||[]).map(a=>a.date.slice(0,4)))].sort().reverse();}
function reviewTotals(acts){
  const t={n:0,mi:0,sec:0,ft:0,days:0,kudos:0},days=new Set();
  acts.forEach(a=>{t.n++;t.mi+=a.dist_mi||0;t.sec+=a.mt||0;t.ft+=a.elv||0;t.kudos+=a.kudos||0;days.add(a.date);});
  t.days=days.size;return t;
}
// The day you will remember. A walk counts for half its time, or a day's sightseeing with
// the watch left running beats a hundred-mile ride. A proper day in the hills still wins.
function reviewEpic(lines){
  const w=a=>(a.mt||0)*(typeGroup(a.type)==='Walk'?.5:1);
  return lines.filter(a=>['Ride','Run','Walk','Swim'].includes(typeGroup(a.type))&&a.mt>0).reduce((b,a)=>!b||w(a)>w(b)?a:b,null);
}
/* The first time for anything. A distance is a first when nothing of that sport had been so
 * far; a sport is one only once there is something before it, since the first thing anybody
 * records is a first of everything. One outing takes the longest it earned: a first ride of
 * 105 miles was also the first of 100 km, and nobody needs both. */
const REVIEW_MARKS={Ride:[[62.14,'100 km ride'],[100,'100-mile ride'],[124.27,'200 km ride'],[150,'150-mile ride'],[186.41,'300 km ride'],[200,'200-mile ride']],
  Run:[[3.107,'5 km run'],[6.214,'10 km run'],[13.1,'half marathon'],[26.2,'marathon'],[31.07,'50 km run']],Walk:[[15,'15-mile walk'],[26.2,'marathon walked']]};
const REVIEW_CLIMBS={mi:[[5000,'5,000 ft in one go'],[10000,'10,000 ft in one go']],km:[[4921.3,'1,500 m in one go'],[9842.5,'3,000 m in one go']]};
const REVIEW_SPORT_WORD={Ride:'ride',Virtual:'indoor ride',Run:'run',Walk:'walk',Swim:'swim'};
function reviewFirsts(mine,earlier,u){
  const got=new Map(),order=mine.slice().sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))),g=a=>typeGroup(a.type);
  const add=(a,label,rank)=>{const was=got.get(a);if(!was||rank>was.rank)got.set(a,{act:a,g:g(a),label:`First ${label}`,rank});};
  const began=earlier.length?null:order.length?g(order[0]):null;
  Object.entries(REVIEW_SPORT_WORD).forEach(([k,w])=>{if(k===began||earlier.some(a=>g(a)===k))return;const a=order.find(x=>g(x)===k);if(a)add(a,w,k==='Run'||k==='Swim'?1.9:0);});
  Object.entries(REVIEW_MARKS).forEach(([k,list])=>list.forEach(([mi,w],i)=>{
    if(earlier.some(a=>g(a)===k&&a.dist_mi>=mi))return;const a=order.find(x=>g(x)===k&&x.dist_mi>=mi);if(a)add(a,w,i+(k==='Walk'?.5:2));}));
  REVIEW_CLIMBS[u==='km'?'km':'mi'].forEach(([ft,w],i)=>{if(earlier.some(a=>a.elv>=ft))return;const a=order.find(x=>x.elv>=ft);if(a)add(a,w,1.2+i);});
  return [...got.values()].sort((a,b)=>a.act.date.localeCompare(b.act.date));
}
// The way round you went most, out of anything with a line. Null until it is five times.
function reviewLoop(acts,groups){
  // Round the block with the dog is a mile and a half, so a walk may be shorter than the rest.
  return (groups||['Run','Ride','Walk']).map(g=>{const x=regularRoutes(acts.filter(a=>typeGroup(a.type)===g),{least:g==='Walk'?.5:2}).routes[0];return x&&{...x,g,mi:x.acts.reduce((s,a)=>s+a.dist_mi,0)};})
    .filter(Boolean).sort((a,b)=>b.n-a.n)[0]||null;
}
/* Every year at once. The same activities, but the story is what changed, so most of it is
 * a list of years: what each held, the big one in it, and how each record came down. */
function careerReview(acts,opts){
  opts=opts||{};
  const today=opts.today||todayISO(),all=(acts||[]).filter(a=>a&&a.date).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  if(!all.length)return null;
  const u=opts.unit||unit,from=all[0].date.slice(0,4),to=all[all.length-1].date.slice(0,4);
  if(from===to)return null;
  const best=(list,pick)=>list.reduce((b,a)=>pick(a)>0&&(!b||pick(a)>pick(b))?a:b,null);
  const group=a=>typeGroup(a.type),years=[];
  for(let y=+from;y<=+to;y++){
    const k=String(y),mine=all.filter(a=>a.date.slice(0,4)===k),by={},len=daysInYear(k),day=Array.from({length:len},()=>({}));
    const hours=new Array(24).fill(0);
    mine.forEach(a=>{const g=group(a);by[g]=(by[g]||0)+(a.mt||0);const d=day[dayOfYear(a.date)-1];d[g]=(d[g]||0)+(a.mt||0);if(/^\d\d:/.test(a.time||''))hours[+a.time.slice(0,2)]++;});
    const main=o=>{const x=Object.entries(o).sort((a,b)=>b[1]-a[1])[0];return x?x[0]:null;};
    years.push({y:k,...reviewTotals(mine),by,main:main(by),len,dayG:day.map(main),hours,topHour:mine.length?hours.indexOf(Math.max(...hours)):null,
      epic:reviewEpic(mine.filter(a=>(a.polylines||[]).length))||best(mine,a=>a.mt)});
  }
  const tot=reviewTotals(all),sports={};
  all.forEach(a=>{const g=group(a),s=sports[g]=sports[g]||{g,n:0,mi:0,sec:0,ft:0};s.n++;s.mi+=a.dist_mi||0;s.sec+=a.mt||0;s.ft+=a.elv||0;});
  const months=[];for(let y=+from;y<=+to;y++)for(let m=1;m<=12;m++)months.push(`${y}-${String(m).padStart(2,'0')}`);
  const at=Object.fromEntries(months.map((m,i)=>[m,i])),monthFt=months.map(()=>0);all.forEach(a=>{monthFt[at[a.date.slice(0,7)]]+=a.elv||0;});
  // Each record, from the first time there was one to where it stands.
  const pbs=REVIEW_PB.map(([k,label])=>{
    const steps=[];all.forEach(a=>{if(a[k]>0&&(!steps.length||a[k]<steps[steps.length-1].v))steps.push({v:a[k],act:a});});
    return steps.length?{k,label,now:steps[steps.length-1].v,act:steps[steps.length-1].act,was:steps[0].v,since:steps[0].act.date.slice(0,4),steps:steps.length}:null;
  }).filter(Boolean);
  const eddBy=f=>years.map(o=>({y:o.y,e:eddingtonOf(all.filter(a=>f(a)&&a.date.slice(0,4)<=o.y).map(a=>distIn(a)).sort((a,b)=>b-a))}));
  const edd=[['ride',a=>['Ride','Virtual'].includes(group(a))],['run',a=>group(a)==='Run']].map(([word,f])=>({word,by:eddBy(f)})).filter(e=>e.by[e.by.length-1].e>=5).sort((a,b)=>b.by[b.by.length-1].e-a.by[a.by.length-1].e);
  const people={},gear={};
  all.forEach(a=>{
    extractPartners(a.name).forEach(p=>{const k=socCanon(p),x=people[k]=people[k]||{name:p,n:0,mi:0,sec:0,from:a.date};x.n++;x.mi+=a.dist_mi||0;x.sec+=a.mt||0;x.to=a.date;});
    if(a.gear){const x=gear[a.gear]=gear[a.gear]||{name:a.gear,n:0,mi:0,sec:0,from:a.date,types:{}};x.n++;x.mi+=a.dist_mi||0;x.sec+=a.mt||0;x.to=a.date;const g=group(a);x.types[g]=(x.types[g]||0)+1;}
  });
  const sk=recLongestStreak(all),live=streakUpTo(all,today);
  const streak=sk&&live&&live.len>=sk.len?{...live,live:true}:sk&&{len:sk.len,from:sk.from,to:sk.to,live:false};
  const inRun=streak?all.filter(a=>a.date>=streak.from&&a.date<=streak.to):[],day={};inRun.forEach(a=>{const d=day[a.date]=day[a.date]||{},g=group(a);d[g]=(d[g]||0)+(a.mt||0);});
  const used=years.filter(o=>o.n);
  return{all:true,year:'All',from,to,span:years.length,first:all[0],...tot,activeDays:tot.days,years,used:used.length,partial:today.slice(0,4)===to&&today.slice(5)<'12-31',
    sports:Object.values(sports).sort((a,b)=>b.sec-a.sec).map(s=>({...s,share:tot.sec?s.sec/tot.sec:0})),months,monthFt,pbs,edd,
    streak,streakDays:Object.keys(day).sort().map(d=>Object.entries(day[d]).sort((a,b)=>b[1]-a[1])[0][0]),
    away:reviewAway(all,all),firsts:reviewFirsts(all,[],u),people:Object.values(people).sort((a,b)=>b.n-a.n),social:all.filter(a=>extractPartners(a.name).length||(a.athletes||1)>1).length,
    milestones:reviewMilestones(all,u),emoji:reviewEmoji(all),longest:REVIEW_SPORTS.filter(g=>g!=='Other').map(g=>({g,act:best(all.filter(a=>group(a)===g),a=>a.dist_mi)})).filter(x=>x.act),
    temps:reviewTemps(all),
    gear:Object.values(gear).sort((a,b)=>b.mi-a.mi),kudos:tot.kudos,liked:best(all,a=>a.kudos||0),body:reviewBody(opts.days,null)};
}
/* The stretch a look back covers: a calendar year, or one of the header's rolling windows,
 * which end today and so are never unfinished. */
function reviewSpan(scope,today){
  const t=today||todayISO(),s=String(scope),roll=ROLLING_PERIODS[s];
  if(roll)return{key:s,roll:true,from:periodStart(s,t),to:t,len:roll.days,through:roll.days,partial:false};
  const partial=t.slice(0,4)===s&&t.slice(5)<'12-31',len=daysInYear(s);
  return{key:s,roll:false,from:`${s}-01-01`,to:partial?t:`${s}-12-31`,len,through:partial?dayOfYear(t):len,partial};
}
// The same days in an earlier year. 29 February becomes the 28th in a year without one.
function spanBack(span,k){
  const y=String(+span.to.slice(0,4)-k),md=span.to.slice(5)==='02-29'&&daysInYear(y)===365?'02-28':span.to.slice(5);
  return{y,from:periodStart(span.key,`${y}-${md}`),to:`${y}-${md}`};
}
/* The bars of the distance card: twelve months of a year, the thirteen a rolling twelve
 * months touches, a bar a week for 90 days and a bar a day for 30. */
function reviewBars(span,mine){
  const name=i=>['January','February','March','April','May','June','July','August','September','October','November','December'][i];
  const day=d=>`${+d.slice(8)} ${name(+d.slice(5,7)-1)}`,bars=[];
  const bar=(from,label,tick)=>({from,label,tick,n:0,mi:0,sec:0,ft:0,by:{}});let word='month',at;
  if(span.len>180){
    let y=+span.from.slice(0,4),m=+span.from.slice(5,7);const end=span.roll?span.to.slice(0,7):`${span.key}-12`,ix={};
    for(;;){const k=`${y}-${String(m).padStart(2,'0')}`;if(k>end)break;ix[k]=bars.length;bars.push(bar(k+'-01',name(m-1),name(m-1)[0]));if(++m>12){m=1;y++;}}
    at=d=>ix[d.slice(0,7)];
  }else{
    const size=span.len>45?7:1,pad=(size-span.len%size)%size,n=Math.ceil(span.len/size);word=size===7?'week':'day';
    for(let i=0;i<n;i++){const from=isoOf(new Date(span.from+'T12:00:00').getTime()+Math.max(0,i*size-pad)*86400000);
      bars.push(bar(from,size===7?`The week from ${day(from)}`:day(from),i%(size===7?4:7)===0?`${+from.slice(8)} ${name(+from.slice(5,7)-1).slice(0,3)}`:''));}
    at=d=>Math.floor((daysBetween(span.from,d)-1+pad)/size);
  }
  mine.forEach(a=>{const b=bars[at(a.date)],g=typeGroup(a.type);b.n++;b.mi+=a.dist_mi||0;b.sec+=a.mt||0;b.ft+=a.elv||0;b.by[g]=(b.by[g]||0)+(a.dist_mi||0);});
  return{bars,word};
}
/* One calendar year, or the last 30 or 90 days or twelve months: `year` is the header's own
 * token (reviewSpan). A window is held against the same days of every other year. */
function yearReview(acts,year,opts){
  opts=opts||{};
  const today=opts.today||todayISO(),y=String(year),span=reviewSpan(y,today),{from,to,roll}=span;
  const within=roll?a=>a.date>=from&&a.date<=to:a=>a.date.slice(0,4)===y;
  const all=(acts||[]).filter(a=>a&&a.date);
  const mine=all.filter(within).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  if(!mine.length)return null;
  const {partial,len}=span;
  // Today is not a day missed until it is over, so with nothing on it yet it is not counted.
  const through=span.through-(to===today&&len>1&&!mine.some(a=>a.date===today)?1:0);
  const tot=reviewTotals(mine);
  const best=(list,pick)=>list.reduce((b,a)=>{const v=pick(a);return v!=null&&v>0&&(!b||v>pick(b))?a:b;},null);

  // Every day of it: which sport filled it, and how much there was.
  const days=Array.from({length:len},()=>({sec:0,mi:0,g:null,by:{}}));
  const {bars,word:barWord}=reviewBars(span,mine);
  // The ridge of the climbing card: a point a week, or a day when there are only thirty.
  const each=len>45?7:1,pad=roll?(each-len%each)%each:0;
  const weekFt=new Array(Math.ceil(len/each)).fill(0),weekBy=weekFt.map(()=>({})),dowSec=new Array(7).fill(0),mon={},hours=new Array(24).fill(0),dow=new Array(7).fill(0),by={};
  mine.forEach(a=>{
    const g=typeGroup(a.type),i=daysBetween(from,a.date)-1,d=days[i];
    d.sec+=a.mt||0;d.mi+=a.dist_mi||0;d.by[g]=(d.by[g]||0)+(a.mt||0);
    weekFt[Math.floor((i+pad)/each)]+=a.elv||0;
    if(/^\d\d:/.test(a.time||''))hours[+a.time.slice(0,2)]++;
    const wb=weekBy[Math.floor((i+pad)/each)],wd=(new Date(a.date+'T12:00:00Z').getUTCDay()+6)%7;wb[g]=(wb[g]||0)+(a.mt||0);
    dow[wd]++;dowSec[wd]+=a.mt||0;const mk=dayOn(a.date,-wd),mw=mon[mk]=mon[mk]||{from:mk,sec:0,mi:0,n:0};mw.sec+=a.mt||0;mw.mi+=a.dist_mi||0;mw.n++;
    const s=by[g]||(by[g]={g,n:0,mi:0,sec:0,ft:0});
    s.n++;s.mi+=a.dist_mi||0;s.sec+=a.mt||0;s.ft+=a.elv||0;
  });
  days.forEach(d=>{const k=Object.entries(d.by).sort((a,b)=>b[1]-a[1])[0];d.g=k?k[0]:null;delete d.by;});
  const sports=Object.values(by).sort((a,b)=>b.sec-a.sec);
  sports.forEach(s=>{s.share=tot.sec?s.sec/tot.sec:0;});

  // The other years, whole, and last year to the same day when this one is unfinished.
  // A window's others are the same days of each year back to the first there is.
  const label=roll?to.slice(0,4):y,known=reviewYears(all),first=roll?all.reduce((d,a)=>a.date<d?a.date:d,today):'';
  const spans=[];if(roll)for(let k=0;;k++){const w=spanBack(span,k);if(w.to<first)break;spans.push(w);}
  const inSpan=w=>all.filter(a=>a.date>=w.from&&a.date<=w.to);
  const years=roll?spans.map(w=>({y:w.y,...reviewTotals(inSpan(w))})):known.map(k=>({y:k,...reviewTotals(all.filter(a=>a.date.slice(0,4)===k))}));
  const place=k=>1+years.filter(o=>o.y!==label&&o[k]>tot[k]).length;
  const before=String(+y-1),prevActs=roll?(spans[1]?inSpan(spans[1]):[]):all.filter(a=>a.date.slice(0,4)===before&&(!partial||dayOfYear(a.date)<=span.through));
  const prev=prevActs.length?reviewTotals(prevActs):null;
  if(prev){prev.by={};prevActs.forEach(a=>{const g=typeGroup(a.type);prev.by[g]=(prev.by[g]||0)+(a.mt||0);});}

  // Outdoors with a line to draw first: the day you will remember is the one on a map.
  const lines=mine.filter(a=>(a.polylines||[]).length);
  const epic=reviewEpic(lines)||best(mine,a=>a.mt);
  const longest=REVIEW_SPORTS.map(g=>({g,act:best(mine.filter(a=>typeGroup(a.type)===g),a=>a.dist_mi)})).filter(x=>x.act&&x.g!=='Other');
  const climb=best(mine,a=>a.elv),high=best(mine.filter(a=>typeGroup(a.type)!=='Virtual'),highPoint);

  // Clock times come from the watch, not the sun.
  // Before 3am belongs to the night before, so it is neither early nor late.
  const timed=mine.filter(a=>/^\d\d:\d\d/.test(a.time||'')&&a.time>='03:00');
  const early=timed.reduce((b,a)=>!b||a.time<b.time?a:b,null),late=timed.reduce((b,a)=>!b||a.time>b.time?a:b,null);

  // A best counts when the year's fastest beat everything before it. The first ever time
  // over a distance is a start, not a record, so it needs something to have beaten.
  const earlier=all.filter(a=>a.date<from);
  const quick=(list,k)=>list.reduce((b,a)=>a[k]>0&&(!b||a[k]<b[k])?a:b,null);
  const pbs=REVIEW_PB.map(([k,label,km])=>{
    const now=quick(mine,k),was=quick(earlier,k);
    return now&&was&&now[k]<was[k]?{k,label,km,now:now[k],was:was[k],act:now}:null;
  }).filter(Boolean);
  const furthest=REVIEW_SPORTS.filter(g=>g!=='Other').map(g=>{
    const now=best(mine.filter(a=>typeGroup(a.type)===g),a=>a.dist_mi),old=best(earlier.filter(a=>typeGroup(a.type)===g),a=>a.dist_mi);
    return now&&old&&now.dist_mi>old.dist_mi?{g,now:now.dist_mi,was:old.dist_mi,act:now}:null;
  }).filter(Boolean);
  const eOf=list=>eddingtonOf(list.map(a=>distIn(a)).sort((a,b)=>b-a));
  const rides=a=>['Ride','Virtual'].includes(typeGroup(a.type)),runs=a=>typeGroup(a.type)==='Run';
  const edd=[['riding',rides],['running',runs]].map(([word,f])=>({word,was:eOf(earlier.filter(f)),now:eOf(earlier.concat(mine).filter(f))})).filter(e=>e.now>e.was&&e.was>0);

  const people={};
  mine.forEach(a=>extractPartners(a.name).forEach(p=>{const k=socCanon(p);const x=people[k]=people[k]||{name:p,n:0,mi:0,sec:0};x.n++;x.mi+=a.dist_mi||0;x.sec+=a.mt||0;}));
  const gear={};
  mine.forEach(a=>{if(!a.gear)return;const x=gear[a.gear]=gear[a.gear]||{name:a.gear,n:0,mi:0,sec:0,types:{}};x.n++;x.mi+=a.dist_mi||0;x.sec+=a.mt||0;const g=typeGroup(a.type);x.types[g]=(x.types[g]||0)+1;});

  // A Zwift world is the first map on the row that is not the KOM marker.
  const zdone=(opts.routes||[]).filter(r=>r.status==='Complete'&&r.date_completed&&within({date:String(r.date_completed).slice(0,10)}));
  const worlds={};zdone.forEach(r=>{const w=(r.maps||[]).find(m=>m!=='KOM')||'KOM';worlds[w]=(worlds[w]||0)+1;});
  const zwift=zdone.length?{n:zdone.length,mi:zdone.reduce((s,r)=>s+(r.distance_mi||0),0),ft:zdone.reduce((s,r)=>s+(r.elevation_ft||0),0),
    worlds:Object.entries(worlds).map(([w,n])=>({w,n})).sort((a,b)=>b.n-a.n),hardest:zdone.reduce((b,r)=>(r.elevation_ft||0)>((b&&b.elevation_ft)||0)?r:b,null)}:null;

  const r={year:y,label,roll,from,to,barWord,bars,partial,through,daysLeft:partial?len-span.through:0,len,...tot,days,activeDays:tot.days,sports,years,
    prev,rank:{n:years.length,mi:place('mi'),sec:place('sec'),ft:place('ft'),days:place('days')},
    streak:recLongestStreak(mine),run:streakUpTo(all,to),away:reviewAway(mine,all),weekFt,hours,dow,topHour:hours.indexOf(Math.max(...hours)),topDow:dow.indexOf(Math.max(...dow)),
    epic,longest,climb,high,early,late,
    pbs,furthest,edd,firsts:reviewFirsts(mine,earlier,opts.unit||unit),loop:reviewLoop(mine),people:Object.values(people).sort((a,b)=>b.n-a.n),social:mine.filter(a=>extractPartners(a.name).length||(a.athletes||1)>1).length,
    liked:best(mine,a=>a.kudos),gear:Object.values(gear).sort((a,b)=>b.mi-a.mi),zwift,body:reviewBody(opts.days,span),
    // Weekdays by the average of that weekday, over the weeks there have been.
    weekBy,dowAvg:dowSec.map((v,i)=>{let c=0;for(let d=0;d<through;d++)if((new Date(dayOn(from,d)+'T12:00:00Z').getUTCDay()+6)%7===i)c++;return c?v/c:0;}),
    bigWeek:len>45?Object.values(mon).reduce((b,w)=>!b||w.sec>b.sec?w:b,null):null,
    race:len>180?reviewRace(all,roll?spans:known.map(k=>({y:k,from:`${k}-01-01`,to:`${k}-12-31`})),label,through):null,
    races:reviewRaces(mine,opts.seen),trips:reviewTrips(mine,opts.every||all,opts.every&&opts.every.filter(within)),daylight:reviewDaylight(mine,all,span),emoji:reviewEmoji(mine),passed:reviewPassed(all,span,opts.unit||unit),
    temps:reviewTemps(mine)};
  r.headline=reviewHeadline(r,all);
  r.reach=partial?reviewReach(r,mine,today,opts.unit||unit):[];
  return r;
}
// The unbroken run of active days that reaches a date, however many years ago it began. A
// year's own longest streak can never be more than the year.
function streakUpTo(all,date){
  const days=new Set(all.map(a=>a.date));let t=new Date(date+'T12:00:00Z').getTime(),len=0;
  // Today is not over yet, so a run that got as far as yesterday is still going.
  if(!days.has(date)&&date===todayISO())t-=86400000;
  const to=new Date(t).toISOString().slice(0,10);
  while(days.has(new Date(t).toISOString().slice(0,10))){len++;t-=86400000;}
  return len?{len,from:new Date(t+86400000).toISOString().slice(0,10),to}:null;
}
// Where the year went: activities more than 60 miles from home, gathered into places 25
// miles across, furthest first. Home is the middle of everything that starts near it. Zwift
// has coordinates too, and they are not somewhere anyone has been.
const bearingDeg=(a,b)=>{const r=Math.PI/180,k=(b[1]-a[1])*r,y=Math.sin(k)*Math.cos(b[0]*r),x=Math.cos(a[0]*r)*Math.sin(b[0]*r)-Math.sin(a[0]*r)*Math.cos(b[0]*r)*Math.cos(k);return(Math.atan2(y,x)/r+360)%360;};
function reviewHome(all){
  const mid=v=>{const s=v.slice().sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
  const home=all.filter(a=>a.near_home===true&&a.lat&&a.lng&&typeGroup(a.type)!=='Virtual');
  return home.length?[mid(home.map(a=>a.lat)),mid(home.map(a=>a.lng))]:null;
}
const AWAY_MI=60;
function reviewAway(mine,all){
  const at=reviewHome(all),out=[];if(!at)return[];const[la,lo]=at;
  mine.forEach(a=>{
    if(!a.lat||!a.lng||a.near_home||typeGroup(a.type)==='Virtual')return;
    const mi=haversineMi([la,lo],[a.lat,a.lng]);if(mi<AWAY_MI)return;
    let p=out.find(q=>haversineMi([q.lat,q.lng],[a.lat,a.lng])<=25);
    if(!p)out.push(p={lat:a.lat,lng:a.lng,mi:0,n:0,from:a.date,to:a.date,at:[],acts:[],deg:bearingDeg([la,lo],[a.lat,a.lng])});
    p.n++;p.acts.push(a);p.mi=Math.max(p.mi,mi);p.at.push([a.lat,a.lng]);
    if(a.date<p.from)p.from=a.date;if(a.date>p.to)p.to=a.date;
  });
  return out.sort((a,b)=>b.mi-a.mi);
}
/* ── ONE KILOMETRE SQUARES ──
 * The Ordnance Survey's own grid, so a square here is a square on a paper map. Latitude and
 * longitude to the grid in kilometres east and north, by way of the 1936 datum it is drawn on;
 * good to a few metres, which the published worked example in the tests holds it to. */
function osGrid(lat,lng){
  const k=Math.PI/180,f0=lat*k,l0=lng*k,A=6378137,E2=.00669437999014,v0=A/Math.sqrt(1-E2*Math.sin(f0)**2);
  const x=v0*Math.cos(f0)*Math.cos(l0),y=v0*Math.cos(f0)*Math.sin(l0),z=v0*(1-E2)*Math.sin(f0),s=1+20.4894e-6,q=k/3600,rx=-.1502*q,ry=-.2470*q,rz=-.8421*q;
  const X=-446.448+x*s-y*rz+z*ry,Y=125.157+x*rz+y*s-z*rx,Z=-542.060-x*ry+y*rx+z*s;
  const a=6377563.396,b=6356256.909,e2=1-b*b/a/a,p=Math.hypot(X,Y),l=Math.atan2(Y,X);let f=Math.atan2(Z,p*(1-e2));
  for(let i=0;i<4;i++)f=Math.atan2(Z+e2*a/Math.sqrt(1-e2*Math.sin(f)**2)*Math.sin(f),p);
  const F=.9996012717,o=49*k,n=(a-b)/(a+b),S=Math.sin(f),C=Math.cos(f),T=Math.tan(f)**2,v=a*F/Math.sqrt(1-e2*S*S),r=a*F*(1-e2)/(1-e2*S*S)**1.5,h=v/r-1,d=l+2*k;
  const M=b*F*((1+n+1.25*n*n+1.25*n**3)*(f-o)-(3*n+3*n*n+2.625*n**3)*Math.sin(f-o)*Math.cos(f+o)+(1.875*n*n+1.875*n**3)*Math.sin(2*(f-o))*Math.cos(2*(f+o))-35/24*n**3*Math.sin(3*(f-o))*Math.cos(3*(f+o)));
  return[(400000+v*C*d+v/6*C**3*(v/r-T)*d**3+v/120*C**5*(5-18*T+T*T+14*h-58*T*h)*d**5)/1000,
    (M-100000+v/2*S*C*d*d+v/24*S*C**3*(5-T+9*h)*d**4+v/720*S*C**5*(61-58*T+T*T)*d**6)/1000];
}
// All of that for each of a million points is seconds on a phone. The grid hardly bends inside
// a tenth of a degree, so between the corners of one it is read off straight, to within 2 m.
const _osNode=new Map();
function osNear(lat,lng){
  const i=Math.floor(lat*10),j=Math.floor(lng*10),at=(a,b)=>{const k=a*1e5+b;let v=_osNode.get(k);if(!v)_osNode.set(k,v=osGrid(a/10,b/10));return v;};
  const p=at(i,j),q=at(i+1,j),r=at(i,j+1),s=at(i+1,j+1),u=lat*10-i,w=lng*10-j,mix=n=>(p[n]*(1-u)+q[n]*u)*(1-w)+(r[n]*(1-u)+s[n]*u)*w;
  return[mix(0),mix(1)];
}
const inBritain=(lat,lng)=>lat>49.8&&lat<61&&lng>-8.7&&lng<1.9,_kmOf=new WeakMap(),squareKey=(e,n)=>Math.floor(e)*10000+Math.floor(n);
// Every square an outing passed through, corners clipped included. A gap of five kilometres
// between two points is the watch asleep on a train, and the squares under it were not visited.
function kmSquares(a){
  let out=_kmOf.get(a);if(out)return out;_kmOf.set(a,out=new Set());
  if(!a.lat||!a.lng||!inBritain(a.lat,a.lng)||typeGroup(a.type)==='Virtual')return out;
  out.add(squareKey(...osNear(a.lat,a.lng)));
  (a.polylines||[]).forEach(seg=>{let x0,y0,was=false;decodePolylinePts(seg).forEach(([la,lo])=>{
    const[x,y]=osNear(la,lo);
    if(was&&Math.floor(x)===Math.floor(x0)&&Math.floor(y)===Math.floor(y0)){x0=x;y0=y;return;}
    if(was&&Math.hypot(x-x0,y-y0)<=5){
      const cuts=[];for(let g=Math.ceil(Math.min(x0,x));g<Math.max(x0,x);g++)cuts.push((g-x0)/(x-x0));for(let g=Math.ceil(Math.min(y0,y));g<Math.max(y0,y);g++)cuts.push((g-y0)/(y-y0));
      cuts.sort((p,q)=>p-q);cuts.push(1);let p=0;cuts.forEach(q=>{if(q>p){const m=(p+q)/2;out.add(squareKey(x0+(x-x0)*m,y0+(y-y0)*m));p=q;}});}
    out.add(squareKey(x,y));x0=x;y0=y;was=true;});});
  return out;
}
/* Which squares a stretch went through, in the order it got to them, which of those were new,
 * and the ones from before it that it did not go back to. `here` says whether a point on the
 * grid is in the country being drawn: asked of where an outing began, and of every square west of
 * 200, since a ride in Fermanagh can be in Donegal by lunch. `busy` is the block of side `side`
 * with most of them in it, and the middle one of those that tie. */
const UK_KM2=244000;
function reviewSquares(acts,span,here,side=40){
  const seen=new Set(),now=new Map(),by={};
  acts.filter(a=>a.date<=span.to&&a.lat&&a.lng&&inBritain(a.lat,a.lng)&&here(...osNear(a.lat,a.lng))).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).forEach(a=>{
    const mine=a.date>=span.from;kmSquares(a).forEach(k=>{const fresh=!seen.has(k);if(k<2e6&&!here(Math.floor(k/10000)+.5,k%10000+.5))return;seen.add(k);if(mine&&!now.has(k))now.set(k,fresh);if(fresh)by[a.date.slice(0,4)]=(by[a.date.slice(0,4)]||0)+1;});});
  if(!now.size)return null;
  const list=[...now].map(([k,fresh])=>[Math.floor(k/10000),k%10000,fresh]),W=701,H=1301,sum=new Int32Array(W*H);
  list.forEach(([e,n])=>{if(e>=0&&e<W-1&&n>=0&&n<H-1)sum[(n+1)*W+e+1]=1;});
  for(let n=1;n<H;n++)for(let e=1;e<W;e++)sum[n*W+e]+=sum[(n-1)*W+e]+sum[n*W+e-1]-sum[(n-1)*W+e-1];
  let top=0,ties=[];for(let n=0;n+side<H;n++)for(let e=0;e+side<W;e++){const v=sum[(n+side)*W+e+side]-sum[n*W+e+side]-sum[(n+side)*W+e]+sum[n*W+e];if(v>top){top=v;ties=[];}if(v===top&&v)ties.push([e,n]);}
  const mid=i=>ties.reduce((s,t)=>s+t[i],0)/ties.length,me=mid(0),mn=mid(1),off=t=>Math.hypot(t[0]-me,t[1]-mn),pick=ties.reduce((b,t)=>off(t)<off(b)?t:b),busy={e:pick[0],north:pick[1],side,n:top};
  return{list,n:list.length,fresh:list.filter(q=>q[2]).length,before:[...seen].filter(k=>!now.has(k)).map(k=>[Math.floor(k/10000),k%10000]),by,busy,share:list.length/UK_KM2};
}
/* ── BETWEEN THE LINES ──
 * What the shape of a route says that its distance does not: which way round it went, which way
 * out of the door, what it went round and what it looks like. All of it is read once a route
 * and only the answers are kept, because the points of every route ever are tens of megabytes. */
const _gistOf=new WeakMap(),GIST_N=32;
// `n` points evenly spaced along a line.
function evenly(P,n){
  // A square root rather than Math.hypot, which is ten times slower and is asked a million times.
  const d=new Float64Array(P.length);for(let i=1;i<P.length;i++){const x=P[i][0]-P[i-1][0],y=P[i][1]-P[i-1][1];d[i]=d[i-1]+Math.sqrt(x*x+y*y);}
  const out=[],len=d[d.length-1];let j=0;
  for(let k=0;k<n;k++){const t=len*k/(n-1);while(j<d.length-2&&d[j+1]<t)j++;const f=(t-d[j])/(d[j+1]-d[j]||1);out.push([P[j][0]+(P[j+1][0]-P[j][0])*f,P[j][1]+(P[j+1][1]-P[j][1])*f]);}
  return out;
}
// Kilometres east and north of where it began.
function routeKm(a){
  const P=(a.polylines||[]).flatMap(s=>decodePolylinePts(s));if(!P.length)return[];
  const k=Math.cos(P[0][0]*Math.PI/180)*111.32;return P.map(([la,lo])=>[(lo-P[0][1])*k,(la-P[0][0])*110.57]);
}
function routeGist(a){
  let o=_gistOf.get(a);if(o!==undefined)return o;
  const P=routeKm(a);o=null;
  if(P.length>8){
    let len=0,area=0,far=P[0],best=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[i+1<P.length?i+1:0],r=p[0]*p[0]+p[1]*p[1];area+=p[0]*q[1]-q[0]*p[1];if(i+1<P.length){const x=q[0]-p[0],y=q[1]-p[1];len+=Math.sqrt(x*x+y*y);}if(r>best){best=r;far=p;}}
    const gap=Math.hypot(...P[P.length-1]);area/=2;
    // Round enough to have a direction: back near the start, and not there-and-back on one road.
    if(len>.3)o={len,gap,area,far:Math.hypot(...far),deg:(Math.atan2(far[0],far[1])*180/Math.PI+360)%360,loop:gap<len*.1&&4*Math.PI*Math.abs(area)/len/len>.12,one:a.polylines.length===1,q:evenly(P,GIST_N)};
  }
  _gistOf.set(a,o);return o;
}
const outOfDoors=a=>typeGroup(a.type)!=='Virtual';
/* Which way round the loops went. Twelve or more, or it is three walks and a coin. */
function reviewTurns(acts){
  const loops=[],by={};
  acts.forEach(a=>{const g=outOfDoors(a)&&routeGist(a);if(!g||!g.loop)return;const cw=g.area<0,s=typeGroup(a.type),o=by[s]=by[s]||{g:s,n:0,cw:0};o.n++;if(cw)o.cw++;loops.push({a,cw});});
  const cw=loops.filter(l=>l.cw).length;
  return loops.length<12?null:{n:loops.length,cw,share:cw/loops.length,by:Object.values(by).filter(o=>o.n>=8).sort((p,q)=>q.n-p.n),loops};
}
/* Which way out of the door: the bearing of the furthest point of everything that began at
 * home. Eight ways, the favourite and the one hardly ever gone. */
const COMPASS=['north','north-east','east','south-east','south','south-west','west','north-west'];
const compassOf=deg=>Math.round(deg/45)%8;
function reviewDoor(acts){
  const list=[],by=new Array(8).fill(0);
  acts.forEach(a=>{if(!a.near_home||!outOfDoors(a))return;const g=routeGist(a);if(!g||g.far<.3)return;by[compassOf(g.deg)]++;list.push({a,g:typeGroup(a.type),km:g.far,deg:g.deg});});
  if(list.length<40)return null;
  const top=by.indexOf(Math.max(...by)),low=by.indexOf(Math.min(...by));
  return{list,by,n:list.length,top,low};
}
/* The land gone all the way round. The world is cut into squares half a kilometre a side and one
 * counts when its middle is inside a loop, so ground circled twice is counted once. */
const LAND=[[120,'Jersey'],[384,'the Isle of Wight'],[572,'the Isle of Man'],[715,'Anglesey'],[1276,'Greater Manchester'],[1438,'the Peak District'],[1572,'London'],[2179,'the Yorkshire Dales'],[2362,'the Lake District'],[2586,'Luxembourg'],[3562,'Cornwall'],[5384,'Norfolk'],[9251,'Cyprus'],[14135,'Northern Ireland'],[20779,'Wales']];
const landLine=km2=>{const l=LAND.filter(x=>x[0]<=km2).pop();return l?`More than the whole of ${l[1]}`:'';};
function reviewLand(acts){
  const all=new Set(),loops=[];let big=null;
  acts.forEach(a=>{
    const g=outOfDoors(a)&&routeGist(a);if(!g||g.gap>Math.min(2,g.len*.15)||Math.abs(g.area)<.5)return;
    const P=a.polylines.flatMap(s=>decodePolylinePts(s)).map(([la,lo])=>[lo,la*221.14]),lo=Math.min(...P.map(p=>p[1])),hi=Math.max(...P.map(p=>p[1]));let n=0;
    for(let r=Math.ceil(lo-.5);r+.5<hi;r++){
      const y=r+.5,k=Math.cos(y/221.14*Math.PI/180)*222.64,X=[];
      for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];if((p[1]>y)!==(q[1]>y))X.push((p[0]+(y-p[1])*(q[0]-p[0])/(q[1]-p[1]))*k);}
      X.sort((p,q)=>p-q);for(let i=0;i+1<X.length;i+=2)for(let e=Math.ceil(X[i]-.5);e+.5<X[i+1];e++){all.add(r*200000+e+100000);n++;}
    }
    if(n){loops.push(a);if(!big||n/4>big.km2)big={a,km2:n/4};}
  });
  return all.size<200||loops.length<5?null:{km2:all.size/4,loops,big};
}
/* Déjà vu: the same way round on two different days, in the same time to within three seconds.
 * The same place to start and the same thirty-two points along the way, 120 m out on average
 * and never 250, since one watch reads a little longer than another. The closest pair wins, then the one with the longest between
 * them. */
function reviewTwins(mine,all){
  const now=new Set(mine),by={},pairs=[];
  all.forEach(a=>{if(!outOfDoors(a)||!(a.dist_mi>=2)||!a.mt||!a.lat)return;const s=typeGroup(a.type);
    // Stopped on the half hour is a watch being read, not a coincidence.
    if(Math.min(a.mt%300,300-a.mt%300)<=3)return;(by[s]=by[s]||[]).push(a);});
  Object.values(by).forEach(L=>{L.sort((p,q)=>p.mt-q.mt);
    for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length&&L[j].mt-L[i].mt<=3;j++){
      const p=L[i],q=L[j];if(p.date===q.date||!now.has(p)&&!now.has(q)||Math.abs(p.dist_mi-q.dist_mi)>p.dist_mi*.02||haversineMi([p.lat,p.lng],[q.lat,q.lng])>.15)continue;
      const x=routeGist(p),y=routeGist(q);if(!x||!y||!x.one||!y.one)continue;
      const off=x.q.map((v,k)=>Math.hypot(v[0]-y.q[k][0],v[1]-y.q[k][1]));if(Math.max(...off)>.25||off.reduce((s,v)=>s+v,0)/off.length>.12)continue;
      const[a,b]=p.date<q.date?[p,q]:[q,p];pairs.push({a,b,off:q.mt-p.mt,days:gapDays(a.date,b.date)});
    }});
  // A fortnight apart at least, or it is only a habit.
  const far=pairs.filter(t=>t.days>=14).sort((p,q)=>p.off-q.off||q.days-p.days);
  return far.length?{...far[0],n:far.length}:null;
}
/* Where runs stop. By chance as many would end just past a whole mile as just short of one, and
 * nobody has ever stopped at 4.98. In the units of the page, since that is what the watch shows. */
function reviewTenths(acts,u){
  const at=new Array(100).fill(0);let n=0;
  acts.forEach(a=>{const d=u==='km'?a.dist_km:a.dist_mi;if(typeGroup(a.type)!=='Run'||!(d>=2))return;at[Math.round(d*100)%100]++;n++;});
  const sum=(f,t)=>at.slice(f,t).reduce((s,v)=>s+v,0),past=sum(0,10),short=sum(90,100);
  return n<60||past<short*1.6||past<n*.13?null:{n,at,past,short};
}
/* Standing still with the watch running: the time from start to finish less the time moving.
 * And how much of a ride that was, alone and with each person, by the ride in the middle. */
function reviewStill(acts){
  const by={},who={};let still=0,out=0;
  acts.forEach(a=>{if(!outOfDoors(a)||!(a.et>=a.mt)||!a.mt)return;const s=typeGroup(a.type),o=by[s]=by[s]||{g:s,still:0,move:0,each:[]},t=a.et-a.mt;o.still+=t;o.move+=a.mt;o.each.push(t);still+=t;out+=a.et;
    if(s==='Ride'&&a.dist_mi>=20){const w=extractPartners(a.name);(w.length?w:['']).forEach(p=>(who[p]=who[p]||[]).push(t/a.et));}});
  const mid=v=>v.slice().sort((p,q)=>p-q)[Math.floor(v.length/2)];
  const rows=Object.entries(who).filter(([,v])=>v.length>=5).map(([name,v])=>({name,share:mid(v),n:v.length}));
  return still<10*3600?null:{still,share:still/out,by:Object.values(by).map(o=>({...o,mid:mid(o.each),each:undefined})).sort((p,q)=>q.still-p.still),alone:rows.find(r=>!r.name)||null,rows:rows.filter(r=>r.name).sort((p,q)=>q.n-p.n)};
}
// The longest between the end of one outing and the start of the next, in hours.
function reviewGap(acts){
  let end=0,got=null;
  acts.filter(a=>/^\d\d:\d\d/.test(a.time||'')).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).forEach(a=>{const s=Date.parse(a.date+'T'+a.time.slice(0,5)+':00Z')/36e5;if(end&&s-end>(got?got.h:0))got={h:s-end,to:a.date};end=Math.max(end,s+(a.et||a.mt||0)/3600);});
  return got;
}
// The fewest days that hold half the miles.
function reviewHalf(acts){
  const d={};acts.forEach(a=>{d[a.date]=(d[a.date]||0)+(a.dist_mi||0);});
  const v=Object.values(d).sort((a,b)=>b-a),all=v.reduce((s,x)=>s+x,0);let s=0,n=0;while(n<v.length&&s<all/2)s+=v[n++];
  return{n,of:v.length};
}
/* Routes that look like digits. Each is turned through a full circle and sized to stand as tall
 * as the digit, never bent or stretched, and scored on three things: how far it strays from the
 * stroke, how much of the stroke it misses, and whether the pen would have gone the same way.
 * It must also look less like the other nine, or a hooked line passes for a 2, a 7 and a 1.
 * All of the digits have to be legible or there are none: three and a squiggle is not a year. */
const DIGITS=(()=>{
  const arc=(x,y,rx,ry,a,b,n)=>Array.from({length:n+1},(_,i)=>{const t=(a+(b-a)*i/n)*Math.PI/180;return[x+rx*Math.cos(t),y+ry*Math.sin(t)];});
  return{0:arc(.34,.5,.34,.5,90,450,40),1:[[.05,0],[.05,1]],2:[...arc(.31,.7,.29,.3,165,-35,20),[.02,0],[.62,0]],3:[...arc(.3,.75,.27,.25,150,-80,16),...arc(.3,.26,.31,.26,80,-150,18)],4:[[.5,0],[.5,1],[0,.3],[.66,.3]],
    5:[[.56,1],[.1,1],[.06,.56],...arc(.3,.32,.31,.32,130,-145,20)],6:[[.46,1],[.16,.66],...arc(.31,.31,.31,.31,155,515,36)],7:[[0,1],[.6,1],[.18,0]],8:[...arc(.31,.76,.24,.24,-90,270,30),...arc(.31,.26,.31,.26,90,450,30)],9:[...arc(.31,.69,.31,.31,-25,335,36),[.46,0]]};
})(),DG_N=48,DG_B=56;let _digitMap=null;
const unitLine=P=>{const n=P.length,x=P.reduce((s,p)=>s+p[0],0)/n,y=P.reduce((s,p)=>s+p[1],0)/n,r=Math.sqrt(P.reduce((s,p)=>s+(p[0]-x)**2+(p[1]-y)**2,0))||1;return P.map(p=>[(p[0]-x)/r,(p[1]-y)/r]);};
// How alike two lines are whatever way up they are, gone along in the same order: 1 is the same.
// And the turn that lays the first on the second.
const penLike=(A,B)=>{let re=0,im=0;for(let i=0;i<A.length;i++){const p=A[i],q=B[i];re+=p[0]*q[0]+p[1]*q[1];im+=p[0]*q[1]-p[1]*q[0];}return{r:Math.sqrt(re*re+im*im),t:Math.atan2(im,re)};};
const penBest=(u,m)=>{const a=penLike(u,m.pen),b=penLike(u,m.back);return a.r>b.r?a:b;};
// From anywhere near a digit: how far to its stroke, and which part of the stroke that is.
function digitMaps(){
  if(_digitMap)return _digitMap;_digitMap={};
  Object.entries(DIGITS).forEach(([d,P])=>{const S=evenly(P,DG_N),w=Math.max(...S.map(p=>p[0])),far=new Float32Array(DG_B*DG_B),bit=new Uint8Array(DG_B*DG_B);
    for(let i=0;i<DG_B;i++)for(let j=0;j<DG_B;j++){let m=9,k=0;S.forEach((p,q)=>{const e=Math.hypot(p[0]-w/2-((i+.5)/DG_B*2-1),p[1]-((j+.5)/DG_B*2-.5));if(e<m){m=e;k=q;}});far[i*DG_B+j]=m;bit[i*DG_B+j]=k;}
    const pen=unitLine(evenly(P,GIST_N));_digitMap[d]={far,bit,w,pen,back:pen.slice().reverse()};});
  return _digitMap;
}
// Turned by `t`, one unit tall, standing on 0 and centred on 0.
function turnedUp(Q,t){
  const C=Math.cos(t),S=Math.sin(t),n=Q.length,R=new Array(n);let a=9e9,b=-9e9,e=9e9,f=-9e9;
  for(let i=0;i<n;i++){const x=Q[i][0],y=Q[i][1],u=x*C-y*S,v=x*S+y*C;if(u<a)a=u;if(u>b)b=u;if(v<e)e=v;if(v>f)f=v;R[i]=[u,v];}
  const k=1/(f-e||1),m=(a+b)/2;for(let i=0;i<n;i++){R[i][0]=(R[i][0]-m)*k;R[i][1]=(R[i][1]-e)*k;}
  R.w=(b-a)*k;return R;
}
const _digitHit=new Uint8Array(DG_N);
function digitCost(R,M){
  if(R.w>M.w+.45||R.w<M.w*.55)return 9;let s=0,m=0,miss=0;_digitHit.fill(0);
  for(let n=0;n<R.length;n++){const p=R[n],i=Math.floor((p[0]+1)/2*DG_B),j=Math.floor((p[1]+.5)/2*DG_B);if(i<0||j<0||i>=DG_B||j>=DG_B)return 9;const q=i*DG_B+j,v=M.far[q],k=M.bit[q];s+=v;if(v>m)m=v;if(v<.13)for(let z=Math.max(0,k-1);z<=k+1&&z<DG_N;z++)_digitHit[z]=1;}
  for(let z=0;z<DG_N;z++)miss+=1-_digitHit[z];return s/R.length+m*.25+miss/DG_N*.35;
}
function reviewDigits(acts,want,from){
  const M=digitMaps(),set=[...new Set(want)],top={};set.forEach(d=>{top[d]=[];});
  acts.forEach(a=>{const g=routeGist(a);if(!g||!g.one||g.len<.8)return;const best={};
    // The way the pen went does not depend on which way up it is, so it is asked first: it rules out
    // nearly everything, since nothing under .6 could rank as legible, and says which way up to try.
    const u=g.u||(g.u=unitLine(g.q)),go=(d,t)=>{const s=digitCost(turnedUp(g.q,t),M[d]);if(s<.32&&(!best[d]||s<best[d].s))best[d]={s,t,a,g};};
    for(const d of set){
      if(d==='0'){if(g.gap<g.len*.1)for(let k=0;k<7;k++)go(d,k*Math.PI/7);continue;}
      const like=penBest(u,M[d]);if(like.r>.6)for(let z=-3;z<=3;z++)go(d,like.t+z*.15);
    }
    for(const d in best)top[d].push(best[d]);});
  const rank={},used={};set.forEach(d=>{rank[d]=top[d].sort((x,y)=>x.s-y.s).slice(0,90).map(e=>{
    const Q=evenly(routeKm(e.a),120);let b=null;for(let z=-5;z<=5;z++){const t=e.t+z*.05,R=turnedUp(Q,t),s=digitCost(R,M[d]);if(!b||s<b.s)b={s,t,R};}
    if(b.s>=.24)return{ok:false};
    const other=Math.min(.5,...Object.keys(M).filter(x=>x!==d).map(x=>digitCost(b.R,M[x]))),pen=d==='0'?1-Math.min(1,e.g.gap/e.g.len*4):penBest(e.g.u,M[d]).r;
    return{d,a:e.a,t:b.t,s:b.s,other,ok:other>b.s*1.1,rank:b.s-.5*other+(1-pen)*.8};}).filter(e=>e.ok).sort((x,y)=>x.rank-y.rank);});
  // The same digit twice is the same route twice: the second best is often not a digit at all.
  const taken=new Set(),out=[...want].map(d=>{if(!used[d]){const l=rank[d].filter(x=>!taken.has(x.a)),top=l[0]||null;
    // One from the year itself, if there is one as plain as the best there has been.
    used[d]=from&&top&&l.find(x=>x.a.date>=from&&x.rank<=top.rank+.02&&x.other>=x.s*2)||top;if(used[d])taken.add(used[d].a);}return used[d];});
  return out.every(e=>e&&e.rank<=.125&&e.other>=e.s*1.25)?out:null;
}
/* The country a loop looks like, with north at the top of both. `lands` are outlines to hold
 * it against, {n, P}, points in order round the edge. Both are put on their middle and brought to
 * the same area, and that is all: nothing is turned over, turned round or stretched, or anything
 * would look like something. What is asked is how much of the two is shared, how far apart the lines
 * run, and how unlike an egg the country is, since any loop can be a country with no shape of
 * its own. */
const LIKE_SPAN=3.2,LIKE_OWN=.6,LIKE_MIN=.64;
function unitShape(P){
  let A=0,x=0,y=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[i+1<P.length?i+1:0],k=p[0]*q[1]-q[0]*p[1];A+=k;x+=(p[0]+q[0])*k;y+=(p[1]+q[1])*k;}
  if(!A)return null;const s=1/Math.sqrt(Math.abs(A/2));x/=3*A;y/=3*A;return P.map(p=>[(p[0]-x)*s,(p[1]-y)*s]);
}
// The inside of a shape as bits, `n` squares a side, 32 to a number.
function shapeBits(P,n){
  const w=n/32,out=new Uint32Array(n*w),cut=Array.from({length:n},()=>[]),at=v=>(v/LIKE_SPAN+.5)*n-.5;
  for(let i=0;i<P.length;i++){const a=P[i],b=P[i+1<P.length?i+1:0],ya=at(a[1]),yb=at(b[1]);if(ya===yb)continue;
    for(let r=Math.max(0,Math.ceil(Math.min(ya,yb))),e=Math.max(ya,yb);r<n&&r<e;r++)cut[r].push(at(a[0]+(b[0]-a[0])*(r-ya)/(yb-ya)));}
  cut.forEach((c,r)=>{c.sort((p,q)=>p-q);for(let k=0;k+1<c.length;k+=2)for(let j=Math.max(0,Math.ceil(c[k]));j<n&&j<c[k+1];j++)out[r*w+(j>>5)]|=1<<(j&31);});
  return out;
}
const bitsIn=v=>{v-=v>>>1&0x55555555;v=(v&0x33333333)+(v>>>2&0x33333333);return((v+(v>>>4)&0xf0f0f0f)*0x1010101)>>>24;};
function shapeShare(A,B){let n=0,u=0;for(let i=0;i<A.length;i++){n+=bitsIn(A[i]&B[i]);u+=bitsIn(A[i]|B[i]);}return u?n/u:0;}
// The egg with the same middle, size and lean as a shape.
function shapeEgg(P){
  let A=0,a=0,b=0,c=0;P.forEach((p,i)=>{const q=P[(i+1)%P.length],k=p[0]*q[1]-q[0]*p[1];A+=k/2;a+=(p[0]*p[0]+p[0]*q[0]+q[0]*q[0])*k/12;b+=(p[1]*p[1]+p[1]*q[1]+q[1]*q[1])*k/12;c+=(p[0]*q[1]+2*p[0]*p[1]+2*q[0]*q[1]+q[0]*p[1])*k/24;});
  a/=A;b/=A;c/=A;const m=(a+b)/2,d=Math.sqrt(((a-b)/2)**2+c*c),t=Math.atan2(2*c,a-b)/2,u=2*Math.sqrt(m+d),v=2*Math.sqrt(Math.max(0,m-d));
  return Array.from({length:48},(_,i)=>{const q=i/24*Math.PI,x=u*Math.cos(q),y=v*Math.sin(q);return[x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t)];});
}
// How far each point of one line is from the nearest of another's: the mean, and the worst.
function lineGap(P,Q){
  let sum=0,top=0;P.forEach(p=>{let m=9;for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[i+1<Q.length?i+1:0],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1))),x=p[0]-a[0]-dx*t,y=p[1]-a[1]-dy*t;m=Math.min(m,x*x+y*y);}
    m=Math.sqrt(m);sum+=m;top=Math.max(top,m);});return[sum/P.length,top];
}
const _landOf=new WeakMap();
function landOf(l){
  let o=_landOf.get(l);if(!o){const P=unitShape(l.P),near=shapeBits(P,32),fine=shapeBits(P,96);_landOf.set(l,o={n:l.n,P,near,fine,own:1-shapeShare(fine,shapeBits(shapeEgg(P),96))});}return o;
}
function reviewLookalikes(acts,lands,most){
  const L=lands.map(landOf),hits=[];
  // Every loop against every country is a hundred thousand of these, so the first look is a
  // rough one, from the points already kept, and only what passes it is drawn again in full.
  acts.forEach(a=>{const g=outOfDoors(a)&&a.dist_mi>=1&&routeGist(a);if(!g||!g.loop)return;
    if(g.bits===undefined){const U=unitShape(g.q);g.bits=U&&shapeBits(U,32);}if(!g.bits)return;
    L.forEach(l=>{const v=shapeShare(g.bits,l.near);if(v>.68)hits.push({a,g,l,s:v+LIKE_OWN*l.own});});});
  const good=[];hits.sort((x,y)=>y.s-x.s).slice(0,160).forEach(h=>{
    const P=h.g.unit||(h.g.unit=unitShape(evenly(routeKm(h.a),128))),v=shapeShare(shapeBits(P,96),h.l.fine);if(v<.74)return;
    const[d,top]=lineGap(P,h.l.P),[e]=lineGap(h.l.P,P);if(top>.36)return;
    good.push({a:h.a,g:h.g,n:h.l.n,P,L:h.l.P,share:v,own:h.l.own,s:v-d-e-top*.6+LIKE_OWN*h.l.own});});
  // One route a country and one country a route, and the same loop gone round again is one route.
  const out=[];good.sort((x,y)=>y.s-x.s).forEach(h=>{if(out.length<(most||4)&&h.s>=LIKE_MIN&&!out.some(o=>o.n===h.n||o.a===h.a||Math.abs(o.g.len/h.g.len-1)<.1&&shapeShare(o.g.bits,h.g.bits)>.86))out.push(h);});
  return out.map(({g,...o})=>o);
}
/* Every year's best over a distance, on the same start line at the same moment, each run at its
 * own even pace: how far back the others are when the quickest finishes. The 5 km and the 10 km,
 * side by side, whenever there are both to show. Without them it is one race: the distance the
 * year asked about does best over, or with no year the one run in the most of them. */
const VERSUS=[['pr_5km','5 km',5000],['pr_1mi','mile',1609.34],['pr_10km','10 km',10000],['pr_1km','kilometre',1000],['pr_hm','half marathon',21097.5],['pr_mar','marathon',42195]];
function versusRace(all,[k,name,m],year){
  const by={};(all||[]).forEach(a=>{const y=a.date.slice(0,4);if(a[k]>0&&typeGroup(a.type)==='Run'&&(!by[y]||a[k]<by[y].sec))by[y]={y,sec:a[k],act:a};});
  const rows=Object.values(by).sort((p,q)=>p.y<q.y?-1:1);if(rows.length<3||year&&!by[year])return null;
  const top=rows.reduce((b,o)=>o.sec<b.sec?o:b);rows.forEach(o=>{o.back=m*(1-top.sec/o.sec);o.place=1+rows.filter(x=>x.sec<o.sec).length;});
  return{k,name,m,rows,top,me:year?by[year]:null};
}
function reviewVersus(all,year){
  const runs=VERSUS.map(v=>versusRace(all,v,year)).filter(Boolean),pair=['pr_5km','pr_10km'].map(k=>runs.find(R=>R.k===k));
  if(pair.every(Boolean))return pair;
  let pick=null;
  runs.forEach(R=>{
    const s=R.me?(R.me.place-1)/(R.rows.length-1):-R.rows.length;
    // Most years' best half was jogged on the way round something longer, so only the winner of it counts.
    if(R.me&&R.me.place>1&&R.m>20000)return;
    if(!pick||s<pick.s)pick={R,s};});
  return pick&&[pick.R];
}
/* A stretch of days squeezed into one: the minutes of it that went on each sport. */
function reviewInADay(sports,days){
  const rows=(sports||[]).map(s=>({g:s.g,min:s.sec/60/days})).filter(s=>s.min>0).sort((a,b)=>b.min-a.min);
  return{rows,min:rows.reduce((s,o)=>s+o.min,0)};
}
/* Christmas Days, up to the last one there has been: what was done on each, and how many in a
 * row there was the same sport. Being out at all is often the longer run, but someone out every
 * day of the year was always going to be out on that one. */
function reviewChristmas(all,to){
  const by={},last=+to.slice(0,4)-(to.slice(5)<'12-25'?1:0);
  (all||[]).forEach(a=>{const y=+a.date.slice(0,4);if(a.date.slice(5)==='12-25'&&y<=last)(by[y]=by[y]||[]).push(a);});
  const ys=Object.keys(by).map(Number);if(!ys.length)return null;
  const back=f=>{let n=0;while((by[last-n]||[]).some(f))n++;return n;},from=Math.min(...ys);
  const sport=REVIEW_SPORTS.filter(g=>g!=='Other').map(g=>({g,n:back(a=>typeGroup(a.type)===g)})).reduce((b,o)=>o.n>b.n?o:b);
  return{last,date:last+'-12-25',any:back(()=>true),sport:{...sport,since:last-sport.n+1},n:ys.length,rows:Array.from({length:last-from+1},(_,i)=>({y:from+i,acts:by[from+i]||[]}))};
}
/* The most outings to go through any one spot, a hundred metres square, that is not on the
 * doorstep. How many and nothing else: where it is does not leave this function. */
function reviewSpot(acts,home,far=1.6){
  if(!home)return null;
  const k=Math.cos(home[0]*Math.PI/180)*1113.2,seen=new Map();let of=0,top=0;
  acts.forEach(a=>{if(!outOfDoors(a)||!(a.polylines||[]).length)return;of++;const own=new Set();
    a.polylines.forEach(s=>{let x0,y0,was=false;decodePolylinePts(s).forEach(([la,lo])=>{const x=(lo-home[1])*k,y=(la-home[0])*1105.7;
      if(was){const m=Math.max(1,Math.ceil(Math.max(Math.abs(x-x0),Math.abs(y-y0))/.7));
        // Four kilometres with no point between them were not travelled.
        if(m<60)for(let i=1;i<=m;i++){const u=x0+(x-x0)*i/m,v=y0+(y-y0)*i/m;if(u*u+v*v>=far*far*100)own.add(Math.floor(u)*65536+Math.floor(v));}}
      x0=x;y0=y;was=true;});});
    own.forEach(q=>{const n=(seen.get(q)||0)+1;seen.set(q,n);if(n>top)top=n;});});
  return{n:top,of};
}
/* Race days. Strava has a tick for a race and half of them were never ticked, so a race sort
 * of name counts too, unless Data check was told it is not one. A triathlon is saved a leg at a
 * time, and is one race: from the start of the first leg to the end of the last, so with the
 * changes in it, or the legs added up where their clocks overlap. */
const RACE_LEG=/^(.+?)\s+[-–—]\s+(swim|bike|cycle|ride|run)$/i,LEG_ORDER=['swim','ride','run'];
function reviewRaces(mine,seen){
  const out=[],done=new Set(),leg=a=>{const m=RACE_LEG.exec((a.name||'').trim());return m&&{event:m[1],word:/^(bike|cycle)$/i.test(m[2])?'ride':m[2].toLowerCase()};};
  mine.filter(a=>isRace(a)||likelyRaces([a]).length&&!(seen||{})['race:'+a.id]).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).forEach(a=>{
    if(done.has(a))return;
    const l=leg(a),same=l?mine.filter(x=>{const k=x.date===a.date&&leg(x);return k&&k.event.toLowerCase()===l.event.toLowerCase();}):[a];same.forEach(x=>done.add(x));
    const acts=same.sort((x,y)=>l?LEG_ORDER.indexOf(leg(x).word)-LEG_ORDER.indexOf(leg(y).word):0),took=x=>x.et||x.mt||0,at=x=>/^\d\d:\d\d/.test(x.time||'')?(+x.time.slice(0,2)*60+ +x.time.slice(3,5))*60:NaN;
    const end=acts[acts.length-1],whole=at(end)+took(end)-at(acts[0]),inOrder=acts.every((x,i)=>!i||at(x)>=at(acts[i-1])+took(acts[i-1])-120);
    out.push({name:acts.length>1?l.event:a.name,date:a.date,acts,act:acts.reduce((b,x)=>took(x)>took(b)?x:b),legs:acts.length>1?acts.map(x=>leg(x).word):[],
      mi:acts.reduce((s,x)=>s+(x.dist_mi||0),0),sec:acts.length>1&&inOrder?whole:acts.reduce((s,x)=>s+took(x),0)});
  });
  return out;
}
/* How warm it was, from rides alone. A watch reads the wrist it is on: walks here come out at
 * 25 degrees in January, and runs a good five over. A bike computer sits in the wind. Rides of a
 * mile or two are the computer still warm from the house. */
function reviewTemps(acts){
  return acts.filter(a=>a.temp!=null&&typeGroup(a.type)==='Ride'&&a.dist_mi>=5).map(a=>({d:a.date,t:a.temp,act:a}));
}
/* The same outings as journeys: a trip lasts until there is an outing at home again, or until
 * five days go by with nothing anywhere. Most outings first, since that is the holiday. */
function reviewTrips(mine,all,every){
  // One sport picked: the trip is still the whole trip, holding only the outings asked for.
  if(every){const got=new Set(mine);
    return reviewTrips(every,all).map(t=>{const acts=t.acts.filter(a=>got.has(a));
      return{...t,acts,n:acts.length,dist:acts.reduce((s,a)=>s+(a.dist_mi||0),0),sec:acts.reduce((s,a)=>s+(a.mt||0),0)};}).filter(t=>t.n).sort((a,b)=>b.n-a.n||b.mi-a.mi);}
  const at=reviewHome(all),out=[];if(!at)return out;let open=null;
  mine.filter(a=>a.lat&&a.lng&&typeGroup(a.type)!=='Virtual').sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).forEach(a=>{
    const mi=a.near_home?0:haversineMi(at,[a.lat,a.lng]);
    if(mi<AWAY_MI){open=null;return;}
    if(!open||gapDays(open.to,a.date)>5)out.push(open={from:a.date,to:a.date,n:0,mi:0,dist:0,sec:0,acts:[]});
    open.to=a.date;open.n++;open.mi=Math.max(open.mi,mi);open.dist+=a.dist_mi||0;open.sec+=a.mt||0;open.acts.push(a);
  });
  return out.map(t=>({...t,days:daysBetween(t.from,t.to)})).sort((a,b)=>b.n-a.n||b.mi-a.mi);
}
/* Sunrise and sunset in minutes after midnight, UTC, good to a couple of minutes. Where the
 * sun does not set (or rise) the two are a whole day apart (or together). */
function sunTimes(iso,lat,lng){
  const rad=Math.PI/180,n=(Date.parse(iso+'T12:00:00Z')-Date.UTC(2000,0,1,12))/864e5,L=(280.46+.9856474*n)%360,G=(357.528+.9856003*n)*rad;
  const l=(L+1.915*Math.sin(G)+.02*Math.sin(2*G))*rad,e=23.439*rad,dec=Math.asin(Math.sin(e)*Math.sin(l)),ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/rad;
  const eq=((L-ra+180)%360+360)%360-180,c=(Math.sin(-.833*rad)-Math.sin(lat*rad)*Math.sin(dec))/(Math.cos(lat*rad)*Math.cos(dec));
  const half=Math.acos(Math.max(-1,Math.min(1,c)))/rad*4,noon=720-4*lng-4*eq;
  return[noon-half,noon+half];
}
// How far a place's clocks are ahead of UTC, in minutes, at noon on a day.
const _clocks={};
function clockAhead(iso,tz){
  const f=_clocks[tz]||(_clocks[tz]=new Intl.DateTimeFormat('en-GB',{timeZone:tz||undefined,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  const t=Date.parse(iso+'T12:00:00Z'),p=Object.fromEntries(f.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  return Math.round((Date.UTC(+p.year,p.month-1,+p.day,+p.hour,+p.minute)-t)/60000);
}
/* When each outing was, against the sun at home. The clocks are Britain's when home is there,
 * whatever the phone says, or a review opened on holiday would move the dawn. Only outings
 * within reach of home are held against it: a walk on the other side of the world had a sun of
 * its own, and one on the turbo had none. */
function reviewDaylight(mine,all,span){
  const at=reviewHome(all),timed=mine.filter(a=>/^\d\d:\d\d/.test(a.time||''));if(!at||timed.length<20)return null;
  const tz=at[0]>49.8&&at[0]<61&&at[1]>-8.3&&at[1]<1.8?'Europe/London':undefined,sun=[];
  for(let i=0;i<span.len;i++){const d=dayOn(span.from,i),o=clockAhead(d,tz);sun.push(sunTimes(d,...at).map(m=>m+o));}
  let n=0,began=0,dark=0;const up=new Set(),down=new Set();
  const bars=timed.map(a=>{
    const i=gapDays(span.from,a.date),t=+a.time.slice(0,2)*60+ +a.time.slice(3,5),e=t+Math.max(1,(a.mt||0)/60),g=typeGroup(a.type),[r,s]=sun[i]||[0,1440];
    if(g!=='Virtual'&&(a.near_home||a.lat&&a.lng&&haversineMi(at,[a.lat,a.lng])<AWAY_MI)){n++;if(t<r||t>s)began++;const end=t+Math.max(a.et||0,a.mt||0)/60;if(t<=r&&end>=r)up.add(a.date);if(t<=s&&end>=s)down.add(a.date);dark+=e-t-Math.max(0,Math.min(e,s)-Math.max(t,r));}
    return{i,t,e:Math.min(1440,e),g};});
  return{sun,bars,n,began,dark:Math.round(dark),rises:up.size,sets:down.size};
}
/* The emoji in the titles, most used first: a year in the words its owner chose. Counted once
 * an outing, and as whole characters, so a groom is not also a man and a skin tone. */
function reviewEmoji(acts){
  const seg=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('en',{granularity:'grapheme'}):null,got={};
  (acts||[]).forEach(a=>{const s=a.name||'',all=seg?[...seg.segment(s)].map(x=>x.segment):s.match(/\p{Extended_Pictographic}\ufe0f?/gu)||[];
    new Set(all.filter(x=>/\p{Extended_Pictographic}/u.test(x))).forEach(e=>{const o=got[e]=got[e]||{e,n:0,from:a.date};o.n++;if(a.date<o.from)o.from=a.date;});});
  return Object.values(got).sort((a,b)=>b.n-a.n||a.from.localeCompare(b.from));
}
/* How the miles built up, day by day, in this stretch and in the same days of every other
 * year. An unfinished one stops at today; the rest go on, so where they went can be seen. */
function reviewRace(all,spans,label,through){
  const rows=spans.map(w=>{const len=daysBetween(w.from,w.to),day=new Array(len).fill(0);all.forEach(a=>{if(a.date>=w.from&&a.date<=w.to)day[gapDays(w.from,a.date)]+=a.dist_mi||0;});
    let s=0;const at=day.map(v=>s+=v);return{y:w.y,at,mi:s};}).filter(o=>o.mi>0);
  const me=rows.find(o=>o.y===label);if(!me||rows.length<3)return null;
  const now=o=>o.at[Math.min(through,o.at.length)-1]||0;
  me.at=me.at.slice(0,through);
  return{rows,place:1+rows.filter(o=>o!==me&&now(o)>now(me)).length,n:rows.length};
}
/* Each so many miles of a lifetime and how long it took, in the units of the page. The step is
 * whatever leaves between five and a dozen of them. */
function reviewMilestones(all,u){
  const k=u==='km'?1.60934:1,acts=all.filter(a=>a.dist_mi>0).slice().sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))),sum=acts.reduce((s,a)=>s+a.dist_mi,0)*k;
  const step=[100,250,500,1000,2500,5000,10000,25000,50000].find(s=>sum/s<13);if(!step||sum/step<4)return null;
  const rows=[];let s=0,from=acts[0].date;
  acts.forEach(a=>{s+=a.dist_mi*k;while(s>=step*(rows.length+1)){rows.push({goal:step*(rows.length+1),from,to:a.date,days:Math.max(1,gapDays(from,a.date)),act:a});from=a.date;}});
  return{step,rows,over:s-step*rows.length};
}
// The last round thousand of a lifetime's miles to go by in a stretch: every 5,000, or 1,000 early on.
function reviewPassed(all,span,u){
  const k=u==='km'?1.60934:1;let s=0,got=null;
  all.slice().sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).forEach(a=>{
    const was=s;s+=(a.dist_mi||0)*k;if(a.date<span.from||a.date>span.to)return;
    const step=s>=10000?5000:1000,v=Math.floor(s/step)*step;if(v>was&&v>0)got={goal:v,act:a};});
  return got;
}
// Garmin's year: health data, so the card built on it is never offered as a picture.
function reviewBody(days,span){
  const list=Object.entries(days||{}).filter(([d])=>!span||d>=span.from&&d<=span.to).sort((a,b)=>a[0]<b[0]?-1:1).map(([d,v])=>({d,...v}));
  const enough=span&&span.len<45?20:30;
  if(list.length<enough)return null;
  const mean=(xs)=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
  const steps=list.filter(v=>v.steps>0),slept=list.filter(v=>v.sleepSec>0),rhr=list.filter(v=>v.rhr>0);
  const top=steps.reduce((b,v)=>!b||v.steps>b.steps?v:b,null);
  return{steps:steps.reduce((s,v)=>s+v.steps,0),stepDays:steps.length,topSteps:top?{d:top.d,n:top.steps}:null,
    sleep:slept.length>=enough?mean(slept.map(v=>v.sleepSec)):null,nights:slept.length,
    rhrFrom:rhr.length>=60?mean(rhr.slice(0,30).map(v=>v.rhr)):null,rhrTo:rhr.length>=60?mean(rhr.slice(-30).map(v=>v.rhr)):null};
}
/* One line for the year, and it has to be true. A sport counts as the story when it beat
 * its own best year by a quarter; then the year as a whole; then what changed. */
/* A window can only be called the biggest yet if no stretch as long, ending on any day
 * before it, held more: comparing it with the same days of other years would not show that. */
function reviewHeadlineRoll(r,all){
  const what=r.year==='12m'?'twelve months':`${r.len} days`,by={};
  all.forEach(a=>{if(a.date<=r.to)by[a.date]=(by[a.date]||0)+(a.mt||0);});
  const first=Object.keys(by).sort()[0],n=daysBetween(first,r.to),day=new Array(n).fill(0);
  Object.entries(by).forEach(([d,v])=>{day[daysBetween(first,d)-1]+=v;});
  let sum=0,most=0;for(let i=0;i<n-1;i++){sum+=day[i];if(i>=r.len)sum-=day[i-r.len];most=Math.max(most,sum);}
  if(n>r.len*2&&r.sec>most)return `Your biggest ${what} yet`;
  const got=(r.firsts||[]).map(f=>f.label.replace('First ','')).find(l=>['marathon','100-mile ride','100 km ride'].includes(l));
  if(got)return `Your first ${got==='100-mile ride'?'hundred miles':got==='100 km ride'?'hundred kilometres':got}`;
  const mar=r.pbs.find(b=>b.k==='pr_mar');
  if(mar)return `The ${Math.floor(mar.now/3600)}:${String(Math.floor(mar.now%3600/60)).padStart(2,'0')} marathon`;
  if(r.pbs.length>=2)return `${['','','Two','Three','Four','Five','Six'][Math.min(6,r.pbs.length)]} personal bests`;
  const x=r.prev&&r.prev.sec>0?r.sec/r.prev.sec:0,then=r.year==='12m'?'the twelve before':'the same days last year';
  if(x>=2)return `More than twice ${then}`;
  if(x>=1.2)return `${Math.round((x-1)*100)}% more than ${then}`;
  if(r.activeDays===r.through)return 'Not a day missed';
  if(x&&x<=.8)return `Quieter than ${then}`;
  if(r.activeDays/r.through>=.85)return 'Hardly a day missed';
  return x?`Much like ${then}`:`The last ${what}`;
}
function reviewHeadline(r,all){
  if(r.roll)return reviewHeadlineRoll(r,all);
  const word={Ride:'riding',Virtual:'riding indoors',Run:'running',Walk:'walking',Swim:'swimming'};
  const sums={};
  all.forEach(a=>{const g=typeGroup(a.type),k=a.date.slice(0,4);if(!word[g])return;(sums[g]=sums[g]||{})[k]=(sums[g][k]||0)+(a.mt||0);});
  const jumps=r.sports.filter(s=>word[s.g]&&s.n>=20).map(s=>{
    const old=Math.max(0,...Object.entries(sums[s.g]||{}).filter(([k])=>k!==r.year).map(([,v])=>v));
    return{g:s.g,x:old>3600*5?s.sec/old:0};
  }).filter(j=>j.x>=1.25).sort((a,b)=>b.x-a.x);
  if(r.rank.n<2||r.year===r.years[r.years.length-1].y)return 'Where it started';
  if(jumps.length)return `Your biggest year of ${word[jumps[0].g]} yet`;
  if(r.rank.sec===1&&r.rank.n>=3)return 'Your biggest year yet';
  // Once in a lifetime beats a good year, and a good marathon beats a list of bests.
  const first=(r.firsts||[]).map(f=>f.label.replace('First ','')).find(l=>['marathon','100-mile ride','100 km ride'].includes(l));
  if(first)return `The year of your first ${first==='100-mile ride'?'hundred miles':first==='100 km ride'?'hundred kilometres':first}`;
  const mar=r.pbs.find(b=>b.k==='pr_mar');
  if(mar)return `The year of the ${Math.floor(mar.now/3600)}:${String(Math.floor(mar.now%3600/60)).padStart(2,'0')} marathon`;
  if(r.pbs.length>=3)return 'The year of personal bests';
  if(r.activeDays===r.through&&r.through>=60){
    if(r.partial)return 'Not a day missed';
    // The second whole year in a row has to say something the first did not.
    const days={};all.forEach(a=>{const k=a.date.slice(0,4);(days[k]=days[k]||new Set()).add(a.date);});
    let run=1;while(days[+r.year-run]&&days[+r.year-run].size===daysInYear(String(+r.year-run)))run++;
    return run>1?`${['','','A second','A third','A fourth','A fifth','A sixth','A seventh','An eighth','A ninth','A tenth'][run]||'Another'} year without a day missed`:'The year you never missed a day';
  }
  if(r.activeDays/r.through>=.85)return 'The year you hardly missed a day';
  const grew=r.prev&&r.prev.sec>0?r.sec/r.prev.sec:1;
  if(grew>=2)return `More than ${['','','twice','three times','four times','five times'][Math.min(5,Math.floor(grew))]} the year before`;
  if(grew>=1.2)return 'A bigger year than the last';
  if(grew<=.6)return 'A quieter year than the last';
  if(r.rank.n>=4&&r.rank.sec<=3)return `One of your three biggest years`;
  return 'The year you kept going';
}
/* What is still there to be had before the 31st: the next round number in each total,
 * kept only if the last 28 days' pace gets there, with a little stretch. */
function reviewReach(r,mine,today,u){
  if(!r.daysLeft)return[];
  const from=isoOf(new Date(today+'T12:00:00').getTime()-27*86400000),lately=mine.filter(a=>a.date>=from&&a.date<=today);
  const k=u==='km'?1.60934:1,e=u==='km'?.3048:1;
  const per=pick=>lately.reduce((s,a)=>s+(pick(a)||0),0)/28*r.daysLeft*1.25;
  const next=(v,steps)=>steps.map(s=>Math.floor(v/s)*s+s).sort((a,b)=>a-b);
  const rows=[
    {k:'dist',now:r.mi*k,unit:u==='km'?'km':'miles',steps:[250,500,1000],can:per(a=>a.dist_mi)*k},
    {k:'climb',now:r.ft*e,unit:u==='km'?'m climbed':'ft climbed',steps:u==='km'?[2500,5000,10000]:[10000,25000,50000],can:per(a=>a.elv)*e},
    {k:'time',now:r.sec/3600,unit:'hours',steps:[25,50,100],can:per(a=>a.mt)/3600},
    {k:'days',now:r.activeDays,unit:'active days',steps:[10,25,50],can:Math.min(r.daysLeft,per(()=>0)+new Set(lately.map(a=>a.date)).size/28*r.daysLeft*1.25)},
    {k:'count',now:r.n,unit:'activities',steps:[25,50,100],can:lately.length/28*r.daysLeft*1.25},
  ];
  // With nothing missed so far there is only one target worth having.
  const whole=r.activeDays===r.through;
  return rows.map(x=>{
    if(x.k==='days'&&whole)return{k:'days',goal:r.len,left:r.len-r.activeDays,unit:`days out of ${r.len}`,ease:-1};
    // The roundest target in range, so 5,000 beats 4,750 when both can be had.
    const goal=next(x.now,x.steps).filter(g=>g-x.now<=x.can).pop();
    return goal&&!(x.k==='days'&&goal>r.len)?{k:x.k,goal,left:Math.max(1,Math.ceil(goal-x.now)),unit:x.unit,ease:(goal-x.now)/Math.max(x.can,1e-6)}:null;
  }).filter(Boolean).sort((a,b)=>(b.ease<0)-(a.ease<0)||(b.goal%1000===0&&a.goal%1000!==0?1:a.ease-b.ease)).slice(0,3);
}
// Land's End to John o'Groats and Everest: the two yardsticks a British rider already has.
function reviewDistanceLine(mi){
  if(mi>=EQUATOR_MI)return `Around the world at the equator ${(mi/EQUATOR_MI).toFixed(1)} times`;
  const x=mi/LEJOG_MI;
  if(x>=1.95)return `Land’s End to John o’Groats, ${x.toFixed(1)} times over`;
  if(x>=1)return 'More than Land’s End to John o’Groats';
  return `${Math.max(1,Math.round(x*100))}% of the way from Land’s End to John o’Groats`;
}
function reviewClimbLine(ft){
  const x=ft/EVEREST_FT;
  if(x>=1.95)return `Everest from sea level, ${x.toFixed(1)} times`;
  if(x>=1)return 'Higher than Everest from sea level';
  return `${Math.max(1,Math.round(x*100))}% of the way up Everest from sea level`;
}
/* When to bring it up. From 15 December the year is nearly written; through January the
 * finished one is waiting. `seen` holds the last year each was dealt with, so either is
 * offered until it is played or put away, and never twice. */
/* ── ONE FILE FOR MANY ──
 * A zip with nothing compressed, because a PNG already is. Written by hand rather than with
 * a library: it is three small records, and the format has not changed since 1989.
 * `files` is [{name,data}] with data a Uint8Array; names may hold folders and any script.
 * Returns the pieces, for a Blob to join. */
let _crcTable=null;
function crc32(u8){
  if(!_crcTable){_crcTable=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;_crcTable[n]=c>>>0;}}
  let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=_crcTable[(c^u8[i])&255]^(c>>>8);
  return(c^0xFFFFFFFF)>>>0;
}
function zipParts(files,when){
  const d=when||new Date(),time=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,date=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate();
  const out=[],index=[];let at=0,indexed=0;
  const put=(list,size,fields)=>{const v=new DataView(new ArrayBuffer(size));let o=0;fields.forEach(([n,x])=>{n===4?v.setUint32(o,x,true):v.setUint16(o,x,true);o+=n;});list.push(new Uint8Array(v.buffer));};
  files.forEach(f=>{
    const name=new TextEncoder().encode(f.name),n=f.data.length,crc=crc32(f.data);
    // 0x0800 says the name is UTF-8; method 0 is stored.
    const same=[[2,0x0800],[2,0],[2,time],[2,date],[4,crc],[4,n],[4,n],[2,name.length],[2,0]];
    put(out,30,[[4,0x04034b50],[2,20],...same]);out.push(name,f.data);
    put(index,46,[[4,0x02014b50],[2,20],[2,20],...same,[2,0],[2,0],[2,0],[4,0],[4,at]]);index.push(name);
    at+=30+name.length+n;indexed+=46+name.length;
  });
  put(index,22,[[4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,indexed],[4,at],[2,0]]);
  return out.concat(index);
}
/* An MP4 round frames an encoder has already squeezed (H.264): one track, no sound, with the
 * index first so it plays before it has all arrived. `at` is where a frame is shown; they are
 * stored in the order they came, and an encoder may send a later one first. */
function mp4Parts(frames,o){
  const u8=v=>[v&255],u16=v=>[v>>>8&255,v&255],u32=v=>[v>>>24&255,v>>>16&255,v>>>8&255,v&255],s4=s=>[...s].map(c=>c.charCodeAt(0)),zero=n=>new Array(n).fill(0);
  const box=(name,...parts)=>{const b=parts.flat();return[...u32(b.length+8),...s4(name),...b];},full=(name,v,flags,...parts)=>box(name,[v,...u32(flags).slice(1)],...parts);
  const n=frames.length,tick=512,scale=o.fps*tick,long=n*tick,unity=[1,0,0,0,1,0,0,0,0x4000].flatMap((v,i)=>u32(i===8?0x40000000:v?0x10000:0));
  const off=frames.map((f,i)=>f.at-i),late=Math.max(0,-Math.min(...off)),mixed=off.some(v=>v);
  const cs=o.color||{},P={bt709:1,bt470bg:5,smpte170m:6,bt2020:9,smpte432:12},T={bt709:1,smpte170m:6,linear:8,'iec61966-2-1':13},M={rgb:0,bt709:1,bt470bg:5,smpte170m:6,'bt2020-ncl':9};
  const colr=P[cs.primaries]&&T[cs.transfer]&&M[cs.matrix]!=null?box('colr',s4('nclx'),u16(P[cs.primaries]),u16(T[cs.transfer]),u16(M[cs.matrix]),u8(cs.fullRange?128:0)):[];
  const avc1=box('avc1',zero(6),u16(1),zero(16),u16(o.w),u16(o.h),u32(0x480000),u32(0x480000),u32(0),u16(1),zero(32),u16(24),u16(65535),box('avcC',[...o.avcC]),colr);
  const keys=[];frames.forEach((f,i)=>{if(f.key)keys.push(i+1);});
  const moov=at=>box('moov',
    full('mvhd',0,0,u32(0),u32(0),u32(scale),u32(long),u32(0x10000),u16(0x100),zero(10),unity,zero(24),u32(2)),
    box('trak',
      full('tkhd',0,3,u32(0),u32(0),u32(1),u32(0),u32(long),zero(8),u16(0),u16(0),u16(0),u16(0),unity,u32(o.w*65536),u32(o.h*65536)),
      late?box('edts',full('elst',0,0,u32(1),u32(long),u32(late*tick),u32(0x10000))):[],
      box('mdia',
        full('mdhd',0,0,u32(0),u32(0),u32(scale),u32(long),u16(0x55c4),u16(0)),
        full('hdlr',0,0,u32(0),s4('vide'),zero(12),s4('Video'),[0]),
        box('minf',full('vmhd',0,1,zero(8)),box('dinf',full('dref',0,0,u32(1),full('url ',0,1))),
          box('stbl',
            full('stsd',0,0,u32(1),avc1),
            full('stts',0,0,u32(1),u32(n),u32(tick)),
            mixed?full('ctts',0,0,u32(n),off.flatMap(v=>[...u32(1),...u32((v+late)*tick)])):[],
            full('stss',0,0,u32(keys.length),keys.flatMap(u32)),
            full('stsc',0,0,u32(1),u32(1),u32(n),u32(1)),
            full('stsz',0,0,u32(0),u32(n),frames.flatMap(f=>u32(f.data.length))),
            full('stco',0,0,u32(1),u32(at)))))));
  const ftyp=box('ftyp',s4('isom'),u32(512),s4('isomiso2avc1mp41')),size=frames.reduce((s,f)=>s+f.data.length,0);
  const head=ftyp.length+moov(0).length+8;
  return[new Uint8Array([...ftyp,...moov(head),...u32(size+8),...s4('mdat')]),...frames.map(f=>f.data)];
}
function reviewPrompt(today,seen){
  const y=+today.slice(0,4),md=today.slice(5);seen=seen||{};
  if(md>='12-15')return +seen.soon>=y?null:{kind:'soon',year:String(y)};
  if(md<='01-31')return +seen.ready>=y-1?null:{kind:'ready',year:String(y-1)};
  return null;
}

/* ── THE LOG'S FILTERS ──
 * Limits are kept in miles, feet, mph and seconds, and compared as the table prints them, so
 * "up to 10 km" keeps a run the table calls 10.0. An activity without a reading is not under
 * any limit on it; no climbing at all is a reading. */
const LOG_RANGES=[
  {k:'dist',name:'Distance',of:a=>a.dist_mi||null,per:()=>unit==='km'?1.60934:1,unit:()=>unit,dp:1},
  {k:'time',name:'Time taken',of:a=>a.mt||null,per:()=>1/60,unit:()=>'minutes',dp:0,down:true},
  {k:'elv',name:'Climbing',of:a=>a.elv,per:()=>unit==='km'?.3048:1,unit:()=>unit==='km'?'m':'ft',dp:0},
  {k:'speed',name:'Average speed',of:a=>a.speed_mph||null,per:()=>unit==='km'?1.60934:1,unit:()=>unit==='km'?'km/h':'mph',dp:1},
  {k:'hr',name:'Average heart rate',of:a=>a.hr||null,per:()=>1,unit:()=>'bpm',dp:0},
];
const LOG_SPORTS={Ride:'Rides',Virtual:'Indoor rides',Run:'Runs',Walk:'Walks',Swim:'Swims',Other:'Other'};
const LOG_ONLY={race:['Races',isRace],commute:['Commutes',a=>!!a.commute],group:['With others',a=>a.athletes>1],bare:['No route recorded',a=>!a.has_map]};
const LOG_DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const logFresh=()=>({sports:[],from:'',to:'',days:[],start:['',''],gear:'',only:[],r:{}});
const logShown=(v,per)=>+(v*per).toFixed(3);
function logMatches(a,f){
  if(f.sports.length&&!f.sports.includes(LOG_SPORTS[typeGroup(a.type)]?typeGroup(a.type):'Other'))return false;
  if(f.from&&a.date<f.from||f.to&&a.date>f.to)return false;
  if(f.gear&&a.gear!==f.gear)return false;
  if(f.days.length&&!f.days.includes((new Date(a.date.slice(0,10)+'T12:00:00Z').getUTCDay()+6)%7))return false;
  if(!f.only.every(k=>LOG_ONLY[k][1](a)))return false;
  const [s,e]=f.start;
  if(s||e){const t=a.time;if(!t)return false;
    // Ten at night to five in the morning goes round midnight.
    if(s&&e&&s>e?t<s&&t>e:s&&t<s||e&&t>e)return false;}
  return LOG_RANGES.every(q=>{
    const [lo,hi]=f.r[q.k]||[];if(lo==null&&hi==null)return true;
    const raw=q.of(a);if(raw==null)return false;
    const p=q.per(),v=q.down?Math.floor(raw*p):+(raw*p).toFixed(q.dp);
    return(lo==null||v>=logShown(lo,p))&&(hi==null||v<=logShown(hi,p));});
}
// What is on, a line each, in words. The key is what taking it off clears.
function logChips(f){
  const out=[],span=(a,b,say)=>a&&b?a===b?say(a):`${say(a)} to ${say(b)}`:a?`From ${say(a)}`:`Up to ${say(b)}`;
  if(f.sports.length)out.push({k:'sports',t:f.sports.map(s=>LOG_SPORTS[s]).join(', ')});
  if(f.from||f.to)out.push({k:'dates',t:span(f.from,f.to,fmtDate)});
  LOG_RANGES.forEach(q=>{const [lo,hi]=f.r[q.k]||[];if(lo==null&&hi==null)return;
    const n=v=>(+logShown(v,q.per()).toFixed(1)).toLocaleString('en-GB'),u=q.unit(),tail=q.k==='elv'?' climbed':'';
    out.push({k:q.k,t:(lo!=null&&hi!=null?`${n(lo)} to ${n(hi)} ${u}`:lo!=null?`${n(lo)} ${u} or more`:`Up to ${n(hi)} ${u}`)+tail});});
  if(f.start[0]||f.start[1])out.push({k:'start',t:'Started '+(f.start[0]&&f.start[1]?f.start.join(' to '):f.start[0]?'after '+f.start[0]:'before '+f.start[1])});
  if(f.days.length)out.push({k:'days',t:f.days.slice().sort().map(d=>LOG_DAYS[d]).join(', ')});
  if(f.gear)out.push({k:'gear',t:f.gear});
  f.only.forEach(k=>out.push({k:'only:'+k,t:LOG_ONLY[k][0]}));
  return out;
}
function logDrop(f,k){
  if(k==='sports'||k==='days')f[k]=[];else if(k==='dates')f.from=f.to='';else if(k==='start')f.start=['',''];
  else if(k==='gear')f.gear='';else if(k.startsWith('only:'))f.only=f.only.filter(x=>x!==k.slice(5));else delete f.r[k];
}

/* ── EFFORT ──
 * One number for how hard a session was: minutes, weighted by how far the average heart
 * rate sat between resting and maximum (Banister's TRIMP, men's weighting). Strava's own
 * score was used until its scale fell to about a third on 26 May 2026 and took every
 * comparison across that date with it. This one is worked out the same way for the whole
 * history. No heart rate, no effort: nothing is guessed.
 */
const EFFORT_REST=50,EFFORT_MAX=190;
function effortOf(a,max){
  const hr=a&&a.hr,top=max>EFFORT_REST+60?max:EFFORT_MAX;
  if(!(hr>EFFORT_REST)||!(a.mt>0))return 0;
  const h=Math.min(1,(hr-EFFORT_REST)/(top-EFFORT_REST));
  return a.mt/60*h*.64*Math.exp(1.92*h);
}

/* ── LEAST SQUARES ──
 * Coefficients for y on the columns of X, plus the inverse the errors are built from.
 * Null when the columns cannot be told apart.
 */
function leastSquares(X,y){
  const n=X.length,p=n?X[0].length:0;if(n<=p)return null;
  const A=Array.from({length:p},(_,i)=>Array.from({length:2*p},(_,j)=>j===p+i?1:0)),c=new Array(p).fill(0);
  for(let r=0;r<n;r++)for(let i=0;i<p;i++){c[i]+=X[r][i]*y[r];for(let j=0;j<p;j++)A[i][j]+=X[r][i]*X[r][j];}
  for(let i=0;i<p;i++){
    let m=i;for(let r=i+1;r<p;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;
    if(Math.abs(A[m][i])<1e-9)return null;
    [A[i],A[m]]=[A[m],A[i]];
    const d=A[i][i];for(let j=0;j<2*p;j++)A[i][j]/=d;
    for(let r=0;r<p;r++)if(r!==i){const f=A[r][i];if(f)for(let j=0;j<2*p;j++)A[r][j]-=f*A[i][j];}
  }
  const inv=A.map(r=>r.slice(p)),b=inv.map(r=>r.reduce((s,v,j)=>s+v*c[j],0));
  const res=y.map((v,r)=>v-X[r].reduce((s,x,j)=>s+x*b[j],0));
  return{b,inv,res};
}
// The error on coefficient k when activities in the same month are not independent.
function clusteredSe(X,fit,groups,k){
  const sums={};
  X.forEach((row,r)=>{let w=0;for(let j=0;j<row.length;j++)w+=fit.inv[k][j]*row[j];sums[groups[r]]=(sums[groups[r]]||0)+w*fit.res[r];});
  const g=Object.values(sums);if(g.length<2)return Infinity;
  return Math.sqrt(g.reduce((s,v)=>s+v*v,0)*g.length/(g.length-1));
}
const medianOf=xs=>{if(!xs.length)return null;const s=[...xs].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};

/* ── PACE AT THE SAME HEART RATE ──
 * What each half year's runs come to with heart rate, climbing and distance held level.
 * Pace alone reads easy running as decline, and speed per heartbeat reads it as fitness;
 * holding the heart rate still is what separates the two. Quarters when the period is too
 * short for halves. For indoor rides the same sum is done on watts.
 */
const steadyRuns=acts=>(acts||[]).filter(a=>typeGroup(a.type)==='Run'&&a.hr>90&&a.hr<200&&a.dist_mi>=2&&a.mt/60/a.dist_mi>5&&a.mt/60/a.dist_mi<14);
const steadyRides=acts=>(acts||[]).filter(a=>typeGroup(a.type)==='Virtual'&&a.hr>80&&a.hr<200&&a.pwr>0&&a.mt>1200);
const mPerMin=a=>a.dist_mi*1609.344/(a.mt/60);
// Fixed, so the figure means the same thing whatever year is on screen.
const STEADY_BPM=145,STEADY_BPM_POWER=135;
function sameHeartRate(acts,kind,byYear){
  const power=kind==='power',use=power?steadyRides(acts):steadyRuns(acts);
  if(use.length<24)return null;
  const months=new Set(use.map(a=>a.date.slice(0,7))).size,q=!byYear&&months<=18,least=q?6:12;
  const keyOf=a=>a.date.slice(0,4)+(byYear?'':q?'Q'+Math.ceil(+a.date.slice(5,7)/3):a.date.slice(5,7)<'07'?'H1':'H2');
  const by={};use.forEach(a=>{(by[keyOf(a)]=by[keyOf(a)]||[]).push(a);});
  const keys=Object.keys(by).filter(k=>by[k].length>=least).sort();
  if(keys.length<2)return null;
  const rows=keys.flatMap(k=>by[k].map(a=>[k,a])),ref=power?STEADY_BPM_POWER:STEADY_BPM;
  // A normal outing for this person: the figures below are what one would have been.
  const mid=f=>medianOf(rows.map(r=>f(r[1])));
  const cov=power?[a=>a.mt/3600]:[a=>(a.elv||0)/a.dist_mi,a=>a.dist_mi],at=cov.map(mid);
  const X=rows.map(([k,a])=>[...keys.map(x=>x===k?1:0),a.hr-ref,...cov.map((f,i)=>f(a)-at[i])]);
  const y=rows.map(r=>power?r[1].pwr:mPerMin(r[1])),fit=leastSquares(X,y);
  if(!fit)return null;
  const sd=Math.sqrt(fit.res.reduce((s,v)=>s+v*v,0)/fit.res.length),sec=v=>1609.344/v*60,out=power?v=>v:sec;
  return{power,ref,quarters:q,n:rows.length,rows:keys.map((k,i)=>{
    const v=fit.b[i],e=1.96*sd/Math.sqrt(by[k].length),raw=medianOf(by[k].map(a=>power?a.pwr:mPerMin(a)));
    // lo and hi are the slower and faster (or weaker and stronger) ends of what the runs allow.
    return{key:k,n:by[k].length,v:out(v),lo:out(v-e),hi:out(v+e),raw:out(raw),hr:by[k].reduce((s,a)=>s+a.hr,0)/by[k].length};})};
}

/* ── DOES RIDING HELP THE RUNNING ──
 * Run speed at the same heart rate against the weekly hours ridden over the six weeks
 * before, with running load, climbing, distance, season and year held level. `after` is the
 * same sum on the six weeks that follow a run. Riding that has not happened yet cannot
 * have helped, so whatever shows up there is only the sort of time it was.
 */
const LINK_DAYS=42;
function rideRunLink(acts){
  const runs=steadyRuns(acts);if(runs.length<150)return null;
  const day=d=>Math.round(Date.parse(d+'T12:00:00Z')/86400000),ride={},run={};
  acts.forEach(a=>{const g=typeGroup(a.type),to=g==='Run'?run:g==='Ride'||g==='Virtual'?ride:null;if(to){const d=day(a.date);to[d]=(to[d]||0)+(a.mt||0)/3600;}});
  const week=(h,d,s)=>{let t=0;for(let i=1;i<=LINK_DAYS;i++)t+=h[d+s*i]||0;return t/(LINK_DAYS/7);};
  const last=Math.max(...acts.map(a=>day(a.date)));
  const ref=STEADY_BPM;
  const work=(use,cols)=>{
    const years=[...new Set(use.map(a=>a.date.slice(0,4)))].sort().slice(1);
    const X=use.map(a=>{const d=day(a.date),t=2*Math.PI*dayOfYear(a.date)/365;
      return[1,...cols.map(f=>f(d)),a.hr-ref,a.elv/a.dist_mi,a.dist_mi,Math.sin(t),Math.cos(t),...years.map(y=>a.date.slice(0,4)===y?1:0)];});
    const y=use.map(mPerMin),fit=leastSquares(X,y);if(!fit)return null;
    const months=use.map(a=>a.date.slice(0,7)),mean=y.reduce((s,v)=>s+v,0)/y.length;
    // Seconds a mile quicker for each extra weekly hour, at this person's usual speed.
    const per=k=>{const s=1609.344*60/(mean*mean),e=1.96*clusteredSe(X,fit,months,k);return{sec:fit.b[k]*s,lo:(fit.b[k]-e)*s,hi:(fit.b[k]+e)*s};};
    return{X,y,fit,mean,per};
  };
  const rideB=d=>week(ride,d,-1),runB=d=>week(run,d,-1),main=work(runs,[rideB,runB]);
  if(!main)return null;
  const before=runs.filter(a=>day(a.date)<=last-LINK_DAYS),ahead=before.length>=150?work(before,[d=>week(ride,d,1),rideB,runB]):null;
  const meanX=main.X.reduce((s,r)=>s+r[1],0)/main.X.length;
  const points=runs.map((a,i)=>({id:a.id,x:main.X[i][1],y:1609.344*60/(main.mean+main.fit.b[1]*(main.X[i][1]-meanX)+main.fit.res[i])}));
  const sorted=[...points].sort((a,b)=>a.x-b.x),bins=[];
  for(let i=0;i<5;i++){const p=sorted.slice(Math.round(i*sorted.length/5),Math.round((i+1)*sorted.length/5));
    bins.push({x:medianOf(p.map(q=>q.x)),y:medianOf(p.map(q=>q.y)),n:p.length});}
  return{n:runs.length,ref,ride:main.per(1),run:main.per(2),after:ahead?ahead.per(1):null,points,bins};
}

/* ── HOW LONG A PAIR LASTS ──
 * The middle of what this person's own retired pairs did, to the nearest ten miles. Under
 * three pairs is an anecdote, so the general figure stands until then.
 */
const SHOE_LIFE_MI=750,SHOE_MIN_MI=150;
function shoeLimit(retired){
  const d=(retired||[]).filter(v=>v>=SHOE_MIN_MI).sort((a,b)=>a-b);
  return d.length<3?{mi:SHOE_LIFE_MI,n:d.length,own:false}:{mi:Math.round(medianOf(d)/10)*10,n:d.length,own:true,lo:d[0],hi:d[d.length-1]};
}

/* ── REGULAR ROUTES ──
 * Outings gathered by the ground they covered. Each is reduced to the 120-metre squares it
 * passed through; two are the same route when over 60% of the squares either one touched
 * are shared and the distances agree within 8%. Direction does not matter. Most repeated
 * first. Each route keeps the squares of its first outing, so it cannot drift.
 */
function routeCells(a){
  const out=new Set(),segs=a.polylines||(a.polyline?[a.polyline]:[]);
  segs.forEach(seg=>{let pts;try{pts=typeof seg==='string'?decodePolylinePts(seg):seg;}catch(e){return;}
    for(let i=1;i<(pts||[]).length;i++){
      const[a1,b1]=pts[i-1],[a2,b2]=pts[i],k=Math.max(1,Math.floor(Math.hypot((a2-a1)*111,(b2-b1)*70)/.06));
      if(k>400)continue;               // miles with no point between them were not travelled
      for(let j=0;j<=k;j++)out.add(Math.round((a1+(a2-a1)*j/k)*925)*1e6+Math.round((b1+(b2-b1)*j/k)*583.3));
    }});
  return out;
}
function regularRoutes(acts,opts){
  const {min=5,least=2}=opts||{},groups=[];let total=0;
  (acts||[]).filter(a=>a.dist_mi>=least&&a.mt>0).forEach(a=>{
    const c=routeCells(a);if(c.size<6)return;
    total++;let best=null,top=.6;
    for(const g of groups){
      if(Math.abs(g.dist-a.dist_mi)/g.dist>.08)continue;
      const small=Math.min(g.cells.size,c.size),big=Math.max(g.cells.size,c.size);
      if(small/big<=top)continue;
      let both=0;const[s,l]=c.size<g.cells.size?[c,g.cells]:[g.cells,c];s.forEach(v=>{if(l.has(v))both++;});
      const j=both/(c.size+g.cells.size-both);if(j>top){top=j;best=g;}
    }
    if(best)best.acts.push(a);else groups.push({cells:c,dist:a.dist_mi,acts:[a]});
  });
  const routes=groups.filter(g=>g.acts.length>=min).sort((a,b)=>b.acts.length-a.acts.length)
    .map(g=>({n:g.acts.length,dist:medianOf(g.acts.map(a=>a.dist_mi)),acts:g.acts,shape:g.acts[g.acts.length-1]}));
  return{routes,total,covered:routes.reduce((s,r)=>s+r.n,0)};
}

/* ── WHAT GARMIN AND STRAVA SAY TOGETHER ──
 * Everything below takes Strava's activities, `byAct` (Strava id to Garmin record, from
 * garminMatch) and, where it needs one, the highest heart rate the zones hang from.
 */
function dayOn(iso,n){const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
// Days from one to the other: 0 for the same day (daysBetween counts both ends).
const gapDays=(a,b)=>daysBetween(a,b)-1;
const isFootRun=a=>typeGroup(a.type)==='Run';
const isCycling=a=>{const g=typeGroup(a.type);return g==='Ride'||g==='Virtual';};

/* Garmin works its load out on the watch, so a ride that never went through one (most of
 * Zwift) has none and the week looks lighter than it was. The same person's effort (time and
 * heart rate) is known for both kinds, so the ratio of load to effort on the activities that
 * have both turns one into the other. By sport, because the two do not scale alike; `miss` is
 * how far out the estimate typically is on activities where the answer is known. */
const LOAD_LEAST=20;
function loadModel(acts,byAct,max){
  const by={},all=[];
  (acts||[]).forEach(a=>{const g=byAct&&byAct[String(a.id)],e=effortOf(a,max);
    if(g&&g.load>0&&e>0){const k=typeGroup(a.type),r=g.load/e;(by[k]=by[k]||[]).push(r);all.push(r);}});
  if(all.length<LOAD_LEAST)return null;
  const rate={},enough=k=>by[k]&&by[k].length>=LOAD_LEAST;
  const of=k=>rate[k]||(rate[k]=medianOf(enough(k)?by[k]:k==='Virtual'&&enough('Ride')?by.Ride:all));
  const off=Object.keys(by).flatMap(k=>by[k].map(r=>Math.abs(of(k)/r-1)));
  return{n:all.length,of,miss:medianOf(off)};
}
/* Load a day: what Garmin counted, and what it would have for the rest. An activity is left
 * alone when Garmin holds load for something under way at the same time, whatever the two
 * services call it, so nothing is counted twice. */
function loadDays(acts,byAct,garminActs,max){
  const model=loadModel(acts,byAct,max),out={},busy={};
  const at=(d,t)=>Date.parse(d+'T'+(t||'12:00').slice(0,5)+':00Z')/60000;
  Object.values(garminActs||{}).forEach(g=>{
    if(!g||!(g.load>0)||!g.start)return;const d=g.start.slice(0,10),s=at(d,g.start.slice(11,16));
    (out[d]=out[d]||{known:0,est:0}).known+=g.load;(busy[d]=busy[d]||[]).push([s,s+(g.dur||0)/60]);
  });
  let missed=0;
  if(model)(acts||[]).forEach(a=>{
    const g=byAct&&byAct[String(a.id)];if(g&&g.load>0)return;
    const e=effortOf(a,max);if(!e)return;
    const s=at(a.date,a.time),f=s+a.mt/60;
    if((busy[a.date]||[]).some(([x,y])=>Math.min(f,y)-Math.max(s,x)>.5*Math.min(f-s,y-x)))return;
    (out[a.date]=out[a.date]||{known:0,est:0}).est+=e*model.of(typeGroup(a.type));missed++;
  });
  return{days:out,model,missed};
}

/* ── WORTH A LOOK ──
 * What the data check lists. Each item has a key, so one you have said is right stays gone.
 */
const RACE_WORDS=/\b(marathon|triathlon|duathlon|aquathlon|race|parkrun|time trial|ultra|ironman|fun run|championships?)\b/i;
const RACE_NOT=/\b(training|recce|recovery|before|after|watch\w*|prep|warm|cool|shakeout|support\w*|spectat\w*|practice|pace)\b/i;
// Strava can only mark runs and rides as races, so a swim is never suggested.
function likelyRaces(acts){
  return(acts||[]).filter(a=>/^(Run|TrailRun|Ride)$/.test(a.type)&&!isRace(a)&&RACE_WORDS.test(a.name||'')&&!RACE_NOT.test(a.name||''));
}
/* The same outing saved twice: started within two minutes of each other and running
 * together for most of the shorter one. A walk to the pool overlaps the swim too, but
 * starts half an hour before it. */
function savedTwice(acts){
  const by={},out=[],min=a=>+a.time.slice(0,2)*60+ +a.time.slice(3,5);
  (acts||[]).forEach(a=>{if(a.time&&a.mt>0)(by[a.date]=by[a.date]||[]).push(a);});
  Object.values(by).forEach(l=>{
    for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){
      const[x,y]=min(l[i])<=min(l[j])?[l[i],l[j]]:[l[j],l[i]],gap=min(y)-min(x);if(gap>2)continue;
      const long=a=>(a.et||a.mt)/60,both=Math.min(min(x)+long(x),min(y)+long(y))-min(y);
      if(both>.5*Math.min(long(x),long(y)))out.push([x,y]);
    }});
  return out;
}
// Miles an hour no average gets to: the watch left running in the car, or the wrong sport.
const SPEED_MOST={Walk:5.5,Run:13,Ride:35,Virtual:35};
function tooQuick(acts){
  return(acts||[]).filter(a=>{const m=SPEED_MOST[typeGroup(a.type)];return m&&a.dist_mi>=.5&&a.mt>120&&a.dist_mi/(a.mt/3600)>m;});
}
/* Garmin's lactate threshold against zone 4, the one Strava calls threshold: 80 to 90% of
 * the highest heart rate here. Said when it falls outside, or has moved by four beats in six
 * months. `lt` is monthlyLatest(). */
function thresholdCheck(lt,max){
  const last=(lt||[])[lt?lt.length-1:0];if(!last||!(max>0))return null;
  const lo=Math.round(max*.8),hi=Math.round(max*.9),half=dayOn(last.month+'-01',-182).slice(0,7);
  const then=[...lt].reverse().find(x=>x.month<=half)||null,moved=then?last.value-then.value:0;
  const outside=last.value<lo||last.value>hi;
  return outside||Math.abs(moved)>=4?{value:Math.round(last.value),month:last.month,lo,hi,outside,then,moved:Math.round(moved)}:null;
}
/* What you say you have put right on Strava is kept as the moment you said so, in seconds. The
 * change takes hours to arrive (it needs a full pull), so it is taken on trust for two days;
 * if it is still wrong after that, it is asked about again. */
const FIXED_TRUST=2*86400;
const isAnswered=(v,now)=>v>1e9?now-v<FIXED_TRUST:v>0;
function dataChecks({acts,garmin,byAct,max,seen,now}){
  const at=now||Date.now()/1000,out=[],done=seen||{},add=x=>{if(!isAnswered(done[x.key],at))out.push(x);};
  const twin={};Object.entries(byAct||{}).forEach(([sid,g])=>{twin[g.start+'|'+g.type]=sid;});
  oddReadings(garmin).forEach(f=>{const sid=twin[f.start+'|'+f.type];
    add({kind:'reading',key:`odd:${f.id}:${f.k}${f.i==null?'':':'+f.i}`,date:f.start.slice(0,10),id:sid,gid:f.id,what:f.what,says:f.says,why:f.why});});
  tooQuick(acts).forEach(a=>add({kind:'speed',key:'fast:'+a.id,date:a.date,id:String(a.id),mph:a.dist_mi/(a.mt/3600)}));
  savedTwice(acts).forEach(([x,y])=>add({kind:'twice',key:`two:${x.id}:${y.id}`,date:x.date,id:String(y.id),other:String(x.id)}));
  likelyRaces(acts).forEach(a=>add({kind:'race',key:'race:'+a.id,date:a.date,id:String(a.id)}));
  const z=garmin?thresholdCheck(fitnessSeries(garmin).lt,max):null;
  if(z)add({kind:'zones',key:'zones:'+z.value,date:z.month+'-01',...z});
  return out.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
}

/* ── SHOES AND FORM ──
 * Ground contact or stride for each pair at the same pace. Raw averages mostly say which
 * shoes do the fast days: pace moves both figures far more than any shoe does.
 */
const FORM_LEAST=8;
const formRows=(acts,byAct,k)=>(acts||[]).map(a=>{
  if(!isFootRun(a)||!(a.dist_mi>=1)||!(a.mt>0))return null;
  const g=byAct[String(a.id)],v=g?runForm(g)[k]:null,s=mPerMin(a);
  return v&&s>115&&s<322?{a,v,s}:null;}).filter(Boolean);
function shoeForm(acts,byAct,k){
  const by={};formRows(acts,byAct,k).forEach(r=>{if(r.a.gear)(by[r.a.gear]=by[r.a.gear]||[]).push(r);});
  const names=Object.keys(by).filter(n=>by[n].length>=FORM_LEAST);
  if(names.length<2)return null;
  const rows=names.flatMap(n=>by[n]),at=medianOf(rows.map(r=>r.s));
  const X=rows.map(r=>[...names.map(n=>n===r.a.gear?1:0),r.s-at]),fit=leastSquares(X,rows.map(r=>r.v));
  if(!fit)return null;
  const sd=Math.sqrt(fit.res.reduce((s,v)=>s+v*v,0)/Math.max(1,rows.length-names.length-1));
  return{k,pace:1609.344/at*60,n:rows.length,rows:names.map((name,i)=>{
    const e=1.96*sd*Math.sqrt(fit.inv[i][i]);
    return{name,n:by[name].length,v:fit.b[i],lo:fit.b[i]-e,hi:fit.b[i]+e,raw:by[name].reduce((s,r)=>s+r.v,0)/by[name].length,last:by[name].reduce((m,r)=>r.a.date>m?r.a.date:m,'')};
  }).sort((a,b)=>a.v-b.v)};
}

/* ── TIRED LEGS ──
 * Runs the day after a hard ride against runs after a day with neither a run nor a ride, at
 * the same pace. Hard is the top quarter of your own days on the bike. Year is held level as
 * well, or a year with more of both would answer for the riding.
 */
const TIRED_LEAST=10;
const TIRED_ROWS=[['gct','Ground contact'],['stride','Stride'],['cad','Cadence'],['vr','Vertical ratio'],['hr','Heart rate']];
function tiredLegs(acts,byAct,max){
  const ride={},ran={};
  (acts||[]).forEach(a=>{const e=effortOf(a,max)||(a.mt||0)/60;if(isCycling(a))ride[a.date]=(ride[a.date]||0)+e;else if(isFootRun(a))ran[a.date]=1;});
  const days=Object.values(ride).sort((a,b)=>a-b);if(days.length<20)return null;
  const hard=days[Math.floor(days.length*.75)];
  const side=a=>{const y=dayOn(a.date,-1);return ride[y]>=hard?1:!ride[y]&&!ran[y]?0:null;};
  const out=TIRED_ROWS.map(([k,name])=>{
    const rows=(k==='hr'?(acts||[]).filter(a=>isFootRun(a)&&a.dist_mi>=1&&a.hr>90&&mPerMin(a)>115&&mPerMin(a)<322).map(a=>({a,v:a.hr,s:mPerMin(a)})):formRows(acts,byAct||{},k))
      .map(r=>({...r,t:side(r.a)})).filter(r=>r.t!=null);
    const n=[rows.filter(r=>!r.t).length,rows.filter(r=>r.t).length];
    if(Math.min(...n)<TIRED_LEAST)return null;
    const at=medianOf(rows.map(r=>r.s)),years=[...new Set(rows.map(r=>r.a.date.slice(0,4)))].sort().slice(1);
    const share=years.map(y=>rows.filter(r=>r.a.date.slice(0,4)===y).length/rows.length);
    const X=rows.map(r=>[1,r.t,r.s-at,...years.map((y,i)=>(r.a.date.slice(0,4)===y?1:0)-share[i])]),fit=leastSquares(X,rows.map(r=>r.v));
    if(!fit)return null;
    const e=1.96*clusteredSe(X,fit,rows.map(r=>r.a.date.slice(0,7)),1),d=fit.b[1];
    return{k,name,n,fresh:fit.b[0],tired:fit.b[0]+d,d,lo:d-e,hi:d+e,real:d-e>0||d+e<0,pace:1609.344/at*60};
  }).filter(Boolean);
  return out.length?{hard,rows:out}:null;
}

/* ── EASY DAYS THAT WERE NOT ──
 * Runs you called easy (3 or less out of 10) against the heart rate easy running stays
 * under: 89% of Garmin's threshold, or 80% of the highest heart rate without one.
 */
const EASY_RPE=3;
function easyRuns(acts,byAct,lt,max){
  const top=Math.round(lt>0?lt*.89:max>0?max*.8:0);if(!top)return null;
  const runs=(acts||[]).map(a=>{const g=byAct&&byAct[String(a.id)],hr=a.hr||g&&g.hr;
    return isFootRun(a)&&g&&g.rpe>0&&g.rpe<=EASY_RPE&&hr>60&&a.mt>=600?{a,hr,rpe:g.rpe,over:hr>top}:null;}).filter(Boolean);
  return{top,from:lt>0?'threshold':'highest',runs,over:runs.filter(r=>r.over)};
}

/* ── HOW LONG YOU TAKE TO RECOVER ──
 * Every big day (the top tenth of your training days by effort) lined up on the day, with
 * overnight HRV and resting heart rate as a share of what they were over the four weeks
 * before. Another big day ends the count, or a stage trip would look like one long recovery.
 */
const RECOVER_DAYS=7,RECOVER_LEAST=6;
function recoveryTime(days,acts,max,from,to){
  const eff={};(acts||[]).forEach(a=>{const e=effortOf(a,max);if(e)eff[a.date]=(eff[a.date]||0)+e;});
  const sorted=Object.values(eff).sort((a,b)=>a-b);if(sorted.length<40)return null;
  const big=sorted[Math.floor(sorted.length*.9)];
  const starts=Object.keys(eff).filter(d=>eff[d]>=big&&(!from||d>=from)&&(!to||d<=to)).sort();
  const one=k=>{
    const lag=Array.from({length:RECOVER_DAYS+1},()=>[]);let used=0;
    starts.forEach(d=>{
      const before=[];for(let i=1;i<=28;i++){const r=days[dayOn(d,-i)];if(r&&r[k]>0)before.push(r[k]);}
      if(before.length<10)return;
      const base=medianOf(before);let any=false;
      for(let i=0;i<=RECOVER_DAYS;i++){
        if(i>1&&eff[dayOn(d,i-1)]>=big)break;
        const r=days[dayOn(d,i)];if(r&&r[k]>0){lag[i].push((r[k]/base-1)*100);if(i)any=true;}
      }
      if(any)used++;
    });
    if(used<RECOVER_LEAST)return null;
    const pts=lag.map((xs,i)=>{if(xs.length<RECOVER_LEAST)return{day:i,n:xs.length,v:null};const sd=sdOf(xs);return{day:i,n:xs.length,v:avgOf(xs),e:1.96*sd/Math.sqrt(xs.length)};});
    // Worse is lower for HRV and higher for resting heart rate. Settled is three quarters of the way back.
    const sign=k==='hrv'?-1:1,after=pts.slice(1,4).filter(p=>p.v!=null);if(!after.length)return null;
    const worst=after.reduce((b,p)=>p.v*sign>b.v*sign?p:b),hit=worst.v*sign-worst.e>0;
    const back=hit?pts.find(p=>p.day>worst.day&&p.v!=null&&p.v*sign<=worst.v*sign*.25):null;
    return{pts,n:used,worst,hit,settled:hit?(back?back.day:null):0};
  };
  const hrv=one('hrv'),rhr=one('rhr');
  return hrv||rhr?{big,events:starts.length,hrv,rhr}:null;
}

/* ── MARATHON BUILDS ──
 * The sixteen weeks before a marathon, counted back from the start line, against another
 * block of the same length. `upto` is the last day to count, so a build still going on is
 * held to the same point of the one before.
 */
const BUILD_WEEKS=16;
function marathonsIn(acts){
  return(acts||[]).filter(a=>isFootRun(a)&&a.dist_mi>=25.8&&a.dist_mi<=27.5&&a.mt>0)
    .map(a=>({id:String(a.id),date:a.date,name:a.name||'Marathon',sec:a.pr_mar||a.mt})).sort((a,b)=>a.date<b.date?1:-1);
}
function buildBlock(acts,days,end,upto){
  const from=dayOn(end,-7*BUILD_WEEKS),weeks=Array.from({length:BUILD_WEEKS},(_,i)=>({from:dayOn(from,7*i),run:0,runs:0,long:0,ride:0}));
  const last=upto&&upto<dayOn(end,-1)?upto:dayOn(end,-1),ix=d=>Math.floor(gapDays(from,d)/7);
  (acts||[]).forEach(a=>{
    if(a.date<from||a.date>last)return;const w=weeks[ix(a.date)];if(!w)return;
    if(isFootRun(a)){w.run+=a.dist_mi||0;w.runs++;w.long=Math.max(w.long,a.dist_mi||0);}
    else if(isCycling(a))w.ride+=(a.mt||0)/3600;
  });
  const span=Math.min(BUILD_WEEKS*7,gapDays(from,last)+1),done=span/7,got={};
  Object.keys(days||{}).forEach(d=>{if(d<from||d>last)return;const r=days[d];
    [['sleep',r.sleepSec],['score',r.sleepScore],['rhr',r.rhr],['hrv',r.hrv]].forEach(([k,v])=>{if(v>0)(got[k]=got[k]||[]).push(v);});});
  const sum=f=>weeks.reduce((s,w)=>s+f(w),0);
  weeks.forEach((w,i)=>{w.on=i<Math.ceil(done);w.part=i===Math.ceil(done)-1&&done%1>0;});
  return{from,to:last,end,weeks,done,run:sum(w=>w.run)/done,runs:sum(w=>w.runs)/done,ride:sum(w=>w.ride)/done,long:Math.max(...weeks.map(w=>w.long)),
    ...Object.fromEntries(['sleep','score','rhr','hrv'].map(k=>[k,got[k]&&got[k].length>=14?avgOf(got[k]):null]))};
}

/* ── STEPS OUTSIDE WORKOUTS ──
 * Steps taken in runs and recorded walks, worked out from cadence (Strava counts one leg on
 * foot), so what is left of the day's total is ordinary moving about. An outing without a
 * cadence uses your own usual steps to the mile for that sport.
 */
function stepsParts(acts,byAct){
  const foot=(acts||[]).filter(a=>['Run','Walk'].includes(typeGroup(a.type))&&a.mt>0),rate={};
  const own=a=>{const g=byAct&&byAct[String(a.id)],c=a.cad>30?(a.cad<130?a.cad*2:a.cad):g&&g.run&&g.run.cad>60?g.run.cad:0;return c>60&&c<240?c*a.mt/60:null;};
  foot.forEach(a=>{const s=own(a);if(s&&a.dist_mi>.3)(rate[typeGroup(a.type)]=rate[typeGroup(a.type)]||[]).push(s/a.dist_mi);});
  const per={Run:rate.Run?medianOf(rate.Run):1500,Walk:rate.Walk?medianOf(rate.Walk):2100},out={};
  foot.forEach(a=>{const g=typeGroup(a.type),s=own(a)||(a.dist_mi||0)*per[g],d=out[a.date]=out[a.date]||{run:0,walk:0};d[g==='Run'?'run':'walk']+=s;});
  return out;
}
// A day's total split three ways. The parts are estimates, so they never add to more than it.
function stepsSplit(total,p){
  if(!(total>=0))return null;
  const run=Math.min(total,p?p.run:0),walk=Math.min(total-run,p?p.walk:0);
  return{run,walk,rest:total-run-walk};
}

/* ── TARGETS ──
 * Miles for a calendar year. Strava keeps its own goals to itself (there is no way to read
 * them), so these are set here. They are minimums for the year, not something to beat, so
 * nothing suggests raising one.
 */
const GOAL_SPORTS=[['Ride','Cycling'],['Run','Running'],['Walk','Walking']];
const GOAL_START={Ride:5000,Run:1000,Walk:750};
const goalGroup=a=>isCycling(a)?'Ride':typeGroup(a.type);
function yearMiles(acts){const out={};(acts||[]).forEach(a=>{const y=a.date.slice(0,4),g=goalGroup(a);(out[y]=out[y]||{})[g]=(out[y][g]||0)+(a.dist_mi||0);});return out;}
function targetState(done,target,year,today){
  const n=daysInYear(+year),t=today||todayISO(),now=t.slice(0,4),gone=now>String(year)?n:now<String(year)?0:dayOfYear(t),left=n-gone;
  const should=target*gone/n,togo=Math.max(0,target-done);
  return{done,target,should,togo,left,share:target?done/target:0,met:done>=target,perWeek:left>0?togo/(left/7):null,ahead:done-should,yearEnd:gone>=30?done/gone*n:null};
}

/* ── WHAT WAS GOING ON ──
 * Things you say happened (a holiday, an injury, a new bike), drawn on the charts over time,
 * and the stretches of training that look as if something did.
 */
const EVENT_KINDS={holiday:['Holiday','beach_access'],health:['Ill or injured','healing'],race:['Race','flag'],kit:['New kit','directions_bike'],life:['Life','favorite'],other:['Something else','push_pin']};
const isDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&!isNaN(Date.parse(s+'T12:00:00Z'));
// What may be kept: the Worker holds every write to this, whatever a page sends it.
function cleanNotes(n){
  const o=n&&typeof n==='object'?n:{},obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
  const events=(Array.isArray(o.events)?o.events:[]).filter(e=>e&&isDay(e.from)&&String(e.title||'').trim()).slice(-400).map(e=>({
    id:String(e.id||e.from+':'+e.title).slice(0,60),from:e.from,to:isDay(e.to)&&e.to>=e.from?e.to:e.from,title:String(e.title).trim().slice(0,80),kind:EVENT_KINDS[e.kind]?e.kind:'other'}))
    .sort((a,b)=>a.from<b.from?-1:a.from>b.from?1:0);
  const goals={};Object.entries(obj(o.goals)).forEach(([y,g])=>{if(!/^20\d\d$/.test(y))return;const r={};GOAL_SPORTS.forEach(([k])=>{const v=Math.round(+obj(g)[k]);if(v>0&&v<=50000)r[k]=v;});if(Object.keys(r).length)goals[y]=r;});
  const seen={};Object.entries(obj(o.seen)).slice(-1000).forEach(([k,v])=>{if(k.length<=120&&+v>0)seen[k]=+v;});
  return{events,goals,seen};
}
function bucketEnd(key,unit){
  if(unit==='day')return key.slice(0,10);
  if(unit==='week')return dayOn(key,6);
  if(unit==='year')return key.slice(0,4)+'-12-31';
  const y=+key.slice(0,4),m=+key.slice(5,7);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
}
// The events that touch the stretch of time a point on a chart stands for.
function eventsIn(events,key,unit){
  const from=key.length===4?key+'-01-01':key.length===7?key+'-01':key,to=bucketEnd(from,unit);
  return(events||[]).filter(e=>e.from<=to&&e.to>=from);
}
/* Weeks well under what was usual for you, holidays and injuries being the usual reasons.
 * Walks are left out: most of them go on whatever happens. Usual is the middle of the twelve
 * weeks before. */
const DIP_SHARE=.4,DIP_LEAST=120;
function trainingDips(acts,today){
  const by={};let first=null;(acts||[]).forEach(a=>{if(typeGroup(a.type)==='Walk'||!a.date)return;by[a.date]=(by[a.date]||0)+(a.mt||0)/60;if(!first||a.date<first)first=a.date;});
  if(!first)return[];
  const weeks=[],end=weekStartISO(today||todayISO());
  for(let w=weekStartISO(first);w<end;w=dayOn(w,7)){let s=0;for(let i=0;i<7;i++)s+=by[dayOn(w,i)]||0;weeks.push([w,s]);}
  const out=[];let cur=null;
  weeks.forEach(([w,s],i)=>{
    if(i<8)return;
    const usual=cur&&dayOn(cur.to,1)===w?cur.usual:medianOf(weeks.slice(Math.max(0,i-12),i).map(x=>x[1]));
    if(!(usual>=DIP_LEAST&&s<usual*DIP_SHARE))return;
    if(cur&&dayOn(cur.to,1)===w){cur.to=dayOn(w,6);cur.mins.push(s);}
    else out.push(cur={from:w,to:dayOn(w,6),usual,mins:[s]});
  });
  // Named by the days with nothing in them, which is what a diary would call it.
  return out.map(d=>{
    let a=d.from,b=d.to;while(!by[dayOn(a,-1)]&&gapDays(dayOn(a,-1),d.from)<=6&&!by[a])a=dayOn(a,-1);
    while(by[a]&&a<b)a=dayOn(a,1);while(!by[dayOn(b,1)]&&dayOn(b,1)<(today||todayISO())&&gapDays(d.to,dayOn(b,1))<=6&&!by[b])b=dayOn(b,1);while(by[b]&&b>a)b=dayOn(b,-1);
    return{from:a,to:b,usual:d.usual,week:avgOf(d.mins)};});
}
/* When the usual week itself changed: eight weeks against the eight before, at least half as
 * much again or a third less, taken where the change was sharpest. */
function trainingShifts(acts,today){
  const by={};let first=null;(acts||[]).forEach(a=>{if(typeGroup(a.type)==='Walk'||!a.date)return;const w=weekStartISO(a.date);by[w]=(by[w]||0)+(a.mt||0)/60;if(!first||w<first)first=w;});
  if(!first)return[];
  const ws=[],end=weekStartISO(today||todayISO());for(let w=first;w<end;w=dayOn(w,7))ws.push(w);
  const min=l=>l.map(w=>by[w]||0),c=[];
  for(let i=8;i+8<=ws.length;i++){
    const was=min(ws.slice(i-8,i)),is=min(ws.slice(i,i+8)),a=medianOf(was),b=medianOf(is);
    if(Math.max(a,b)<DIP_LEAST||Math.min(a,b)<30)continue;
    // The middles say it changed; they read the same for weeks either side, so the averages say when.
    const r=Math.log(b/a);if(r>=Math.log(1.5)||r<=Math.log(.67))c.push({i,from:ws[i],before:a,after:b,r,at:Math.abs(avgOf(is)-avgOf(was))});
  }
  const out=[];c.sort((x,y)=>y.at-x.at||x.i-y.i).forEach(x=>{if(!out.some(o=>Math.abs(o.i-x.i)<16))out.push(x);});
  return out.sort((a,b)=>a.from<b.from?-1:1);
}
// The first outing on anything you went on to use at least ten times.
function newKit(acts){
  const by={};(acts||[]).forEach(a=>{if(!a.gear||/^(none|n\/a)$/i.test(a.gear))return;const g=by[a.gear]=by[a.gear]||{name:a.gear,first:a.date,n:0,bike:isCycling(a)};g.n++;if(a.date<g.first)g.first=a.date;});
  const start=(acts||[]).reduce((m,a)=>!m||a.date<m?a.date:m,null);
  return Object.values(by).filter(g=>g.n>=10&&gapDays(start,g.first)>30).sort((a,b)=>a.first<b.first?1:-1);
}
/* What to offer: never what an event already covers, nor what you have turned down. Bikes
 * only among the kit, since shoes come round every few months. Newest first. */
function eventIdeas(acts,events,seen,today){
  const done=seen||{},hit=(from,to)=>(events||[]).some(e=>e.from<=to&&e.to>=from),out=[];
  trainingDips(acts,today).forEach(d=>{if(!hit(d.from,d.to))out.push({key:'dip:'+d.from,type:'dip',from:d.from,to:d.to,usual:d.usual,week:d.week});});
  trainingShifts(acts,today).forEach(s=>{if(!hit(dayOn(s.from,-7),dayOn(s.from,13))&&!out.some(o=>o.from<=dayOn(s.from,13)&&o.to>=dayOn(s.from,-7)))out.push({key:'shift:'+s.from,type:s.r>0?'up':'down',from:s.from,to:s.from,before:s.before,after:s.after});});
  newKit(acts).filter(g=>g.bike).forEach(g=>{if(!(events||[]).some(e=>e.kind==='kit'&&e.title===g.name))out.push({key:'kit:'+g.name.slice(0,80),type:'kit',from:g.first,to:g.first,name:g.name,n:g.n});});
  return out.filter(o=>!done[o.key]).sort((a,b)=>a.from<b.from?1:-1);
}

// What sort of thing a diary entry is, going by its name; you can change it.
function eventKindOf(title,away){
  const t=String(title||'');
  if(/\b(marathon|triathlon|race|sportive|parkrun|10k|half)\b/i.test(t))return'race';
  if(/\b(ill|sick|covid|flu|injur\w*|hospital|surgery|operation|physio|doctors?|a&e)\b/i.test(t))return'health';
  return away?'holiday':'life';
}
/* What a diary says about a stretch of days, best guess first. Trips are what stop training
 * most often, so days away outrank evenings; anything that comes round again (bins, birthdays,
 * rehearsals) is not news. `items` are Google's own event objects. */
const DIARY_AWAY=/✈|🛫|🛬|flight|airport|hotel|airbnb|hostel|check-?in|🏨|🛏|holiday|ferry|⛴|apartment|villa|camp(ing|site)/iu;
const DIARY_BIG=/funeral|wedding|hospital|surgery|operation|doctor|a&e|physio|injur|\bill\b|sick|covid|baby|birth\b|due date|scan|moving|move house|christmas|race|marathon|triathlon|sportive/i;
const DIARY_SKIP=/birthday|🎂|\bbin\b|payday|renew|insurance|haircut|✂|delivery|check-?out|🛎/iu;
const tidyTitle=s=>String(s||'').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu,'').split(/\s+\|\s+|\n/)[0].replace(/\s+/g,' ').trim().slice(0,80);
function diaryGuesses(items,from,to){
  const out={};
  (items||[]).forEach(e=>{
    if(!e||e.status==='cancelled'||e.recurringEventId||e.eventType==='birthday'||e.extendedProperties&&e.extendedProperties.private&&e.extendedProperties.private.zwiftSync)return;
    const raw=e.summary||'',title=tidyTitle(raw);if(!title||DIARY_SKIP.test(raw))return;
    const all=!!(e.start&&e.start.date),s=all?e.start.date:e.start&&e.start.dateTime||'',f=all?e.end&&e.end.date:e.end&&e.end.dateTime||'';if(!s)return;
    const a=s.slice(0,10),b=all?dayOn((f||s).slice(0,10),f&&f>s?-1:0):(f||s).slice(0,10);
    const hours=all?(gapDays(a,b)+1)*24:Math.max(0,(Date.parse(f)-Date.parse(s))/3600000);
    const inside=Math.max(0,gapDays(a>from?a:from,b<to?b:to)+1);
    let score=(inside?0:-3)+Math.min(8,hours/12)+(DIARY_AWAY.test(raw)?4:0)+(DIARY_BIG.test(raw)?6:0)+(all?1:0);
    if(hours<3&&!DIARY_AWAY.test(raw)&&!DIARY_BIG.test(raw))score-=2;
    const o=out[title];if(o){o.score=Math.max(o.score,score)+.5;if(a<o.from)o.from=a;if(b>o.to)o.to=b;}else out[title]={title,from:a,to:b,score,away:DIARY_AWAY.test(raw)||hours>=20};
  });
  return Object.values(out).filter(o=>o.score>1).sort((x,y)=>y.score-x.score||(x.from<y.from?-1:1)).slice(0,6).map(({title,from:f,to:t,away})=>({title,from:f,to:t,away}));
}

/* ── TAKING IT WITH YOU ──
 * An activity as the services gave it: Garmin's figures laid over Strava's come off, and so
 * does anything the page only keeps for itself.
 */
function plainActivity(a){
  const o={};Object.keys(a).forEach(k=>{if(k[0]!=='_'&&k!=='zMeasured')o[k]=a[k];});
  if(a._zEst)[1,2,3,4,5].forEach((n,i)=>{o['z'+n]=a._zEst[i];});
  if(a._hrFill)o.hr=null;
  return o;
}
const CSV_COLS=[['Date',a=>a.date],['Time',a=>a.time],['Name',a=>a.name],['Sport',a=>a.sport||a.type],['Miles',a=>a.dist_mi],['Moving seconds',a=>a.mt],['Elapsed seconds',a=>a.et],
  ['Feet climbed',a=>a.elv],['Average heart rate',a=>a.hr],['Highest heart rate',a=>a.max_hr],['Average watts',a=>a.pwr],['Cadence',a=>a.cad],['Calories',a=>a.cal],['Gear',a=>a.gear],
  ['Race',a=>isRace(a)?'yes':''],['Commute',a=>a.commute?'yes':''],['Strava link',a=>a.id?'https://www.strava.com/activities/'+a.id:'']];
function activitiesCsv(acts){
  // A cell that opens with one of these is run as a formula by a spreadsheet; a name should not be.
  const cell=v=>{if(v==null)return'';let t=String(v);if(typeof v==='string'&&/^[=+\-@\t]/.test(t))t="'"+t;return/[",\r\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t;};
  return'\ufeff'+[CSV_COLS.map(c=>c[0]),...(acts||[]).map(plainActivity).map(a=>CSV_COLS.map(c=>c[1](a)))].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
}

/* ── TEST HOOKS ──
 * Browser-invisible: `module` is undefined in a classic script, so this whole
 * block is skipped there. In Node it exposes the functions plus a setter for the
 * scope state, which the browser mutates directly through the shared global
 * lexical scope and a test cannot.
 */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    fmtDist,distUnit,fmtElv,fmtElevUnit,fmtElevVal,fmtTime,fmtSpeed,fmtPace,fmtDate,fmtNum,
    fmtCal,fmtPRTime,fmtHours,chipNum,artFor,escapeAttr,escapeHtml,typeGroup,mapTypeGroup,
    typeMatches,isFootSport,isRace,highPoint,dayOfYear,daysBetween,monthsBetween,fmtServiceSpan,monthLabel,haversineMi,
    decodePolylinePts,gearKey,gearSlug,socCanon,socInitials,extractPartners,formatUpdatedAt,
    recLongestStreak,recCurrentStreak,mexBuckets,mexOf,eddDistances,eddingtonOf,eddingtonNeed,eddingtonCurve,actDistIn,distIn,
    zwiftFitRows,zwiftFit,zwiftPredictSec,fmtEstTime,ZW_MIN_FIT,
    ROLLING_PERIODS,ROLLING_ORDER,todayISO,isYearScope,isRollingScope,periodStart,
    scopeIncludes,periodLabel,periodPhrase,isValidScope,rollingWeekly,ratioBand,RATIO_BANDS,
    calendarWeek,weekStartISO,isoOf,WEEK_BASE_WEEKS,weeklyTotals,
    calendarPeriod,periodTotals,periodStartISO,periodBackISO,periodLength,PERIOD_BASE,
    CHRONIC_DAYS,CHRONIC_WEIGHTS,weeklyLoadStats,MONOTONY_CAUTION,MONOTONY_CAP,
    yearEndProjection,projectionWindow,daysInYear,PROJ_WINDOW_MIN,
    zwiftYearStats,zwiftYearVerdict,ZW_PACE_MIN_DAYS,zwiftPlanState,parseZwiftTime,
    healthNight,restingHrTrend,hrvRecent,recoveryVerdict,respTrend,healthRange,healthAutoUnit,healthBuckets,nightMinutes,nightClock,sdOf,garminMatch,teLabel,TE_ORDER,
    PC_SECS,pcLabel,SPLIT_M,SPLIT_NAMES,garminIn,isGarminRun,isGarminRide,powerCurve,monthlyLatest,fitnessSeries,recHrMeaning,
    NEED_FACTORS,needAdjusted,needReasons,clockToNight,STRESS_LEVELS,bestSplits,runDays,readingFaults,runForm,oddReadings,FEEL_WORDS,feelWord,rpeWord,
    effortOf,EFFORT_REST,leastSquares,clusteredSe,medianOf,sameHeartRate,rideRunLink,shoeLimit,SHOE_LIFE_MI,routeCells,regularRoutes,
    reviewSpan,reviewBars,crc32,zipParts,mp4Parts,LOG_RANGES,LOG_SPORTS,LOG_ONLY,LOG_DAYS,logFresh,logMatches,logChips,logDrop,
    localISO,streakUpTo,careerReview,reviewFirsts,reviewLoop,reviewEpic,reviewAway,yearReview,reviewYears,reviewTrips,reviewHome,routeGist,reviewTurns,reviewDoor,COMPASS,reviewLand,landLine,reviewTwins,reviewTenths,reviewStill,reviewGap,reviewHalf,unitShape, shapeBits, shapeShare, shapeEgg, reviewLookalikes, reviewVersus,reviewInADay,reviewChristmas,reviewSpot,reviewDigits,evenly,turnedUp,routeKm,osGrid,osNear,kmSquares,reviewSquares,UK_KM2,reviewRaces,reviewTemps,sunTimes,clockAhead,reviewDaylight,reviewEmoji,reviewRace,reviewMilestones,reviewPassed,reviewPrompt,reviewDistanceLine,reviewClimbLine,REVIEW_PB,
    dayOn,loadModel,loadDays,likelyRaces,savedTwice,tooQuick,thresholdCheck,dataChecks,shoeForm,tiredLegs,easyRuns,recoveryTime,RECOVER_DAYS,
    marathonsIn,buildBlock,BUILD_WEEKS,stepsParts,stepsSplit,GOAL_SPORTS,GOAL_START,yearMiles,targetState,
    EVENT_KINDS,cleanNotes,bucketEnd,eventsIn,trainingDips,trainingShifts,newKit,eventIdeas,tidyTitle,diaryGuesses,eventKindOf,plainActivity,activitiesCsv,
    setScope(s){
      if(s.unit!==undefined)unit=s.unit;
      if(s.activeYear!==undefined)activeYear=s.activeYear;
      if(s.activeType!==undefined)activeType=s.activeType;
      if(s.activeTab!==undefined)activeTab=s.activeTab;
    },
    getScope(){return{unit,activeYear,activeType,activeTab};}
  };
}
