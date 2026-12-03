(function(){
const $=id=>document.getElementById(id),LS=localStorage;
let D=null,sel=null,mode='home',splitData=null,splitErr='',splitMsg='',splitLoading=false,splitReq=0,mutRev=0,dashRev=0,editRev=0,splitSavedAt=0,dashNote='',holdUpdating=false,refreshTicket=0,editor=null,tmpSeq=1,foodFlow=null,foodPreviewArmed=false;
let dashFlight=null,splitFlight=null,dashAbort=null,splitAbort=null,saveAbort=null;
const desired=new Map(),confirmed=new Map(),acked=new Map(),queues=new Map();
const SPLIT_KEY='jim_split',SPLIT_FRESH_MS=15000,API_MS=15000,CACHE_V=1;
const DEMO=/[?&]demo=1\b/.test(location.search);
const SHELL_V='jim-shell-v-ios-00bae4d';
const EDIT_PREVIEW=/[?&]editpreview=1\b/.test(location.search);
function canEdit(){return EDIT_PREVIEW||(!DEMO&&jimBackend()==='supabase')}
function extraSection(title){const text=String(title||'').toLowerCase();if(/\b(cardio|conditioning|treadmill|bike|run|jog)\b/.test(text))return 'cardio';if(/\b(abs|core)\b/.test(text))return 'abs';return 'extra'}
function mixedTitle(title){const text=String(title||'').toLowerCase();return /extras/.test(text)&&/\b(abs|core)\b/.test(text)}
const WEEK=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const FULL={Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday',Sun:'Sunday'};
let plan=LS.getItem('jim_split_plan')==='break'?'break':'semester';
let splitDay=WEEK[(new Date().getDay()+6)%7];
(function persistBackendFlag(){if(DEMO)return;try{const q=new URLSearchParams(location.search).get('backend');if(q==='supabase'||q==='sheet')LS.setItem('jim_data_backend',q)}catch(e){}})();
function jimBackend(){if(DEMO)return 'sheet';try{const stored=LS.getItem('jim_data_backend');if(stored==='supabase'||stored==='sheet')return stored}catch(e){}
if(window.JIM_DATA_BACKEND==='supabase'||window.JIM_DATA_BACKEND==='sheet')return window.JIM_DATA_BACKEND;return 'supabase'}
let supaEpoch=0;
function projectRef(){try{return new URL(LS.getItem('jim_supabase_url')||'').hostname.split('.')[0]||'project'}catch(e){return 'project'}}
function supaCacheKey(){return 'jim_data:supabase:'+projectRef()+':'+(window.JIM_SUPABASE_USER||'')}
function saveData(d){if(jimBackend()==='supabase'){if(!window.JIM_SUPABASE_USER)return;LS.setItem(supaCacheKey(),JSON.stringify(d));return}LS.setItem('jim_data',JSON.stringify(d))}
function clearSupaCache(){supaEpoch++;window.JIM_SUPABASE_USER='';D=null;splitData=null;splitSavedAt=0;try{LS.removeItem(SPLIT_KEY)}catch(e){}try{for(let i=LS.length-1;i>=0;i--){const k=LS.key(i);if(k&&k.indexOf('jim_data:supabase:')===0)LS.removeItem(k)}}catch(e){}}
const cfg=()=>jimBackend()==='supabase'?{url:'supabase',key:'session'}:{url:LS.getItem('jim_url'),key:LS.getItem('jim_key')};
function paintConnect(){const supa=jimBackend()==='supabase',sheet=$('sheetConnect'),box=$('supaConnect');if(sheet)sheet.hidden=supa;if(box)box.hidden=!supa;
const sheetBtn=$('pickSheet'),supaBtn=$('pickSupabase');if(sheetBtn){sheetBtn.classList.toggle('on',!supa);sheetBtn.setAttribute('aria-pressed',supa?'false':'true')}if(supaBtn){supaBtn.classList.toggle('on',supa);supaBtn.setAttribute('aria-pressed',supa?'true':'false')}}
function chooseBackend(next){if(DEMO)return;if(next!=='sheet'&&next!=='supabase')return;if(jimBackend()===next){paintConnect();return}
try{LS.setItem('jim_data_backend',next)}catch(e){}
try{const url=new URL(location.href);if(url.searchParams.has('backend')){url.searchParams.set('backend',next);location.replace(url.href);return}}catch(e){}
location.reload()}
async function supabaseApi(extra,c,signal){const epoch=supaEpoch,user=window.JIM_SUPABASE_USER||'';const ready=window.JIM_DATA_READY;if(ready&&typeof ready.then==='function'){await Promise.race([ready,new Promise((_,rej)=>setTimeout(()=>rej(new Error('Supabase took too long to load')),8000))])}
if(!window.jimSupabaseApi)throw new Error((window.JIM_DATA_ERROR&&window.JIM_DATA_ERROR.message)||'Supabase is not ready');
const data=await window.jimSupabaseApi(extra,c,signal);
if(epoch!==supaEpoch||(window.JIM_SUPABASE_USER||'')!==user)throw new Error('account-changed');
return data}
let view=cfg();
const sameConn=(a,b)=>!!a&&!!b&&a.url===b.url&&a.key===b.key;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=k=>{const[a,b,c]=k.split('-').map(Number);return new Date(a,b-1,c)};
const shift=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return iso(d)};
const r0=n=>Math.round(n||0),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=t=>new Date(t).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
function weekKey(d){const date=new Date(d.getFullYear(),d.getMonth(),d.getDate());date.setDate(date.getDate()-((date.getDay()+6)%7));return iso(date)}
let todaySeen=todayKey(),seenWeek=weekKey(new Date());
function ring(svg,size,stroke,frac,color,inner){const r=(size-stroke)/2,C=2*Math.PI*r,f=Math.max(0,Math.min(frac,1));
svg.setAttribute('viewBox',`0 0 ${size} ${size}`);svg.innerHTML=`<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#ffffff14" stroke-width="${stroke}"/>
<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-f)}" transform="rotate(-90 ${size/2} ${size/2})" style="transition:stroke-dashoffset .6s"/>${inner||''}`}
function totals(k){return D.food.filter(x=>x.date===k).reduce((a,x)=>(a.cal+=x.cal,a.p+=x.p,a.c+=x.c,a.f+=x.f,a),{cal:0,p:0,c:0,f:0})}
function render(){if(!D)return;sel=sel||D.today;const g=D.goals,t=totals(sel);
const dd=parse(sel);if(mode!=='split'){$('dlabel').firstChild.nodeValue=sel===D.today?'Today':sel===shift(D.today,-1)?'Yesterday':dd.toLocaleDateString('en-US',{weekday:'long'});
$('dsub').textContent=dd.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}$('next').disabled=sel>=D.today;
paintHomeOverview(g,t);
ring($('calRing'),132,14,g.calories?t.cal/g.calories:0,'url(#gr)','<defs><linearGradient id="gr"><stop offset="0" stop-color="#8ecbff"/><stop offset="1" stop-color="#4fa8ff"/></linearGradient></defs>');
$('macros').innerHTML=[['Protein','p','protein','var(--p)'],['Carbs','c','carbs','var(--c)'],['Fat','f','fat','var(--f)']].map(([n,k,gk,col],i)=>`<div><svg id="m${i}" width="84" height="84"></svg><b>${r0(t[k])}<span> / ${g[gk]}g</span></b><span>${n} · ${Math.max(0,r0(g[gk]-t[k]))}g left</span></div>`).join('');
[['p','protein','#ff5f8f'],['c','carbs','#ffd166'],['f','fat','#7ae7c7']].forEach(([k,gk,col],i)=>ring($('m'+i),84,10,t[k]/g[gk],col,`<text x="42" y="46" text-anchor="middle" style="font-size:13px;fill:#f2f6ff;font-weight:700">${r0(t[k]/g[gk]*100)}%</text>`));
preparePreview();
$('meals').innerHTML=mealsHtml();
const days=[...Array(7)].map((_,i)=>shift(sel,i-6)),tt=days.map(totals),mx=Math.max(g.calories*1.2,...tt.map(x=>x.cal));
$('week').innerHTML=days.map((k,i)=>`<div><div class="col ${k===sel?'sel':''} ${tt[i].cal>g.calories?'over':''}" data-k="${k}"><div style="height:${tt[i].cal/mx*100}%"></div></div>${'SMTWTFS'[parse(k).getDay()]}</div>`).join('');
const logged=tt.filter(x=>x.cal>0),avg=k=>logged.length?r0(logged.reduce((a,x)=>a+x[k],0)/logged.length):0;
$('wstats').innerHTML=`<div><b>${avg('cal').toLocaleString()}</b>avg cal</div><div><b>${avg('p')}g</b>avg protein</div><div><b>${logged.length}/7</b>days logged</div>`;
const w=D.daily.filter(x=>x.weight).sort((a,b)=>a.date<b.date?-1:1).slice(-30);
if(w.length<2)$('wt').innerHTML=w.length?`<div class="big">${w[0].weight}<span class="sub"> lb</span></div><div class="sub">One more weigh-in starts the trend line.</div>`:'<div class="empty"><b>No weigh-ins yet</b>Log your weight below to start a trend.</div>';else{
const W=320,H=120,ws=w.map(x=>x.weight),lo=Math.min(...ws)-1,hi=Math.max(...ws)+1,X=i=>10+i*(W-20)/(w.length-1),Y=v=>10+(hi-v)/(hi-lo)*(H-30);
const pts=w.map((x,i)=>X(i)+','+Y(x.weight)).join(' '),d=ws[ws.length-1]-ws[0];
$('wt').innerHTML=`<div style="display:flex;justify-content:space-between;align-items:baseline"><div class="big">${ws[ws.length-1]}<span class="sub"> lb</span></div><div class="sub" style="color:${d<=0?'var(--ok)':'#ff8a8a'}">${d>0?'+':''}${d.toFixed(1)} lb since ${parse(w[0].date).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</div></div>
<svg viewBox="0 0 ${W} ${H}" width="100%"><defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ecbff" stop-opacity=".35"/><stop offset="1" stop-color="#8ecbff" stop-opacity="0"/></linearGradient></defs>
<polygon points="${X(0)},${H-20} ${pts} ${X(w.length-1)},${H-20}" fill="url(#wg)"/><polyline points="${pts}" fill="none" stroke="#8ecbff" stroke-width="2.5" stroke-linejoin="round"/>
${w.map((x,i)=>`<circle cx="${X(i)}" cy="${Y(x.weight)}" r="3" fill="#8ecbff"/>`).join('')}<text x="10" y="${H-4}">${w[0].date.slice(5)}</text><text x="${W-10}" y="${H-4}" text-anchor="end">${w[w.length-1].date.slice(5)}</text></svg>`}
if($('goalEdit'))$('goalEdit').innerHTML=canEdit()?'<button type="button" class="btn wide addrow" data-act="goal">Edit goal</button>':'';
if($('library'))$('library').innerHTML=mergeCard();
paintChrome();paintHomeWorkout();armFoodPreview()}
function status(s){if(holdUpdating&&!String(s).startsWith('Updating'))return;$('status').textContent=s}
function showSpin(on){const el=$('refreshing');if(el)el.hidden=!on;const btn=$('ref');if(btn)btn.setAttribute('aria-busy',on?'true':'false')}
function callNative(fn){try{fn()}catch(e){}}
function hapticLight(){try{const cap=window.Capacitor;if(!cap||typeof cap.isNativePlatform!=='function'||!cap.isNativePlatform())return;const h=cap.Plugins&&cap.Plugins.Haptics;if(!h||typeof h.impact!=='function')return;const p=h.impact({style:'LIGHT'});if(p&&typeof p.catch==='function')p.catch(()=>{})}catch(e){}}
function updatedLabel(at){if(!at)return '';return Date.now()-at<60000?'Updated just now':'Updated '+fmt(at)}
function pendingCount(){let n=0;desired.forEach((want,id)=>{if(confirmed.get(id)!==want)n++});return n}
function paintStatus(){if(holdUpdating)return;if(DEMO){status(dashNote||'Sample data · demo mode');return}const n=pendingCount();if(n>0){status('Syncing… '+n+' pending');return}if(mode==='split'){status(splitSavedAt?updatedLabel(splitSavedAt):'');return}if(dashNote)status(dashNote)}
function errorStatus(){if(mode==='split'&&splitSavedAt&&splitErr&&splitErr!=='deploy'&&splitErr.indexOf('Token')!==0)return 'Offline, showing saved workout (last synced '+fmt(splitSavedAt)+')';if(mode==='split'&&splitErr)return friendly(splitErr);return dashNote||'Couldn’t refresh'}
function rowId(mark){return (mark.sheet||'')+'|'+mark.row+'|'+(mark.col||'')}
function stripDoneFlags(data){Object.keys(data.plans||{}).forEach(k=>((data.plans[k].rows)||[]).forEach(r=>{r.done=false}));((data.extras&&data.extras.blocks)||[]).forEach(b=>((b.items)||[]).forEach(item=>((item.checks)||[]).forEach(c=>{c.done=false})))}
function eachMark(data,fn){Object.keys(data.plans||{}).forEach(k=>((data.plans[k].rows)||[]).forEach(fn));((data.extras&&data.extras.blocks)||[]).forEach(b=>((b.items)||[]).forEach(item=>((item.checks)||[]).forEach(c=>{c.sheet=c.sheet||item.sheet||b.sheet;c.row=c.row||item.row;fn(c)})))}
// Confirmed split only. Pending checks stay in memory and are written back to the last confirmed value. The token is not stored.
function cacheConn(){const url=cfg().url;if(jimBackend()!=='supabase')return url;return url+':'+projectRef()+':'+(window.JIM_SUPABASE_USER||'')}
function saveSplitCache(){if(DEMO||!splitData)return;const url=cacheConn();if(!url)return;try{const data=JSON.parse(JSON.stringify(splitData));eachMark(data,mark=>{const id=rowId(mark);if(desired.has(id)&&confirmed.has(id)&&desired.get(id)!==confirmed.get(id))mark.done=!!confirmed.get(id)});LS.setItem(SPLIT_KEY,JSON.stringify({v:CACHE_V,url:url,at:splitSavedAt||Date.now(),week:weekKey(new Date()),data:data}))}catch(e){}}
function readSplitCache(){if(DEMO)return null;const url=cacheConn();if(!url)return null;let o;try{o=JSON.parse(LS.getItem(SPLIT_KEY)||'null')}catch(e){try{LS.removeItem(SPLIT_KEY)}catch(err){}return null}if(!o||typeof o!=='object'){try{LS.removeItem(SPLIT_KEY)}catch(e){}return null}if(o.v!==CACHE_V){try{LS.removeItem(SPLIT_KEY)}catch(e){}return null}if(o.url!==url||!o.data||!o.data.plans)return null;return o}
function hydrateSplit(){if(splitData||DEMO)return;const o=readSplitCache();if(!o)return;try{if(o.week!==weekKey(new Date()))stripDoneFlags(o.data);splitData=coerceSplit(o.data);splitSavedAt=Number(o.at)||0;seenWeek=weekKey(new Date());if(o.week!==seenWeek)saveSplitCache()}catch(e){splitData=null;splitSavedAt=0}}
function validDash(d){return !!d&&typeof d==='object'&&d.goals&&typeof d.goals.calories==='number'&&Array.isArray(d.food)&&Array.isArray(d.daily)&&typeof d.today==='string'}
function readDash(){const raw=LS.getItem('jim_data');if(!raw)return null;try{const d=JSON.parse(raw);if(!validDash(d)){LS.removeItem('jim_data');return null}return d}catch(e){try{LS.removeItem('jim_data')}catch(err){}return null}}
function skeletonHtml(){const row='<div class="sk-row"><span class="sk sk-box"></span><span class="sk-copy"><span class="sk sk-line"></span><span class="sk sk-line short"></span></span></div>';return '<div class="card skel" role="status" aria-busy="true" aria-label="Loading the split">'+row+row+row+row+'</div>'}
function bumpMut(){mutRev++;splitReq++;if(splitAbort){try{splitAbort.abort()}catch(e){}splitAbort=null}splitFlight=null}
function bumpDash(){dashRev++;if(dashAbort){try{dashAbort.abort()}catch(e){}}dashAbort=null;dashFlight=null}
function resetFlights(){mutRev++;splitReq++;if(splitAbort){try{splitAbort.abort()}catch(e){}}if(dashAbort){try{dashAbort.abort()}catch(e){}}if(saveAbort){try{saveAbort.abort()}catch(e){}}splitAbort=null;dashAbort=null;saveAbort=new AbortController();splitFlight=null;dashFlight=null;desired.clear();confirmed.clear();acked.clear();queues.clear();splitData=null;splitSavedAt=0;splitErr='';splitMsg='';splitLoading=false;try{LS.removeItem(SPLIT_KEY)}catch(e){}try{LS.removeItem('jim_data')}catch(e){}}
function waitSaves(){return Promise.all([...queues.values()].map(p=>Promise.resolve(p).catch(()=>{})))}
async function beginRefresh(){const ticket=++refreshTicket;holdUpdating=true;showSpin(true);status('Updating…');let outcome='error';try{await waitSaves();if(ticket!==refreshTicket)return;const jobs=[load()];if(mode==='split'||mode==='home')jobs.push(loadSplit());const results=await Promise.all(jobs);if(ticket!==refreshTicket)return;outcome=results.every(r=>r==='ok')?'ok':'error'}catch(e){if(ticket!==refreshTicket)return;outcome='error'}finally{if(ticket!==refreshTicket)return;holdUpdating=false;showSpin(false);if(outcome==='ok'){hapticLight();paintStatus()}else status(errorStatus())}}
function todayKey(){return WEEK[(new Date().getDay()+6)%7]}
function normDay(s){const t=String(s||'').trim();if(!t)return '';const k=t.toLowerCase();
const map={sun:'Sun',sunday:'Sun',mon:'Mon',monday:'Mon',tue:'Tue',tues:'Tue',tuesday:'Tue',wed:'Wed',wednesday:'Wed',thu:'Thu',thur:'Thu',thurs:'Thu',thursday:'Thu',fri:'Fri',friday:'Fri',sat:'Sat',saturday:'Sat'};
return map[k]||t}
function asDone(v){if(v===true||v===1)return true;const s=String(v==null?'':v).trim().toLowerCase();return s==='true'||s==='yes'||s==='y'||s==='x'||s==='1'}
function dashy(s){return /^[-—–]$/.test(String(s||'').trim())}
function friendly(msg){if(!msg)return '';if(msg==='deploy')return 'Redeploy the Apps Script web app as a new version on the same deployment, then try again. The link stays the same.';
if(/unknown action|invalid action/i.test(msg))return 'This web app doesn’t have My Split yet. Redeploy Apps Script as a new version on the same deployment, then try again.';return msg}
function coerceSplit(data){const plans=data.plans||{};Object.keys(plans).forEach(k=>{(plans[k].rows||[]).forEach(r=>{r.done=asDone(r.done);r.col=r.col||'Done';r.name=String(r.name||'').trim();r.sheet=r.sheet||(k==='break'?'Break Split':'Semester Split')})});
((data.extras&&data.extras.blocks)||[]).forEach(b=>{b.sheet=b.sheet||'Abs & Extras';(b.items||[]).forEach(item=>{item.sheet=item.sheet||b.sheet;item.name=String(item.name||'').trim();(item.checks||[]).forEach(c=>{c.done=asDone(c.done);c.col=normDay(c.col)||c.col})})});return data}
function groupSplit(rows){const map={};let day='',focus='';(rows||[]).forEach(r=>{const dayCell=normDay(r.day),focusCell=String(r.focus||'').trim();
if(dayCell){day=dayCell;focus=focusCell}else if(focusCell)focus=focusCell;if(!day)return;
if(!map[day])map[day]={day:day,focus:focus,exercises:[]};else if(dayCell)map[day].focus=focus;
if(!String(r.name||'').trim())return;map[day].exercises.push(r)});return map}
function isRestName(s){return /^rest(\s|day|$)/i.test(String(s||'').trim())}
function isRestDay(g){if(!g||!g.exercises.length)return false;if(/^rest\b/i.test(g.focus||''))return true;return g.exercises.every(e=>isRestName(e.name))}
function restCopy(g){const notes=(g&&g.exercises||[]).map(e=>e.notes).filter(Boolean);return notes.join(' ')||'No session today. Recover and come back fresh.'}
function shortTitle(s){const cut=String(s||'Extras').split('—')[0].split(' - ')[0].trim();return cut.length>42?cut.slice(0,40)+'…':cut}
function showEl(id,on){const el=$(id);if(el)el.hidden=!on}
function putText(id,text){const el=$(id);if(el)el.textContent=text}
function paintHomeOverview(g,t){const left=g.calories-t.cal,leftText=r0(left).toLocaleString(),goalText=g.calories?g.calories.toLocaleString():'–',eatenText=r0(t.cal).toLocaleString(),pctText=(g.calories?r0(t.cal/g.calories*100):0)+'%';
const leftEl=$('left');if(leftEl){leftEl.textContent=leftText;leftEl.style.color=left<0?'#ff8a8a':''}
putText('goal',goalText);putText('eaten',eatenText);putText('pct',pctText);
const nut=$('nutLeft');if(nut){nut.textContent=leftText;nut.style.color=left<0?'#ff8a8a':''}
putText('nutGoal',goalText);putText('nutEaten',eatenText);putText('nutPct',pctText);
if($('homeRing')){const size=118,stroke=11;ring($('homeRing'),size,stroke,g.calories?t.cal/g.calories:0,'url(#hgr)','<defs><linearGradient id="hgr"><stop offset="0" stop-color="#8ecbff"/><stop offset="1" stop-color="#4fa8ff"/></linearGradient></defs>')}
if($('homeBars')){$('homeBars').innerHTML=[['Protein','p','protein','#ff5f8f'],['Carbs','c','carbs','#ffd166'],['Fat','f','fat','#7ae7c7']].map(([n,k,gk,col])=>{const goalN=+g[gk]||0,have=+t[k]||0,frac=goalN?Math.max(0,Math.min(have/goalN,1)):0;return `<div class="hbar"><b>${n}</b><span>${r0(have)} / ${r0(goalN)}g</span><div class="track"><i style="width:${(frac*100).toFixed(1)}%;background:${col}"></i></div></div>`}).join('')}
if($('homeDate')&&sel){$('homeDate').textContent=parse(sel).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}).toUpperCase()}}
function paintHomeWorkout(){const el=$('homeFocus');if(!el)return;const count=$('homeCount'),fill=$('homeFill'),today=todayKey();
const planData=splitData&&splitData.plans&&splitData.plans[plan];
let name='Today’s workout',meta=splitLoading?'Loading today’s session…':'Open Workout for today’s session.',frac=0;
if(planData){const g=groupSplit(planData.rows)[today];
if(!g||!g.exercises.length){name=FULL[today];meta='Nothing in this plan yet.'}
else if(isRestDay(g)){name=g.focus||'Rest day';meta='Rest day'}
else{const ex=g.exercises.filter(e=>!isRestName(e.name)),doneN=ex.filter(e=>e.done).length;name=g.focus||FULL[today];meta=ex.length?(ex.length+' exercise'+(ex.length===1?'':'s')+' · '+doneN+' completed'):'';frac=ex.length?doneN/ex.length:0}}
el.textContent=name;if(count)count.textContent=meta;if(fill)fill.style.width=(frac*100).toFixed(1)+'%'}
function paintChrome(){
[['tabHome','home'],['tabNutrition','nutrition'],['tabWorkout','split'],['tabProgress','progress'],['tabProfile','profile']].forEach(([id,key])=>{const b=$(id);if(!b)return;const on=mode===key;b.classList.toggle('on',on);b.setAttribute('aria-current',on?'page':'false')});
const dash=mode==='home'||mode==='nutrition'||mode==='progress';
$('dash').style.display=dash?'block':'none';
$('splitView').style.display=mode==='split'?'block':'none';
if($('profileView'))$('profileView').style.display=mode==='profile'?'block':'none';
showEl('homeView',mode==='home');
showEl('homeHead',mode==='home');
showEl('dayHead',mode!=='home');
showEl('cardCalories',mode==='nutrition');
showEl('cardMacros',mode==='nutrition');
showEl('cardMeals',mode==='nutrition');
showEl('library',mode==='nutrition');
showEl('cardWeek',mode==='progress');
showEl('cardWeight',mode==='progress');
const dayNav=mode==='nutrition'||mode==='progress';
$('prev').style.visibility=dayNav?'visible':'hidden';
$('next').style.visibility=dayNav?'visible':'hidden';
if(mode==='split'){$('dlabel').firstChild.nodeValue='My Split';$('dsub').textContent=plan==='break'?'Break split':'Semester split'}
else if(mode==='profile'){$('dlabel').firstChild.nodeValue='Profile';$('dsub').textContent=''}
else if(mode==='progress'){$('dlabel').firstChild.nodeValue='Progress'}}
function exBtn(t,title,primary,secondary){const row=Number(t.row);if(!Number.isFinite(row))return '';const on=!!t.done;
return `<button type="button" class="ex${on?' on':''}" data-act="done" data-sheet="${esc(t.sheet||'')}" data-row="${row}" data-col="${esc(t.col||'')}" aria-pressed="${on?'true':'false'}"><span class="box">${on?'✓':''}</span><span class="copy"><span class="nm">${esc(title)}</span>${primary?`<span class="rx">${esc(primary)}</span>`:''}${secondary?`<span class="meta">${esc(secondary)}</span>`:''}</span></button>`}
function xRow(t,item){const row=Number(t.row);if(!Number.isFinite(row))return '';const on=!!t.done;const meta=[item.meta,item.note].filter(Boolean).join(' · ');
return `<button type="button" class="xrow${on?' on':''}" data-act="done" data-sheet="${esc(t.sheet||'')}" data-row="${row}" data-col="${esc(t.col||'')}" aria-pressed="${on?'true':'false'}"><span class="xbox" aria-hidden="true">${on?'✓':''}</span><span class="xcopy"><span class="xnm">${esc(item.name)}</span>${meta?`<span class="xmeta">${esc(meta)}</span>`:''}</span></button>`}
function displayBlocks(blocks){const out=[];(blocks||[]).forEach(b=>{if(!mixedTitle(b.title)){out.push(b);return}
const cardio=[],rest=[];(b.items||[]).forEach(item=>{if(extraSection((item.name||'')+' '+(item.meta||'')+' '+(item.note||''))==='cardio')cardio.push(item);else rest.push(item)});
const pack=(title,items)=>{if(!items.length)return;const columns=[];items.forEach(item=>(item.checks||[]).forEach(c=>{if(c.col&&columns.indexOf(c.col)<0)columns.push(c.col)}));columns.sort((a,c)=>WEEK.indexOf(a)-WEEK.indexOf(c));
out.push({id:b.id,title:title,kind:columns.length?'checks':b.kind,columns:columns,sheet:b.sheet,items:items})};
if(/\b(abs|core)\b/.test(String(b.title||'').toLowerCase()))pack('Abs',rest);else pack('Extras',rest);pack('Cardio',cardio)});return out}
function sectionCard(title,blocks,hideOff){if(!blocks.length)return '';if(hideOff&&!blocks.some(b=>b.kind==='checks'&&(b.columns||[]).indexOf(splitDay)>=0))return '';
let body='';blocks.forEach(b=>{if(b.kind==='checks'){const cols=b.columns||[],on=cols.indexOf(splitDay)>=0;if(!on){if(!hideOff&&cols.length)body+=`<p class="xwhen">${esc(shortTitle(b.title))} · ${esc(cols.join(', '))}</p>`;return}
const shown=(b.items||[]).map(item=>{const check=(item.checks||[]).find(c=>c.col===splitDay);if(!check)return '';check.sheet=item.sheet||b.sheet;check.row=item.row;check.name=item.name;return xRow(check,item)}).join('');
const todayItems=(b.items||[]).filter(item=>(item.checks||[]).some(c=>c.col===splitDay));const n=todayItems.filter(item=>{const c=(item.checks||[]).find(x=>x.col===splitDay);return c&&c.done}).length;
const head=shortTitle(b.title),repeat=head.toLowerCase()!==title.toLowerCase();
body+=`<div class="block">${repeat?`<div class="mh">${esc(head)}<span>${n}/${todayItems.length}</span></div>`:`<div class="xcount">${n} of ${todayItems.length}</div>`}${shown}</div>`;return}
const rows=(b.items||[]).map(item=>`<div class="xinfo"><b>${esc(item.name)}</b>${item.meta||item.note?`<small>${esc([item.meta,item.note].filter(Boolean).join(' · '))}</small>`:''}</div>`).join('');
body+=`<div class="block"><div class="mh">${esc(shortTitle(b.title))}</div>${rows}</div>`});
if(!String(body).trim())return '';return `<div class="card"><h2>${esc(title)}</h2>${body}</div>`}
function extrasHtml(blocks){const groups={abs:[],cardio:[],extra:[]};displayBlocks(blocks).forEach(b=>{(groups[extraSection(b.title)]||groups.extra).push(b)});
let html=sectionCard('Abs',groups.abs,false)+sectionCard('Cardio',groups.cardio,true)+sectionCard('Extras',groups.extra,false);
if(canEdit())html+=`<div class="card"><button type="button" class="btn wide" data-act="edit-extras">Edit extras</button></div>`;return html}
function findMark(sheet,row,col){row=+row;const plans=(splitData&&splitData.plans)||{};
for(const k of Object.keys(plans)){for(const r of (plans[k].rows||[])){if(r.sheet===sheet&&+r.row===row&&(r.col||'Done')===col)return r}}
for(const b of ((splitData&&splitData.extras&&splitData.extras.blocks)||[])){for(const item of (b.items||[])){if((item.sheet||b.sheet)!==sheet||+item.row!==row)continue;for(const c of (item.checks||[])){if(c.col===col){c.sheet=item.sheet||b.sheet;c.row=item.row;c.name=item.name;return c}}}}
return null}
function renderSplit(){if(mode!=='split'){paintHomeWorkout();return}paintChrome();
const today=todayKey();
document.querySelectorAll('#planSeg button').forEach(b=>b.classList.toggle('on',b.dataset.plan===plan));
$('splitDays').innerHTML=WEEK.map(d=>`<button type="button" data-act="day" data-day="${d}" class="${d===splitDay?'on':''}${d===today?' today':''}"><b>${d}</b>${d===today?'<small>Today</small>':''}</button>`).join('');
const sc=$('splitDays'),onBtn=sc.querySelector('.on');
if(onBtn&&sc.clientWidth)sc.scrollLeft=Math.max(0,onBtn.offsetLeft-(sc.clientWidth-onBtn.offsetWidth)/2);
const planData=splitData&&splitData.plans&&splitData.plans[plan];
$('splitBanner').textContent=planData&&planData.banner||'';
$('splitWhen').textContent=FULL[splitDay]+(splitDay===today?' · today':'');
if($('splitTools'))$('splitTools').innerHTML='';
if(!splitData||!planData){if(splitLoading&&!splitData){$('splitFocus').textContent=FULL[splitDay];$('splitMeta').textContent='';$('splitBody').innerHTML=skeletonHtml();return}
const deploy=splitErr==='deploy';$('splitFocus').textContent=deploy?'Needs a new version':'Couldn’t load';$('splitMeta').textContent='';
$('splitBody').innerHTML=`<div class="card"><div class="empty"><b>${deploy?'My Split needs a new web app version':'Couldn’t load the split'}</b>${esc(friendly(splitErr)||'Try again in a moment.')}</div><button type="button" class="btn wide" data-act="retry">Try again</button></div>`;return}
if($('splitTools'))$('splitTools').innerHTML=canEdit()?'<button type="button" class="btn wide addrow" data-act="edit-day">Edit day</button>':'';
const g=groupSplit(planData.rows)[splitDay];
let focus=g&&g.focus||FULL[splitDay],meta='',body='';
if(!g){focus=FULL[splitDay];body=`<div class="card"><div class="empty"><b>Nothing on ${esc(FULL[splitDay])}</b>${canEdit()?'Add a focus, then the exercises.':'This day is empty in the sheet.'}</div>${canEdit()?'<button type="button" class="btn wide addrow" data-act="add-ex">Add exercise</button>':''}</div>`}
else if(isRestDay(g)&&!canEdit()){focus=g.focus||'Rest';body=`<div class="card"><div class="empty"><b>Rest day</b>${esc(restCopy(g))}</div></div>`}
else if(isRestDay(g)){focus=g.focus||'Rest';body=`<div class="card"><div class="empty"><b>Rest day</b>${esc(restCopy(g))}</div></div>`+exerciseCard(g.exercises)}
else{const ex=g.exercises.filter(e=>!isRestName(e.name));const doneN=ex.filter(e=>e.done).length;meta=ex.length?doneN+' of '+ex.length+' done':'';
body=ex.length||canEdit()?exerciseCard(ex):`<div class="card"><div class="empty"><b>Nothing on ${esc(FULL[splitDay])}</b>This day is empty in the sheet.</div></div>`}
body+=extrasHtml(splitData.extras&&splitData.extras.blocks);
if(splitMsg)body=`<div class="card"><div class="empty bad"><b>${esc(splitMsg)}</b></div></div>`+body;
if(splitErr)body=`<div class="card"><div class="empty"><b>Couldn’t refresh</b>${esc(friendly(splitErr))}</div><button type="button" class="btn wide" data-act="retry">Try again</button></div>`+body;
$('splitFocus').textContent=focus;$('splitMeta').textContent=meta;$('splitBody').innerHTML=body}
function toggleMark(mark){if(!mark)return;const next=!mark.done;mark.done=next;if(next&&window.jimNative)callNative(()=>window.jimNative.onExerciseChecked());splitMsg='';renderSplit();
if(DEMO)return;
if(!view||!sameConn(view,cfg())){mark.done=!next;splitMsg='Connection changed. Reloading…';renderSplit();location.reload();return}
const id=rowId(mark);if(!acked.has(id))acked.set(id,!next);if(!confirmed.has(id))confirmed.set(id,!next);desired.set(id,next);
bumpMut();paintStatus();flushSave(mark,id,{url:view.url,key:view.key})}
function flushSave(mark,id,mine){if(queues.has(id))return;if(!saveAbort)saveAbort=new AbortController();
const job=(async()=>{try{while(acked.get(id)!==desired.get(id)){if(!sameConn(mine,cfg()))return;const want=desired.get(id);
const q='&action=splitDone&sheet='+encodeURIComponent(mark.sheet||'')+'&row='+encodeURIComponent(String(mark.row))+'&col='+encodeURIComponent(mark.col||'')+'&done='+(want?'1':'0')+'&expect='+encodeURIComponent(mark.name||'');
try{await api(q,mine,saveAbort.signal);if(!sameConn(mine,cfg()))return;acked.set(id,want);if(desired.get(id)!==want)continue;confirmed.set(id,want);splitMsg='';saveSplitCache();renderSplit()}
catch(e){if(!sameConn(mine,cfg())||e.name==='AbortError'||(e&&e.message==='account-changed'))return;if(desired.get(id)!==want)continue;mark.done=!!acked.get(id);desired.set(id,mark.done);splitMsg=jimBackend()==='supabase'?(e.message||'Could not save that check.'):(e.message==='unauthorized'?'Token rejected. Tap Change connection.':'Couldn’t save. That check was put back.');renderSplit();break}}}
finally{queues.delete(id);if(!holdUpdating)paintStatus();if(sameConn(mine,cfg())&&pendingCount()===0)loadSplit()}})();
queues.set(id,job)}
function loadSplit(){
if(DEMO){splitLoading=false;splitData=window.JIM_DEMO&&window.JIM_DEMO.split?coerceSplit(window.JIM_DEMO.split):null;splitErr=splitData?'':'Sample split is missing.';if(splitData)splitSavedAt=Date.now();renderSplit();return Promise.resolve('ok')}
if(!cfg().url){splitErr='Connect a sheet first.';splitLoading=false;renderSplit();return Promise.resolve('error')}
if(pendingCount()>0)return Promise.resolve('stale');
if(splitFlight)return splitFlight;
const ctrl=new AbortController();splitAbort=ctrl;
const job=fetchSplit(ctrl.signal).finally(()=>{if(splitFlight===job){splitFlight=null;if(splitAbort===ctrl)splitAbort=null}});
splitFlight=job;return job}
async function fetchSplit(signal){const n=++splitReq,rev=mutRev,mine=cfg(),had=!!splitData;
if(!had){splitLoading=true;splitErr='';renderSplit()}
try{const data=await api('&action=split',mine,signal);if(n!==splitReq||rev!==mutRev||!sameConn(mine,cfg()))return 'stale';
if(!data||!data.plans){splitErr='deploy';splitLoading=false;renderSplit();return 'error'}
if(pendingCount()>0){splitLoading=false;return 'stale'}
splitData=coerceSplit(data);splitLoading=false;splitErr='';splitSavedAt=Date.now();saveSplitCache();
renderSplit();if(mode==='split'&&!holdUpdating)paintStatus();return 'ok'}
catch(e){if(n!==splitReq||rev!==mutRev||!sameConn(mine,cfg())||e.name==='AbortError'||(e&&e.message==='account-changed'))return 'stale';splitLoading=false;splitErr=jimBackend()==='supabase'?(e.message||'Could not load'):(e.message==='unauthorized'?'Token rejected. Tap Change connection and check your token.':e.message==='timeout'?'timeout':e.message);renderSplit();return 'error'}}
function setMode(next){
if(next!=='home'&&next!=='nutrition'&&next!=='split'&&next!=='progress'&&next!=='profile')return;
if(mode===next){scrollTo(0,0);return}
mode=next;scrollTo(0,0);
if(!D){paintChrome();return}
if(mode==='home'||mode==='split')hydrateSplit();
if(mode==='split'&&DEMO){loadSplit();render();paintStatus();return}
render();
if(mode!=='split'){paintStatus();
if(mode==='home'){if(DEMO)loadSplit();else if(!splitFlight&&pendingCount()===0&&(!splitData||!splitSavedAt||Date.now()-splitSavedAt>=SPLIT_FRESH_MS))loadSplit()}
return}
if(!splitData&&!splitErr)splitLoading=true;renderSplit();paintStatus();
if(splitFlight||holdUpdating||pendingCount()>0||!splitData||!splitSavedAt||Date.now()-splitSavedAt>=SPLIT_FRESH_MS)loadSplit()}
async function api(extra,c,signal){if(DEMO)throw new Error('Demo mode does not contact a sheet');
if(jimBackend()==='supabase')return supabaseApi(extra,c,signal);
c=c||cfg();const u=c.url+'?api=1&key='+encodeURIComponent(c.key)+(extra||'');
const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),API_MS),onExt=()=>ctl.abort();
if(signal){if(signal.aborted)ctl.abort();else signal.addEventListener('abort',onExt)}
try{const r=await fetch(u,{redirect:'follow',signal:ctl.signal});const j=await r.json();if(!j.ok)throw new Error(j.error||'error');return j.data}
catch(e){if(e.name==='AbortError'){if(signal&&signal.aborted)throw e;throw new Error('timeout')}throw e}
finally{clearTimeout(timer);if(signal)signal.removeEventListener('abort',onExt)}}
function load(){if(DEMO||!cfg().url)return Promise.resolve('ok');if(dashFlight)return dashFlight;const ctrl=new AbortController();dashAbort=ctrl;
const job=fetchDash(ctrl.signal).finally(()=>{if(dashFlight===job){dashFlight=null;if(dashAbort===ctrl)dashAbort=null}});dashFlight=job;return job}
async function fetchDash(signal){const mine=cfg(),rev=dashRev;if(!holdUpdating&&mode!=='split')status('Updating…');let d;try{d=await api('',mine,signal);if(rev!==dashRev||!sameConn(mine,cfg()))return 'stale'}
catch(e){if(e&&e.message==='account-changed')return 'stale';if(!sameConn(mine,cfg())||e.name==='AbortError')return 'stale';dashNote=jimBackend()==='supabase'?(e.message||'Could not load'):(e.message==='unauthorized'?'Token rejected – tap Change connection':'Offline – showing saved data');if(!holdUpdating&&mode!=='split')status(dashNote);return 'error'}
const prevFood=D&&D.food;D=d;if(window.jimNative)callNative(()=>window.jimNative.onFoodData(prevFood,d.food,d.today));view=mine;
try{saveData(d)}catch(e){}
dashNote=updatedLabel(Date.now());if(!holdUpdating&&mode!=='split')status(dashNote);render();return 'ok'}
function hide(){const s=$('splash');if(!s)return;s.style.opacity=0;setTimeout(()=>s.remove(),380)}
function show(){$('setup').style.display='none';$('demoFail').style.display='none';$('app').style.display='block';paintBuild()}
function paintBuild(){let el=$('build');if(!el){const reset=$('reset');if(!reset||!reset.parentNode)return;el=document.createElement('p');el.id='build';el.className='fine';reset.parentNode.appendChild(el)}el.textContent=SHELL_V}
function reloadForShell(){if(DEMO)return;const stamp=Number(sessionStorage.getItem('jim_sw_reload')||0);if(Date.now()-stamp<15000)return;sessionStorage.setItem('jim_sw_reload',String(Date.now()));location.reload()}
function watchShell(){if(!('serviceWorker' in navigator)||!location.protocol.startsWith('http'))return;
const had=!!navigator.serviceWorker.controller;
navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)reloadForShell()});
navigator.serviceWorker.addEventListener('message',e=>{const d=e.data;if(d&&d.type==='shell-updated'&&d.version&&d.version!==SHELL_V)reloadForShell()});
const opts={updateViaCache:'none'};
navigator.serviceWorker.register('sw.js',opts).then(reg=>{if(reg&&reg.update)reg.update().catch(()=>{})}).catch(()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
const mask=u=>{const m=/\/s\/([^/]+)\/exec/.exec(u||'');return m?'…/s/'+m[1].slice(0,4)+'…'+m[1].slice(-4)+'/exec':''};
function setup(changing){paintConnect();const supa=jimBackend()==='supabase';const cur=supa?'':cfg().url;$('sUrl').value='';$('sKey').value='';$('sErr').textContent='';
if($('sSupaUrl')){$('sSupaUrl').value=LS.getItem('jim_supabase_url')||'';$('sSupaKey').value=LS.getItem('jim_supabase_anon_key')||'';$('sEmail').value=LS.getItem('jim_supabase_email')||'';$('sPass').value=''}
$('sCur').textContent=supa?(changing?'This signs out of Supabase on this phone. The Google Sheet is unchanged.':''):(changing&&cur?'This phone is connected to '+mask(cur)+'. Connecting a different link replaces it here.':'');
$('sCancel').style.display=changing&&cur?'block':'none';$('app').style.display='none';$('setup').style.display='block';scrollTo(0,0)}
let connTry=0,connCtl=null;
async function connectSupabase(){const url=$('sSupaUrl').value.trim(),key=$('sSupaKey').value.trim(),email=$('sEmail').value.trim(),password=$('sPass').value;
if(!url||!key||!email||!password){$('sErr').textContent='Fill in the project URL, the publishable key, your email, and your password.';return}
if(window.JIM_DATA_READY){try{await window.JIM_DATA_READY}catch(e){}}
if(!window.jimSupabase||!window.jimSupabase.signIn){$('sErr').textContent=(window.JIM_DATA_ERROR&&window.JIM_DATA_ERROR.message)||'Supabase did not load. Stay on the Google Sheet for now.';return}
$('sErr').textContent='Signing in…';$('sGo').disabled=true;
try{supaEpoch++;const session=await window.jimSupabase.signIn({url:url,anonKey:key,email:email,password:password});$('sPass').value='';
window.JIM_SUPABASE_USER=session&&session.user&&session.user.id||'';
const d=await supabaseApi('');if(!d)throw new Error('No data came back');D=d;sel=null;view=cfg();saveData(d);show();render();status('Connected');$('sErr').textContent=''}
catch(e){$('sErr').textContent=e.message||'Could not sign in'}
finally{$('sGo').disabled=false}}
function exKey(e){return (e&&e.id)||('row:'+(e&&e.sheet||'')+':'+(e&&e.row))}
function realId(id){return id&&String(id).indexOf('row:')!==0&&String(id).indexOf('tmp-')!==0&&String(id).indexOf('meal-')!==0&&String(id).indexOf('food-')!==0?id:''}
function uid(){try{if(crypto.randomUUID)return crypto.randomUUID()}catch(e){}return 'm'+Date.now()+Math.random().toString(16).slice(2)}
function preparePreview(){if(!EDIT_PREVIEW||!D)return;(D.food||[]).forEach(x=>{if(!x.id)x.id='meal-'+(tmpSeq++)});
if(!Array.isArray(D.library))D.library=[{id:'food-oats',name:'Overnight oats',brand:'Rolled oats',calories:340,protein:14,carbs:52,fat:8},{id:'food-chicken',name:'Chicken rice bowl',brand:'',calories:610,protein:48,carbs:72,fat:12}]}
function mealLine(x){const bits=[x.brand,x.servings!=1?x.servings+' serv':'',r0(x.p)+'P · '+r0(x.c)+'C · '+r0(x.f)+'F'].filter(Boolean).join(' · ');
const inner=`<div>${esc(x.item)}<small>${esc(bits)}</small></div><div>${r0(x.cal)}</div>`;
if(!canEdit()||!x.id)return `<div class="it">${inner}</div>`;
return `<button type="button" class="it mealbtn" data-act="meal" data-id="${esc(x.id)}">${inner}</button>`}
function mealOrder(a,b){const order=['Breakfast','Lunch','Dinner','Snack','Snacks','Drinks','Other'];return (order.indexOf(a)+99)%106-(order.indexOf(b)+99)%106}
function fatsecretNote(items){const ids=new Set(((D&&D.library)||[]).filter(f=>f.source==='fatsecret').map(f=>f.id));if(!ids.size||!(items||[]).some(meal=>ids.has(meal.foodId)))return '';return '<p class="attrib"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a> · <a href="https://platform.fatsecret.com/terms">fatsecret terms</a></p>'}
function mealsHtml(){const items=(D.food||[]).filter(x=>x.date===sel),groups={};items.forEach(x=>(groups[x.meal]=groups[x.meal]||[]).push(x));
if(!canEdit()){const names=Object.keys(groups).sort(mealOrder);return names.length?names.map(m=>`<div class="meal"><div class="mh">${esc(m)}<span>${r0(groups[m].reduce((a,x)=>a+x.cal,0))} cal</span></div>${groups[m].map(mealLine).join('')}</div>`).join(''):`<div class="empty"><b>${sel===D.today?'No meals yet today':'Nothing logged this day'}</b>Text JIM what you ate and it shows up here.</div>`}
const slots=['Breakfast','Lunch','Dinner','Snack'];Object.keys(groups).forEach(name=>{if(slots.indexOf(name)<0)slots.push(name)});slots.sort(mealOrder);
return slots.map(m=>{const rows=groups[m]||[],cal=rows.reduce((a,x)=>a+x.cal,0);return `<div class="meal"><div class="mh">${esc(m)}${rows.length?`<span>${r0(cal)} cal</span>`:''}</div>${rows.map(mealLine).join('')}<button type="button" class="btn wide addrow" data-act="log-food" data-meal="${esc(m)}">Add food</button></div>`}).join('')+fatsecretNote(items)}
function mergeCard(){if(!canEdit()||!window.JIM_FOOD)return '';const groups=window.JIM_FOOD.duplicateGroups(D.library||[],D.food||[]);const undo=D.undoMerge?'<button type="button" class="btn wide" data-act="undo-merge">Undo last merge</button>':'';if(!groups.length&&!undo)return '';const n=groups.reduce((a,g)=>a+g.duplicates.length,0);
return `<div class="card"><h2>Duplicate foods</h2><p class="hint">Same food was saved more than once. Review the list, then merge. Logged calories stay as they are. Archived foods stay in the database so you can undo.</p>${groups.length?`<button type="button" class="btn wide addrow" data-act="merge-foods">Review ${n} duplicate${n===1?'':'s'}</button>`:''}${undo}</div>`}
function exerciseCard(list){const rows=(list||[]).map(e=>{const rest=e.rest&&!dashy(e.rest)?'Rest '+e.rest:'';const btn=exBtn(e,(e.n?e.n+'  ':'')+e.name,e.sets&&!dashy(e.sets)?e.sets:'',[rest,e.notes].filter(Boolean).join(' · '));
if(!canEdit())return btn;return `<div class="exline">${btn}<button type="button" class="iconbtn" data-act="edit-ex" data-id="${esc(exKey(e))}">Edit</button></div>`}).join('');
const add=canEdit()?'<button type="button" class="btn wide addrow" data-act="add-ex">Add exercise</button>':'';
return `<div class="card"><h2>Exercises</h2>${rows||'<div class="empty">No exercises yet.</div>'}${add}</div>`}
function planRows(){return (splitData&&splitData.plans&&splitData.plans[plan]&&splitData.plans[plan].rows)||[]}
function daySlots(){const g=groupSplit(planRows())[splitDay];return g?g.exercises:[]}
function field(id,label,value,extra){return `<label for="${id}">${label}</label><input id="${id}" value="${esc(value==null?'':value)}" ${extra||''}>`}
function area(id,label,value){return `<label for="${id}">${label}</label><textarea id="${id}">${esc(value||'')}</textarea>`}
function chips(kind,options,selected){return `<div class="chips">${options.map(o=>`<button type="button" data-chip="${kind}" data-value="${esc(o.value)}" class="${selected.indexOf(o.value)>=0?'on':''}" aria-pressed="${selected.indexOf(o.value)>=0?'true':'false'}">${esc(o.label)}</button>`).join('')}</div>`}
function picked(kind){return [...document.querySelectorAll('#editorFields [data-chip="'+kind+'"].on')].map(b=>b.dataset.value)}
function val(id){const el=$(id);return el?String(el.value):''}
function openEditor(opts){editor=opts;$('editorTitle').textContent=opts.title;$('editorFields').innerHTML=opts.html;$('editorErr').textContent='';$('editorSave').textContent='Save';$('editorSave').dataset.confirm='';$('editorSave').disabled=false;$('editorDelete').hidden=!opts.onDelete;$('editorDelete').textContent='Delete';$('editor').hidden=false}
function closeEditor(){editor=null;const el=$('editor');if(el)el.hidden=true}
function askDelete(){if(!editor||!editor.onDelete)return;$('editorErr').textContent=editor.deleteNote||'Delete this? This can’t be undone.';$('editorSave').textContent='Delete';$('editorSave').dataset.confirm='1';$('editorDelete').hidden=true}
async function saveEditor(){if(!editor||editor.busy)return;if($('editorSave').dataset.confirm==='1'){editor.busy=true;try{await editor.onDelete()}finally{if(editor)editor.busy=false}return}
const body=editor.read();if(body&&body.error){$('editorErr').textContent=body.error;return}editor.busy=true;$('editorSave').disabled=true;try{await editor.commit(body)}finally{if($('editorSave'))$('editorSave').disabled=false;if(editor)editor.busy=false}}
async function commitDash(apply,body){if(!D)return;const prev=JSON.parse(JSON.stringify(D));apply();render();closeEditor();
if(jimBackend()!=='supabase'){dashNote='Sample data · nothing is saved';if(!holdUpdating&&mode!=='split')status(dashNote);return}
const rev=++editRev;bumpDash();try{const data=await supabaseApi(body);if(rev!==editRev)return;if(!data||!data.goals)throw new Error('Could not save');D=data;try{saveData(D)}catch(err){}dashNote=updatedLabel(Date.now());render();if(!holdUpdating&&mode!=='split')status(dashNote)}
catch(e){if(rev!==editRev||(e&&e.message==='account-changed'))return;D=prev;render();dashNote=(e&&e.message)||'Could not save. That change was put back.';if(!holdUpdating&&mode!=='split')status(dashNote)}}
async function commitSplit(apply,body){if(!splitData)return;const rev=++editRev;const prev=JSON.parse(JSON.stringify(splitData));apply();renderSplit();closeEditor();
if(jimBackend()!=='supabase'){status('Sample data · nothing is saved');return}
try{await waitSaves();if(rev!==editRev)return;bumpMut();const data=await supabaseApi(body);if(rev!==editRev)return;splitData=coerceSplit(data);splitErr='';splitMsg='';splitSavedAt=Date.now();saveSplitCache();renderSplit();if(mode==='split'&&!holdUpdating)paintStatus()}
catch(e){if(rev!==editRev||(e&&e.message==='account-changed'))return;splitData=prev;splitMsg=(e&&e.message)||'Could not save. That change was put back.';renderSplit()}}
function openGoal(){const g=D.goals||{};openEditor({title:'Goal',html:'<p class="hint">From today on. Earlier days keep the old goal. Set calories and protein yourself, for example 1,800 and 175g.</p>'+field('fCal','Calories',g.calories,'type="number" inputmode="decimal"')+field('fP','Protein (g)',g.protein,'type="number" inputmode="decimal"')+field('fC','Carbs (g)',g.carbs,'type="number" inputmode="decimal"')+field('fF','Fat (g)',g.fat,'type="number" inputmode="decimal"'),
read(){if(val('fCal')===''||val('fP')===''||val('fC')===''||val('fF')==='')return{error:'Fill in calories, protein, carbs, and fat'};return{op:'saveGoals',date:D.today,calories:val('fCal'),protein:val('fP'),carbs:val('fC'),fat:val('fF')}},
commit(body){return commitDash(()=>{D.goals=Object.assign({},D.goals,{calories:+body.calories||0,protein:+body.protein||0,carbs:+body.carbs||0,fat:+body.fat||0})},body)}})}
function slotSelect(current){const opts=['Breakfast','Lunch','Dinner','Snack'];if(current&&opts.indexOf(current)<0)opts.push(current);return `<label for="fMeal">Meal</label><select id="fMeal">${opts.map(s=>`<option${s===current?' selected':''}>${esc(s)}</option>`).join('')}</select>`}
function foodPicker(selected){const foods=(D&&D.library)||[];if(!foods.length)return '';return `<label for="fPick">Saved food</label><select id="fPick"><option value="">Type it in</option>${foods.map(f=>`<option value="${esc(f.id)}"${f.id===selected?' selected':''}>${esc(f.name)}</option>`).join('')}</select>`}
function scaleMeal(){if(!editor||!editor.per)return;const s=Number(val('fServ'))||1,food=editor.per;$('fCal').value=String(Math.round((+food.calories||0)*s));$('fP').value=String(Math.round((+food.protein||0)*s));$('fC').value=String(Math.round((+food.carbs||0)*s));$('fF').value=String(Math.round((+food.fat||0)*s))}
function openMeal(id){const row=id?(D.food||[]).find(x=>x.id===id):null;
openEditor({title:row?'Edit meal':'Add meal',foodId:row&&row.foodId||'',mutation:row?'':uid(),per:null,html:foodPicker(row&&row.foodId)+slotSelect(row?row.meal:'Breakfast')+field('fName','Food',row?row.item:'','')+field('fBrand','Brand',row?row.brand:'','')+field('fServ','Servings',row?row.servings:1,'type="number" inputmode="decimal" step="any"')+field('fCal','Calories',row?r0(row.cal):'','type="number" inputmode="decimal"')+field('fP','Protein (g)',row?r0(row.p):'','type="number" inputmode="decimal"')+field('fC','Carbs (g)',row?r0(row.c):'','type="number" inputmode="decimal"')+field('fF','Fat (g)',row?r0(row.f):'','type="number" inputmode="decimal"')+'<p class="hint">Calories and macros are the total for this log.</p>',
onDelete:row?function(){return commitDash(()=>{D.food=D.food.filter(x=>x.id!==row.id)},{op:'deleteMeal',id:realId(row.id)})}:null,
read(){const name=val('fName').trim();if(!name)return{error:'Name is required'};return{op:'saveMeal',id:realId(row&&row.id),date:(row&&row.date)||sel,meal:val('fMeal')||'Other',name:name,brand:val('fBrand').trim(),servings:val('fServ')||1,calories:val('fCal')||0,protein:val('fP')||0,carbs:val('fC')||0,fat:val('fF')||0,foodId:(editor&&editor.foodId)||'',clientMutationId:(editor&&editor.mutation)||''}},
commit(body){return commitDash(()=>{const next={id:(row&&row.id)||('tmp-'+body.clientMutationId),date:body.date,meal:body.meal,item:body.name,brand:body.brand,servings:+body.servings||1,cal:+body.calories||0,p:+body.protein||0,c:+body.carbs||0,f:+body.fat||0,foodId:body.foodId||''};const i=D.food.findIndex(x=>x.id===next.id);if(i>=0)D.food[i]=next;else D.food.push(next)},body)}})}
function openFood(id){const food=id?((D&&D.library)||[]).find(f=>f.id===id):null;
openEditor({title:food?'Edit food':'Add food',deleteNote:food?'Archive this food? It leaves My Foods. Meals you already logged keep their calories.':'',html:'<p class="hint">One serving. A meal can use more than one.</p>'+field('fName','Name',food?food.name:'','')+field('fBrand','Brand',food?food.brand:'','')+field('fCal','Calories',food?food.calories:'','type="number" inputmode="decimal"')+field('fP','Protein (g)',food?food.protein:'','type="number" inputmode="decimal"')+field('fC','Carbs (g)',food?food.carbs:'','type="number" inputmode="decimal"')+field('fF','Fat (g)',food?food.fat:'','type="number" inputmode="decimal"'),
onDelete:food?function(){return commitDash(()=>{D.library=(D.library||[]).filter(f=>f.id!==food.id)},{op:'deleteFood',id:realId(food.id)})}:null,
read(){const name=val('fName').trim();if(!name)return{error:'Name is required'};return{op:'saveFood',id:realId(food&&food.id),name:name,brand:val('fBrand').trim(),calories:val('fCal')||0,protein:val('fP')||0,carbs:val('fC')||0,fat:val('fF')||0}},
commit(body){return commitDash(()=>{D.library=D.library||[];const next={id:(food&&food.id)||('tmp-food-'+Date.now()),name:body.name,brand:body.brand,calories:+body.calories||0,protein:+body.protein||0,carbs:+body.carbs||0,fat:+body.fat||0};const i=D.library.findIndex(f=>f.id===next.id);if(i>=0)D.library[i]=next;else D.library.push(next)},body)}})}
function openDay(){const g=groupSplit(planRows())[splitDay];openEditor({title:FULL[splitDay],html:field('fFocus','Focus',g&&g.focus||'','placeholder="Push"')+'<p class="hint">'+esc(plan==='break'?'Break split':'Semester split')+'.</p>',
read(){const title=val('fFocus').trim();if(!title)return{error:'Focus is required'};return{op:'saveDay',mode:plan,day:splitDay,title:title}},
commit(body){return commitSplit(()=>{const slots=daySlots();if(!slots.length){planRows().push({sheet:plan==='break'?'Break Split':'Semester Split',row:9000+WEEK.indexOf(splitDay),col:'Done',day:splitDay,focus:body.title,n:'',name:'',sets:'',rest:'',notes:'',done:false});return}slots.forEach(e=>{e.focus=''});slots[0].focus=body.title;if(!normDay(slots[0].day))slots[0].day=splitDay},body)}})}
function findExercise(id){const modes=splitData&&splitData.plans||{};for(const key of Object.keys(modes)){for(const row of (modes[key].rows||[]))if(exKey(row)===id)return row}return null}
function applyOrder(slots,ids){const fields=['name','sets','rest','notes','n','done','id'];const bundles=new Map(slots.map(e=>[exKey(e),fields.reduce((o,f)=>{o[f]=e[f];return o},{})]));const next=ids.map(key=>bundles.get(key));if(next.some(x=>!x)||next.length!==slots.length)return;slots.forEach((e,i)=>fields.forEach(f=>{e[f]=next[i][f]}))}
function moveExercise(id,dir){const slots=daySlots(),keys=slots.map(exKey),i=keys.indexOf(id),j=i+dir;if(i<0||j<0||j>=keys.length)return;const next=keys.slice(),tmp=next[i];next[i]=next[j];next[j]=tmp;return commitSplit(()=>applyOrder(slots,next),{op:'reorderExercises',ids:next.map(realId).filter(Boolean)})}
function openExercise(id){const row=id?findExercise(id):null;const moves=row?'<div class="chips"><button type="button" data-move="-1">Move up</button><button type="button" data-move="1">Move down</button></div>':'';
openEditor({title:row?'Edit exercise':'Add exercise',moveId:row?exKey(row):'',html:field('fName','Exercise',row?row.name:'','')+field('fSets','Sets x reps',row&&!dashy(row.sets)?row.sets:'','placeholder="4x8-10"')+field('fRest','Rest',row&&!dashy(row.rest)?row.rest:'','placeholder="2 min"')+area('fNotes','Notes',row?row.notes:'')+moves,
onDelete:row?function(){return commitSplit(()=>{const rows=planRows(),at=rows.findIndex(r=>exKey(r)===exKey(row));if(at>=0)rows.splice(at,1)},{op:'deleteExercise',id:realId(exKey(row))})}:null,
read(){const name=val('fName').trim();if(!name)return{error:'Exercise is required'};return{op:'saveExercise',id:realId(row&&exKey(row)),mode:plan,day:splitDay,name:name,sets:val('fSets').trim(),rest:val('fRest').trim(),notes:val('fNotes').trim()}},
commit(body){return commitSplit(()=>{if(row){row.name=body.name;row.sets=body.sets;row.rest=body.rest;row.notes=body.notes;return}const rows=planRows(),max=rows.reduce((m,r)=>Math.max(m,+r.row||0),2),made={sheet:plan==='break'?'Break Split':'Semester Split',row:max+1,col:'Done',day:splitDay,focus:'',n:'',name:body.name,sets:body.sets,rest:body.rest,notes:body.notes,done:false},slots=daySlots();if(!slots.length)rows.push(made);else rows.splice(rows.indexOf(slots[slots.length-1])+1,0,made)},body)}})}
function allExtras(){const blocks=(splitData&&splitData.extras&&splitData.extras.blocks)||[],out=[];blocks.forEach(b=>(b.items||[]).forEach(item=>out.push({block:b,item:item})));return out}
function itemSection(block,item){if(!mixedTitle(block.title))return extraSection(block.title);if(extraSection((item.name||'')+' '+(item.meta||'')+' '+(item.note||''))==='cardio')return 'cardio';if(/\b(abs|core)\b/.test(String(block.title||'').toLowerCase()))return 'abs';return 'extra'}
function refreshColumns(){(splitData.extras.blocks||[]).forEach(b=>{if(b.kind==='info')return;const cols=[];(b.items||[]).forEach(item=>(item.checks||[]).forEach(c=>{if(c.col&&cols.indexOf(c.col)<0)cols.push(c.col)}));cols.sort((a,c)=>WEEK.indexOf(a)-WEEK.indexOf(c));b.columns=cols})}
function applyExtra(body){if(!splitData.extras)splitData.extras={banner:'',blocks:[]};const blocks=splitData.extras.blocks;let found=null,from=null;
if(body.localId){for(const b of blocks){found=(b.items||[]).find(it=>exKey(it)===body.localId);if(found){from=b;break}}}
const section=body.section==='abs'||body.section==='cardio'?body.section:'extra';
let dest=from&&itemSection(from,found)===section?from:blocks.find(b=>extraSection(b.title)===section&&b.kind!=='info'&&(section!=='extra'||/^(extras|other)$/i.test(String(b.title||'').trim())));
if(!dest){dest={id:'',title:section==='cardio'?'Cardio':section==='abs'?'Abs':'Extras',kind:'checks',columns:[],sheet:'Abs & Extras',items:[]};blocks.push(dest)}
const done={};if(found)(found.checks||[]).forEach(c=>{done[c.col]=!!c.done});const checks=(body.days||[]).map(d=>({col:d,done:!!done[d]}));
if(!found){let max=0;blocks.forEach(b=>(b.items||[]).forEach(it=>{max=Math.max(max,Number(it.row)||0)}));found={sheet:'Abs & Extras',row:max+1,name:body.name,meta:body.meta||'',note:body.note||'',checks:checks};(dest.items=dest.items||[]).push(found)}
else{found.name=body.name;found.meta=body.meta||'';found.note=body.note||'';if(Array.isArray(body.days)&&dest.kind!=='info')found.checks=checks;if(from!==dest){from.items=from.items.filter(it=>it!==found);(dest.items=dest.items||[]).push(found)}}
refreshColumns()}
function openExtras(){const rows=allExtras().map(({block,item})=>{const days=(item.checks||[]).map(c=>c.col).join(', '),section=itemSection(block,item),label=section==='cardio'?'Cardio':section==='abs'?'Abs':'Extras';return `<button type="button" class="it mealbtn" data-pick="${esc(exKey(item))}"><div>${esc(item.name)}<small>${esc(label+(days?' · '+days:''))}</small></div></button>`}).join('');
openEditor({title:'Extras',html:rows+'<button type="button" class="btn wide addrow" data-pick="new">Add extra</button>',read(){return{done:true}},commit(){closeEditor();return Promise.resolve()}})}
function moveExtra(id,dir){const hit=allExtras().find(x=>exKey(x.item)===id);if(!hit)return;const items=hit.block.items||[],keys=items.map(exKey),i=keys.indexOf(id),j=i+dir;if(i<0||j<0||j>=keys.length)return;const next=keys.slice(),tmp=next[i];next[i]=next[j];next[j]=tmp;
return commitSplit(()=>{const map=new Map(items.map(it=>[exKey(it),it]));hit.block.items=next.map(key=>map.get(key)).filter(Boolean)},{op:'reorderExtras',ids:next.map(realId).filter(Boolean)})}
function openExtra(id){const hit=id?allExtras().find(x=>exKey(x.item)===id):null,item=hit&&hit.item,block=hit&&hit.block,section=hit?itemSection(block,item):'extra',days=item?(item.checks||[]).map(c=>c.col):[splitDay],info=!!(block&&block.kind==='info');
openEditor({title:item?'Edit extra':'Add extra',localId:item?exKey(item):'',info:info,html:'<label>Section</label>'+chips('section',[{value:'abs',label:'Abs'},{value:'cardio',label:'Cardio'},{value:'extra',label:'Extras'}],[section])+field('fName','Name',item?item.name:'','')+field('fMeta','Detail',item?item.meta:'','placeholder="20 min · easy pace"')+area('fNotes','Note',item?item.note:'')+(info?'':'<label>Days</label>'+chips('day',WEEK.map(d=>({value:d,label:d})),days))+(item&&!info?'<div class="chips"><button type="button" data-move="-1">Move up</button><button type="button" data-move="1">Move down</button></div>':'')+'<p class="hint">Cardio only shows on the days you turn on.</p>',
onDelete:item?function(){return commitSplit(()=>{(splitData.extras.blocks||[]).forEach(b=>{b.items=(b.items||[]).filter(it=>exKey(it)!==exKey(item))});refreshColumns()},{op:'deleteExtra',id:realId(exKey(item))})}:null,
read(){const name=val('fName').trim();if(!name)return{error:'Name is required'};const sectionPick=picked('section')[0]||'extra';const keepInfo=editor&&editor.info&&sectionPick===section;return{op:'saveExtra',id:realId(item&&exKey(item)),localId:item?exKey(item):'',section:sectionPick,name:name,meta:val('fMeta').trim(),note:val('fNotes').trim(),days:keepInfo?null:picked('day')}},
commit(body){return commitSplit(()=>applyExtra(body),body)}})}
function foodApi(){return window.JIM_FOOD||null}
function scaledFood(food,qty){const s=Number(qty)||1;return{calories:Math.round((Number(food.calories)||0)*s),protein:Math.round((Number(food.protein)||0)*s*10)/10,carbs:Math.round((Number(food.carbs)||0)*s*10)/10,fat:Math.round((Number(food.fat)||0)*s*10)/10}}
function servingList(food){if(food.servings&&food.servings.length)return food.servings;return[{id:food.servingId||'',description:food.serving||'1 serving',grams:food.grams==null?null:food.grams,calories:Number(food.calories)||0,protein:Number(food.protein)||0,carbs:Number(food.carbs)||0,fat:Number(food.fat)||0}]}
function activeServing(food){const list=servingList(food);const index=Math.max(0,Math.min(foodFlow.servingIndex||0,list.length-1));return{list,index,serving:list[index]}}
function mineFoods(){return((D&&D.library)||[]).map(food=>({id:food.id,name:food.name,brand:food.brand||'',serving:food.serving||'1 serving',grams:food.grams,calories:Number(food.calories)||0,protein:Number(food.protein)||0,carbs:Number(food.carbs)||0,fat:Number(food.fat)||0,source:food.source&&food.source!=='manual'?food.source:'mine',sourceId:food.sourceId||'',servingId:food.servingId||'',verified:!!food.verified}))}
function currentFoodList(){const api=foodApi();const q=foodFlow.query||'';if(foodFlow.view==='results'&&foodFlow.results)return foodFlow.results.results||[];if(!api)return[];if(foodFlow.tab==='mine')return api.filterFoods(mineFoods(),q);return api.filterFoods(api.recentFoods(D.food||[],D.library||[]),q)}
function searchAttrib(payload,rows){const showFat=(payload&&payload.attribution&&payload.attribution.fatsecret)||(rows||[]).some(row=>row.source==='fatsecret');const showOff=(payload&&payload.attribution&&payload.attribution.openfoodfacts)||(rows||[]).some(row=>row.source==='openfoodfacts');let html='';if(showFat)html+='<p class="attrib"><a href="https://platform.fatsecret.com">Powered by fatsecret Platform API</a> · <a href="https://platform.fatsecret.com/terms">fatsecret terms</a>. Nutrition figures are not medical advice.</p>';if(showOff)html+='<p class="attrib">Product data from <a href="https://world.openfoodfacts.org">Open Food Facts</a> (Open Database).</p>';if(!html&&payload)html='<p class="hint">Nutrition figures are not medical advice.</p>';return html}
function foodLine(food,index){const api=foodApi();const source=foodFlow.view==='results'&&api?api.sourceLabel(food.source):'';const badge=food.verified?'<span class="badge">Verified</span>':'';const meta=[food.brand,source,r0(food.calories)+' cal',food.serving||'1 serving'].filter(Boolean).join(' · ');
return `<div class="foodline"><button type="button" class="foodmain" data-act="pick" data-i="${index}"><b>${esc(food.name)}${badge}</b><small>${esc(meta)}</small></button><button type="button" class="plus" data-act="quick" data-i="${index}" aria-label="Add ${esc(food.name)}">+</button></div>`}
function quickForm(){return '<p class="hint">Type the calories for this '+esc(foodFlow.meal)+'. Macros can stay blank.</p><label for="qaName">Name</label><input id="qaName" placeholder="Quick add" autocomplete="off"><label for="qaCal">Calories</label><input id="qaCal" type="number" inputmode="decimal" placeholder="0"><label for="qaP">Protein (g)</label><input id="qaP" type="number" inputmode="decimal" placeholder="0"><label for="qaC">Carbs (g)</label><input id="qaC" type="number" inputmode="decimal" placeholder="0"><label for="qaF">Fat (g)</label><input id="qaF" type="number" inputmode="decimal" placeholder="0"><button type="button" class="btn wide addrow" data-act="quick-save">Add to '+esc(foodFlow.meal)+'</button>'}
function foodListHtml(){if(foodFlow.tab==='quick'&&foodFlow.view!=='results')return quickForm();if(foodFlow.searching)return '<div class="empty">Searching…</div>';if(!foodApi())return '<div class="empty">Food search is still loading.</div>';const rows=currentFoodList();foodFlow.list=rows;const q=(foodFlow.query||'').trim();const searchRow=q&&foodFlow.view!=='results'?`<button type="button" class="searchall" data-act="search">Search all foods for “${esc(q)}”</button>`:'';const sample=foodFlow.view==='results'&&foodFlow.results&&foodFlow.results.sample?'<p class="hint">Sample results for this preview. A signed-in phone searches Open Food Facts, USDA, and fatsecret.</p>':'';const err=foodFlow.error?`<p class="bad">${esc(foodFlow.error)}</p>`:'';const empty=!rows.length?`<div class="empty">${q?'Nothing in your foods matches. Search all foods, or use Quick add.':(foodFlow.tab==='mine'?'No saved foods yet.':'Nothing logged yet. Search or use Quick add.')}</div>`:'';const attrib=foodFlow.view==='results'?searchAttrib(foodFlow.results,rows):searchAttrib(null,rows);return sample+err+searchRow+rows.map(foodLine).join('')+empty+attrib}
function foodShell(){const tabs=['recent','mine','quick'].map(id=>{const label=id==='recent'?'Recent':id==='mine'?'My Foods':'Quick add';const on=foodFlow.tab===id;return `<button type="button" data-act="tab" data-tab="${id}" class="${on?'on':''}" aria-pressed="${on?'true':'false'}">${label}</button>`}).join('');
return `<div class="foodsearch"><input id="foodQ" type="search" placeholder="Search your foods" aria-label="Search your foods" autocomplete="off" value="${esc(foodFlow.query||'')}"><button type="button" class="btn" data-act="search">Search</button></div><div class="ftabs" role="tablist">${tabs}</div><div id="foodList"></div>`}
function pickerHtml(){const food=foodFlow.pick;const pack=activeServing(food);const qty=foodFlow.qty||1;const macros=scaledFood(pack.serving,qty);const api=foodApi();const source=api?api.sourceLabel(food.source):'';const badge=food.verified?' <span class="badge">Verified</span>':'';const options=pack.list.length>1?`<label for="foodServing">Serving</label><select id="foodServing">${pack.list.map((s,i)=>`<option value="${i}"${i===pack.index?' selected':''}>${esc(s.description)} · ${r0(s.calories)} cal</option>`).join('')}</select>`:`<p class="hint">${esc(pack.serving.description||food.serving||'1 serving')}</p>`;const edit=food.id?`<button type="button" class="ghost link" data-act="edit-saved" data-id="${esc(food.id)}">Edit saved food</button>`:'';
return `<button type="button" class="ghost link" data-act="back">Back</button><h3 class="pickname">${esc(food.name)}${badge}</h3><p class="hint">${esc([food.brand,source].filter(Boolean).join(' · '))}</p>${options}<label for="foodQty">Number of servings</label><div class="stepper"><button type="button" data-act="qty" data-dir="-1" aria-label="Fewer servings">−</button><input id="foodQty" type="number" inputmode="decimal" step="any" value="${esc(qty)}"><button type="button" data-act="qty" data-dir="1" aria-label="More servings">+</button></div><div class="macrogrid"><div><b>${r0(macros.calories)}</b><span>cal</span></div><div><b>${macros.protein}</b><span>protein</span></div><div><b>${macros.carbs}</b><span>carbs</span></div><div><b>${macros.fat}</b><span>fat</span></div></div><button type="button" class="btn wide" data-act="add-picked">Add to ${esc(foodFlow.meal)}</button>${edit}${foodFlow.error?`<p class="bad">${esc(foodFlow.error)}</p>`:''}${searchAttrib(food.source==='fatsecret'||food.source==='openfoodfacts'?{attribution:{fatsecret:food.source==='fatsecret',openfoodfacts:food.source==='openfoodfacts'}}:null,[food])}`}
function mergeHtml(){const groups=foodFlow.groups||[];if(!groups.length)return '<p class="hint">No duplicate foods found.</p>';const blocks=groups.map((group,gi)=>{const keep=`<div class="foodmain"><b>Keep ${esc(group.canonical.name)}</b><small>${esc([group.canonical.brand,r0(group.canonical.calories)+' cal',(group.canonical.logs||0)+' logged'].filter(Boolean).join(' · '))}</small></div>`;const dups=group.duplicates.map((food,di)=>`<div class="foodline"><input type="checkbox" data-act="dup" data-g="${gi}" data-d="${di}"${food.checked===false?'':' checked'} aria-label="Archive ${esc(food.name)}"><span class="foodmain"><b>${esc(food.name)}</b><small>${esc([food.brand,r0(food.calories)+' cal',(food.logs||0)+' logged'].filter(Boolean).join(' · '))}</small></span><button type="button" class="keepbtn" data-act="keep" data-g="${gi}" data-d="${di}">Keep this one</button></div>`).join('');return `<div class="mergegroup">${keep}${dups}</div>`}).join('');
return `<p class="hint">Checked foods are archived. Their logs point at the one you keep. Calories already logged do not change. Nothing is deleted.</p>${blocks}${foodFlow.error?`<p class="bad">${esc(foodFlow.error)}</p>`:''}<button type="button" class="btn wide" data-act="do-merge">Merge selected</button>`}
function paintFood(focusSearch){if(!foodFlow||!$('foodBody'))return;const title=$('foodTitle'),body=$('foodBody');
if(foodFlow.view==='merge'){title.textContent='Merge duplicate foods';body.innerHTML=mergeHtml();return}
if(foodFlow.view==='pick'){title.textContent='Add to '+foodFlow.meal;body.innerHTML=pickerHtml();return}
title.textContent='Add to '+foodFlow.meal;if(!body.querySelector('#foodQ'))body.innerHTML=foodShell();else body.querySelectorAll('[data-act="tab"]').forEach(btn=>{const on=btn.dataset.tab===foodFlow.tab;btn.classList.toggle('on',on);btn.setAttribute('aria-pressed',on?'true':'false')});
const list=$('foodList');if(list)list.innerHTML=foodListHtml();if(focusSearch){const q=$('foodQ');if(q)q.focus()}}
function openFoodFlow(meal){closeEditor();foodFlow={meal:meal||'Snack',tab:'recent',query:'',view:'list',qty:1,servingIndex:0,results:null,error:'',searching:false,pick:null,list:[],groups:null,busy:false};$('foodFlow').hidden=false;paintFood(true)}
function closeFood(){foodFlow=null;const el=$('foodFlow');if(el)el.hidden=true}
function chosenServing(food){const pack=activeServing(food);return Object.assign({},food,{serving:pack.serving.description,grams:pack.serving.grams,calories:Number(pack.serving.calories)||0,protein:Number(pack.serving.protein)||0,carbs:Number(pack.serving.carbs)||0,fat:Number(pack.serving.fat)||0,servingId:pack.serving.id||food.servingId||''})}
function logPicked(food,qty){if(!food||!foodFlow||foodFlow.busy)return;const picked=chosenServing(food);const totals=scaledFood(picked,qty);const mutation=uid();const meal=foodFlow.meal;const external=picked.source==='openfoodfacts'||picked.source==='usda'||picked.source==='fatsecret';const known=realId(picked.id);let body;
if(known||external)body={op:'logFood',date:sel,meal,name:picked.name,brand:picked.brand||'',serving:picked.serving||'1 serving',grams:picked.grams,servings:qty,calories:picked.calories,protein:picked.protein,carbs:picked.carbs,fat:picked.fat,foodId:known,source:external?picked.source:'manual',sourceId:picked.sourceId||'',servingId:picked.servingId||'',verified:!!picked.verified,saveFood:true,clientMutationId:mutation};
else body={op:'saveMeal',date:sel,meal,name:picked.name,brand:picked.brand||'',servings:qty,calories:totals.calories,protein:totals.protein,carbs:totals.carbs,fat:totals.fat,foodId:'',clientMutationId:mutation};
foodFlow.busy=true;closeFood();return commitDash(()=>{D.food.push({id:'tmp-'+mutation,date:sel,meal,item:picked.name,brand:picked.brand||'',servings:Number(qty)||1,cal:totals.calories,p:totals.protein,c:totals.carbs,f:totals.fat,foodId:known||''})},body)}
function saveQuick(){if(!foodFlow||foodFlow.busy)return;const name=val('qaName').trim()||'Quick add';if(val('qaCal')===''){foodFlow.error='Calories are required';paintFood();return}const mutation=uid();const meal=foodFlow.meal;const body={op:'saveMeal',date:sel,meal,name,brand:'',servings:1,calories:val('qaCal')||0,protein:val('qaP')||0,carbs:val('qaC')||0,fat:val('qaF')||0,foodId:'',clientMutationId:mutation};foodFlow.busy=true;closeFood();return commitDash(()=>{D.food.push({id:'tmp-'+mutation,date:sel,meal,item:name,brand:'',servings:1,cal:+body.calories||0,p:+body.protein||0,c:+body.carbs||0,f:+body.fat||0,foodId:''})},body)}
async function runFoodSearch(){if(!foodFlow)return;const q=(foodFlow.query||'').trim();if(!q){foodFlow.error='Type a food name first';paintFood();return}foodFlow.error='';
if(EDIT_PREVIEW||!window.jimSupabase||typeof window.jimSupabase.searchFoods!=='function'){const api=foodApi();foodFlow.results=api?api.sampleSearch(q):{results:[],attribution:{},sample:true};foodFlow.view='results';foodFlow.searching=false;paintFood();return}
foodFlow.searching=true;foodFlow.view='results';paintFood();
try{const history=(foodApi()?foodApi().recentFoods(D.food||[],D.library||[]):[]).slice(0,30).map(food=>({name:food.name,brand:food.brand||''}));const data=await window.jimSupabase.searchFoods(q,history);if(!foodFlow)return;foodFlow.results=data||{results:[]};foodFlow.searching=false;const notes=[];const sources=data&&data.sources||{};if(sources.usda==='skipped')notes.push('USDA key is not set, so USDA was skipped.');if(sources.fatsecret==='skipped')notes.push('fatsecret keys are not set, so fatsecret was skipped.');if(data&&data.errors){if(data.errors.openfoodfacts)notes.push('Open Food Facts: '+data.errors.openfoodfacts);if(data.errors.usda)notes.push('USDA: '+data.errors.usda);if(data.errors.fatsecret)notes.push('fatsecret: '+data.errors.fatsecret)}foodFlow.error=notes.join(' ');paintFood()}
catch(e){if(!foodFlow)return;foodFlow.searching=false;foodFlow.error=(e&&e.message)||'Food search failed';paintFood()}}
function openMerge(){const api=foodApi();if(!api)return;const groups=api.duplicateGroups(D.library||[],D.food||[]).map(group=>({canonical:group.canonical,duplicates:group.duplicates.map(food=>Object.assign({checked:true},food))}));closeEditor();foodFlow={meal:'',view:'merge',groups,error:'',busy:false,tab:'recent',query:'',qty:1,servingIndex:0,results:null,list:[],pick:null};$('foodFlow').hidden=false;paintFood()}
function swapKeep(gi,di){const group=foodFlow.groups[gi];if(!group)return;const next=group.duplicates[di];if(!next)return;const old=Object.assign({checked:true},group.canonical);group.canonical=next;group.duplicates[di]=old;paintFood()}
async function doMerge(){if(!foodFlow||foodFlow.busy)return;const jobs=[];(foodFlow.groups||[]).forEach(group=>{const ids=group.duplicates.filter(food=>food.checked!==false).map(food=>realId(food.id)).filter(Boolean);if(ids.length)jobs.push({canonicalId:realId(group.canonical.id),duplicateIds:ids})});if(!jobs.length){foodFlow.error='Choose at least one food to archive.';paintFood();return}
const drop=new Set(jobs.flatMap(job=>job.duplicateIds));const kept=jobs[0].canonicalId;foodFlow.busy=true;closeFood();
if(jimBackend()!=='supabase'){D.library=(D.library||[]).filter(food=>!drop.has(food.id));(D.food||[]).forEach(meal=>{if(drop.has(meal.foodId))meal.foodId=kept});D.undoMerge='preview';render();dashNote='Sample data · nothing is saved';if(!holdUpdating&&mode!=='split')status(dashNote);return}
status('Merging…');try{let data=null;for(const job of jobs){data=await supabaseApi({op:'mergeFoods',canonicalId:job.canonicalId,duplicateIds:job.duplicateIds})}if(!data||!data.goals)throw new Error('Could not merge');D=data;try{saveData(D)}catch(err){}dashNote=updatedLabel(Date.now());render();if(!holdUpdating&&mode!=='split')status(dashNote)}
catch(e){dashNote=(e&&e.message)||'Could not merge. Nothing was deleted.';if(!holdUpdating&&mode!=='split')status(dashNote);render()}}
async function undoMerge(){const id=D&&D.undoMerge;if(!id||id==='preview'){dashNote='Sample data · nothing is saved';if(!holdUpdating)status(dashNote);return}status('Undoing merge…');try{const data=await supabaseApi({op:'undoFoodMerge',id});if(!data||!data.goals)throw new Error('Could not undo');D=data;try{saveData(D)}catch(err){}dashNote=updatedLabel(Date.now());render();if(!holdUpdating&&mode!=='split')status(dashNote)}catch(e){dashNote=(e&&e.message)||'Could not undo';if(!holdUpdating)status(dashNote)}}
function armFoodPreview(){if(foodPreviewArmed||!EDIT_PREVIEW||!/[?&]foodscreen=/.test(location.search))return;foodPreviewArmed=true;const start=Date.now();const timer=setInterval(()=>{if(!window.JIM_FOOD&&Date.now()-start<3000)return;clearInterval(timer);if(!window.JIM_FOOD||!D)return;const screen=new URLSearchParams(location.search).get('foodscreen')||'recent';openFoodFlow('Breakfast');if(screen==='search'||screen==='serving'){foodFlow.query='shake';foodFlow.results=window.JIM_FOOD.sampleSearch('shake');foodFlow.view=screen==='serving'?'pick':'results';if(screen==='serving'){foodFlow.pick=(foodFlow.results.results||[])[0];foodFlow.qty=1;foodFlow.servingIndex=0}paintFood();const box=$('foodQ');if(box)box.value=foodFlow.query||''}},30)}
$('editorScrim').onclick=closeEditor;$('editorCancel').onclick=closeEditor;$('editorSave').onclick=saveEditor;$('editorDelete').onclick=askDelete;
if($('foodScrim'))$('foodScrim').onclick=closeFood;
if($('foodBody')){$('foodBody').onclick=e=>{if(!foodFlow)return;const t=e.target.closest('[data-act]');if(!t)return;const act=t.dataset.act;
if(act==='tab'){foodFlow.tab=t.dataset.tab||'recent';foodFlow.view='list';foodFlow.error='';paintFood();return}
if(act==='search'){runFoodSearch();return}
if(act==='pick'){const food=(foodFlow.list||[])[+t.dataset.i];if(!food)return;foodFlow.pick=food;foodFlow.view='pick';foodFlow.qty=1;foodFlow.servingIndex=0;foodFlow.error='';paintFood();return}
if(act==='quick'){const food=(foodFlow.list||[])[+t.dataset.i];if(food)logPicked(food,1);return}
if(act==='back'){foodFlow.view=foodFlow.results?'results':'list';foodFlow.error='';paintFood();return}
if(act==='qty'){const next=Math.round(((Number(foodFlow.qty)||1)+Number(t.dataset.dir))*100)/100;foodFlow.qty=next<0.25?0.25:next>99?99:next;paintFood();return}
if(act==='add-picked'){logPicked(foodFlow.pick,Number($('foodQty')&&$('foodQty').value)||foodFlow.qty||1);return}
if(act==='edit-saved'){const id=t.dataset.id;closeFood();openFood(id);return}
if(act==='quick-save'){saveQuick();return}
if(act==='dup'){const food=foodFlow.groups[+t.dataset.g]&&foodFlow.groups[+t.dataset.g].duplicates[+t.dataset.d];if(food)food.checked=t.checked;return}
if(act==='keep'){swapKeep(+t.dataset.g,+t.dataset.d);return}
if(act==='do-merge')doMerge()};
$('foodBody').oninput=e=>{if(!foodFlow)return;if(e.target.id==='foodQ'){foodFlow.query=e.target.value;if(foodFlow.view==='results'){foodFlow.view='list';foodFlow.results=null}foodFlow.error='';const list=$('foodList');if(list)list.innerHTML=foodListHtml();return}if(e.target.id==='foodQty'){const n=Number(e.target.value);if(n>0&&n<=99)foodFlow.qty=n;const grid=document.querySelector('#foodBody .macrogrid');if(grid&&foodFlow.pick){const pack=activeServing(foodFlow.pick);const m=scaledFood(pack.serving,foodFlow.qty||1);grid.innerHTML=`<div><b>${r0(m.calories)}</b><span>cal</span></div><div><b>${m.protein}</b><span>protein</span></div><div><b>${m.carbs}</b><span>carbs</span></div><div><b>${m.fat}</b><span>fat</span></div>`}}};
$('foodBody').onchange=e=>{if(!foodFlow)return;if(e.target.id==='foodServing'){foodFlow.servingIndex=+e.target.value||0;paintFood()}};
$('foodBody').onkeydown=e=>{if(e.key==='Enter'&&e.target.id==='foodQ'){e.preventDefault();runFoodSearch()}}}
$('editorFields').onclick=e=>{const chip=e.target.closest('[data-chip]');if(chip){if(chip.dataset.chip==='section'){chip.parentElement.querySelectorAll('[data-chip="section"]').forEach(b=>{b.classList.remove('on');b.setAttribute('aria-pressed','false')});chip.classList.add('on');chip.setAttribute('aria-pressed','true')}else{chip.classList.toggle('on');chip.setAttribute('aria-pressed',chip.classList.contains('on')?'true':'false')}return}
const pick=e.target.closest('[data-pick]');if(pick){if(pick.dataset.pick==='new')openExtra(null);else openExtra(pick.dataset.pick);return}
const move=e.target.closest('[data-move]');if(move&&editor){const dir=+move.dataset.move;if(editor.localId)moveExtra(editor.localId,dir);else if(editor.moveId)moveExercise(editor.moveId,dir)}};
$('editorFields').onchange=e=>{if(!editor)return;if(e.target.id==='fPick'){const food=((D&&D.library)||[]).find(f=>f.id===e.target.value);editor.foodId=food?food.id:'';editor.per=food||null;if(!food)return;$('fName').value=food.name;if($('fBrand'))$('fBrand').value=food.brand||'';scaleMeal()}if(e.target.id==='fServ')scaleMeal()};
if($('pickSheet'))$('pickSheet').onclick=()=>chooseBackend('sheet');
if($('pickSupabase'))$('pickSupabase').onclick=()=>chooseBackend('supabase');
$('sGo').onclick=async()=>{if(DEMO)return;if(jimBackend()==='supabase'){await connectSupabase();return}const c={url:$('sUrl').value.trim(),key:$('sKey').value.trim()};
if(!/^https:\/\/script\.google\.com\/.+\/exec$/.test(c.url)){$('sErr').textContent='That doesn’t look like an Apps Script web app link. It should start with https://script.google.com/ and end in /exec.';return}
if(!c.key){$('sErr').textContent='Paste the token from your own setupToken step.';return}
if(connCtl)connCtl.abort();connCtl=new AbortController();const ctl=connCtl,tryId=++connTry;
$('sErr').textContent='Connecting…';$('sGo').disabled=true;
try{const d=await api('',c,ctl.signal);if(tryId!==connTry)return;const changed=!sameConn(cfg(),c);
if(changed)resetFlights();
LS.setItem('jim_url',c.url);LS.setItem('jim_key',c.key);
D=d;sel=null;view={url:c.url,key:c.key};try{LS.setItem('jim_data',JSON.stringify(D))}catch(err){}dashNote='Connected';show();render();status('Connected');$('sErr').textContent='';if(mode==='split'){splitLoading=!splitData;renderSplit()}loadSplit()}
catch(e){if(tryId!==connTry||e.name==='AbortError')return;$('sErr').textContent=(e.message==='unauthorized'?'Token rejected. ':'Could not connect ('+e.message+'). ')+'Check that the link and token are both from your own sheet, and that the deployment’s access is set to Anyone.'}
finally{if(tryId===connTry)$('sGo').disabled=false}};
$('sCancel').onclick=()=>{connTry++;if(connCtl){connCtl.abort();connCtl=null}$('sGo').disabled=false;show();if(mode==='split')hydrateSplit();render();if(mode==='split'){renderSplit();paintStatus()}};
$('reset').onclick=()=>{if(DEMO){location.href=location.pathname;return}
if(jimBackend()==='supabase'){const done=window.jimSupabase&&window.jimSupabase.signOut?window.jimSupabase.signOut():Promise.resolve();Promise.resolve(done).finally(()=>{clearSupaCache();splitErr='';splitMsg='';setup(true)});return}
splitData=null;splitErr='';splitMsg='';setup(true)};
$('prev').onclick=()=>{sel=shift(sel,-1);render()};$('next').onclick=()=>{if(sel<D.today){sel=shift(sel,1);render()}};
$('ref').onclick=beginRefresh;
$('tabbar').onclick=e=>{const b=e.target.closest('button[data-mode]');if(!b)return;setMode(b.dataset.mode)};
function showEntry(which){const box=$('homeEntry');if(!box)return;const same=!box.hidden&&box.dataset.which===which;box.dataset.which=which;box.hidden=same;
if($('qaWeight'))$('qaWeight').hidden=which!=='weight';if($('qaWater'))$('qaWater').hidden=which!=='water';
if($('logWater'))$('logWater').classList.toggle('on',!same&&which==='water');if($('logWeight'))$('logWeight').classList.toggle('on',!same&&which==='weight');
if(!same){const inp=$(which==='weight'?'qW':'qH');if(inp)inp.focus()}}
if($('logFood'))$('logFood').onclick=()=>{if(canEdit())openFoodFlow('Snack');else setMode('nutrition')};
if($('logWater'))$('logWater').onclick=()=>showEntry('water');
if($('logWeight'))$('logWeight').onclick=()=>showEntry('weight');
if($('homeProfile'))$('homeProfile').onclick=()=>setMode('profile');
$('splitView').onclick=e=>{const t=e.target.closest('[data-act]');if(!t)return;const act=t.dataset.act;
if(act==='plan'){plan=t.dataset.plan==='break'?'break':'semester';LS.setItem('jim_split_plan',plan);splitMsg='';renderSplit();return}
if(act==='day'){splitDay=t.dataset.day;splitMsg='';renderSplit();return}
if(act==='retry'){splitErr='';loadSplit();return}
if(act==='edit-day'){openDay();return}
if(act==='add-ex'){openExercise(null);return}
if(act==='edit-ex'){openExercise(t.dataset.id);return}
if(act==='edit-extras'){openExtras();return}
if(act==='done')toggleMark(findMark(t.dataset.sheet,t.dataset.row,t.dataset.col))};
$('dash').addEventListener('click',e=>{const t=e.target.closest('[data-act]');if(!t)return;const act=t.dataset.act;
if(act==='start-workout'){setMode('split');return}if(!canEdit())return;
if(act==='goal')openGoal();else if(act==='add-meal')openMeal(null);else if(act==='meal')openMeal(t.dataset.id);else if(act==='add-food')openFood(null);else if(act==='food')openFood(t.dataset.id);else if(act==='log-food')openFoodFlow(t.dataset.meal||'Snack');else if(act==='merge-foods')openMerge();else if(act==='undo-merge')undoMerge()});
$('week').onclick=e=>{const c=e.target.closest('.col');if(c){sel=c.dataset.k;render()}};
document.querySelectorAll('.qa button').forEach(b=>b.onclick=async()=>{const f=b.dataset.f,inp=f==='weight'?$('qW'):$('qH'),v=parseFloat(inp.value);if(!v)return;
if(DEMO){$('msg').textContent='Demo mode – nothing is saved';inp.value='';return}
if(!sameConn(view,cfg())){$('msg').textContent='Connection changed. Reloading…';location.reload();return}
const mine={url:view.url,key:view.key},rev=dashRev;
$('msg').textContent='Saving…';try{const d=await api('&action=add&date='+sel+'&field='+f+'&value='+v,mine);if(rev!==dashRev||!sameConn(mine,cfg())){if(!sameConn(mine,cfg()))location.reload();return}D=d;saveData(d);inp.value='';$('msg').textContent=f==='weight'?'Weight logged ✓':'Water added ✓';render()}catch(e){if(e&&e.message==='account-changed')return;$('msg').textContent='Could not save: '+e.message}});
function rollClock(){const day=todayKey(),wk=weekKey(new Date());let moved=false;if(day!==todaySeen){if(splitDay===todaySeen)splitDay=day;todaySeen=day;moved=true}if(wk!==seenWeek){seenWeek=wk;if(splitData){stripDoneFlags(splitData);desired.clear();confirmed.clear();acked.clear();moved=true;saveSplitCache()}}if(moved)renderSplit()}
document.addEventListener('visibilitychange',()=>{if(document.hidden||DEMO)return;rollClock();load();if(mode==='split'||mode==='home')loadSplit()});setInterval(()=>{if(!document.hidden&&!DEMO){load();if(mode==='split'||mode==='home')loadSplit()}},60000);
addEventListener('storage',e=>{if(DEMO)return;if(e.key==='jim_url'||e.key==='jim_key')location.reload()});
paintBuild();
watchShell();
// boot: sample mode for previews (?demo=1), cached data instantly, then refresh
if(DEMO){const go=()=>{if(!window.JIM_DEMO){$('setup').style.display='none';$('app').style.display='none';$('demoFail').style.display='block';setTimeout(hide,200);return}D=window.JIM_DEMO;show();render();loadSplit();dashNote='Sample data · demo mode';status(dashNote);$('reset').textContent='Exit demo';setTimeout(hide,200)};
$('demoRetry').onclick=()=>location.reload();$('demoExit').onclick=()=>{location.href=location.pathname};
if(window.JIM_DEMO)go();else{const sc=document.createElement('script');sc.src='demo.js';sc.onload=sc.onerror=go;document.head.appendChild(sc)}return}
function bootSheet(){const cached=readDash();
if(!cfg().url){setup(false);setTimeout(hide,500);return}
show();hydrateSplit();const food=load();loadSplit();
if(cached){view=cfg();D=cached;const t=iso(new Date());if(D.today!==t)D.today=t;render();setTimeout(hide,250)}else food.finally(()=>setTimeout(hide,150))}
async function bootSupabase(){try{if(window.JIM_DATA_READY)await window.JIM_DATA_READY;const uid=window.jimSupabase&&window.jimSupabase.userId?await window.jimSupabase.userId():'';
window.JIM_SUPABASE_USER=uid||'';if(!uid){setup(false);setTimeout(hide,500);return}show();hydrateSplit();
const cached=LS.getItem(supaCacheKey());if(cached){try{const parsed=JSON.parse(cached);if(validDash(parsed)){D=parsed;view=cfg();render()}}catch(e){}}
const epoch=supaEpoch;const d=await supabaseApi('');if(epoch!==supaEpoch)return;D=d;view=cfg();saveData(d);dashNote=updatedLabel(Date.now());render();status(dashNote);setTimeout(hide,250);loadSplit()}
catch(e){if(e&&e.message==='account-changed')return;setup(false);$('sErr').textContent=e.message||'Could not reach Supabase';setTimeout(hide,500)}}
function start(){if(jimBackend()==='supabase'){bootSupabase();return}bootSheet()}
const ready=window.JIM_DATA_READY;
if(ready&&typeof ready.then==='function')Promise.race([ready,new Promise(r=>setTimeout(r,2000))]).then(start);else start();
})();
