(function(){
const $=id=>document.getElementById(id),LS=localStorage;
let D=null,sel=null,mode='dash',splitData=null,splitErr='',splitMsg='',splitLoading=false,splitReq=0,pendingN=0;
const ticks=new Map();
const DEMO=/[?&]demo=1\b/.test(location.search);
const WEEK=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const FULL={Mon:'Monday',Tue:'Tuesday',Wed:'Wednesday',Thu:'Thursday',Fri:'Friday',Sat:'Saturday',Sun:'Sunday'};
let plan=LS.getItem('jim_split_plan')==='break'?'break':'semester';
let splitDay=WEEK[(new Date().getDay()+6)%7];
const cfg=()=>({url:LS.getItem('jim_url'),key:LS.getItem('jim_key')});
let view=cfg();
const sameConn=(a,b)=>!!a&&!!b&&a.url===b.url&&a.key===b.key;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=k=>{const[a,b,c]=k.split('-').map(Number);return new Date(a,b-1,c)};
const shift=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return iso(d)};
const r0=n=>Math.round(n||0),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function ring(svg,size,stroke,frac,color,inner){const r=(size-stroke)/2,C=2*Math.PI*r,f=Math.max(0,Math.min(frac,1));
svg.setAttribute('viewBox',`0 0 ${size} ${size}`);svg.innerHTML=`<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#ffffff14" stroke-width="${stroke}"/>
<circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-f)}" transform="rotate(-90 ${size/2} ${size/2})" style="transition:stroke-dashoffset .6s"/>${inner||''}`}
function totals(k){return D.food.filter(x=>x.date===k).reduce((a,x)=>(a.cal+=x.cal,a.p+=x.p,a.c+=x.c,a.f+=x.f,a),{cal:0,p:0,c:0,f:0})}
function render(){if(!D)return;sel=sel||D.today;const g=D.goals,t=totals(sel);
const dd=parse(sel);if(mode!=='split'){$('dlabel').firstChild.nodeValue=sel===D.today?'Today':sel===shift(D.today,-1)?'Yesterday':dd.toLocaleDateString('en-US',{weekday:'long'});
$('dsub').textContent=dd.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}$('next').disabled=sel>=D.today;
const left=g.calories-t.cal;$('left').textContent=r0(left).toLocaleString();$('left').style.color=left<0?'#ff8a8a':'';
$('goal').textContent=g.calories.toLocaleString();$('eaten').textContent=r0(t.cal).toLocaleString();$('pct').textContent=r0(t.cal/g.calories*100)+'%';
ring($('calRing'),132,14,t.cal/g.calories,'url(#gr)','<defs><linearGradient id="gr"><stop offset="0" stop-color="#8ecbff"/><stop offset="1" stop-color="#4fa8ff"/></linearGradient></defs>');
$('macros').innerHTML=[['Protein','p','protein','var(--p)'],['Carbs','c','carbs','var(--c)'],['Fat','f','fat','var(--f)']].map(([n,k,gk,col],i)=>`<div><svg id="m${i}" width="84" height="84"></svg><b>${r0(t[k])}<span> / ${g[gk]}g</span></b><span>${n} · ${Math.max(0,r0(g[gk]-t[k]))}g left</span></div>`).join('');
[['p','protein','#ff5f8f'],['c','carbs','#ffd166'],['f','fat','#7ae7c7']].forEach(([k,gk,col],i)=>ring($('m'+i),84,10,t[k]/g[gk],col,`<text x="42" y="46" text-anchor="middle" style="font-size:13px;fill:#f2f6ff;font-weight:700">${r0(t[k]/g[gk]*100)}%</text>`));
const order=['Breakfast','Lunch','Dinner','Snack','Snacks','Drinks','Other'],items=D.food.filter(x=>x.date===sel),groups={};
items.forEach(x=>(groups[x.meal]=groups[x.meal]||[]).push(x));
const names=Object.keys(groups).sort((a,b)=>(order.indexOf(a)+99)%106-(order.indexOf(b)+99)%106);
$('meals').innerHTML=names.length?names.map(m=>`<div class="meal"><div class="mh">${esc(m)}<span>${r0(groups[m].reduce((a,x)=>a+x.cal,0))} cal</span></div>${groups[m].map(x=>`<div class="it"><div>${esc(x.item)}<small>${esc([x.brand,x.servings!=1?x.servings+' serv':'',r0(x.p)+'P · '+r0(x.c)+'C · '+r0(x.f)+'F'].filter(Boolean).join(' · '))}</small></div><div>${r0(x.cal)}</div></div>`).join('')}</div>`).join(''):`<div class="empty"><b>${sel===D.today?'No meals yet today':'Nothing logged this day'}</b>Text JIM what you ate and it shows up here.</div>`;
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
${w.map((x,i)=>`<circle cx="${X(i)}" cy="${Y(x.weight)}" r="3" fill="#8ecbff"/>`).join('')}<text x="10" y="${H-4}">${w[0].date.slice(5)}</text><text x="${W-10}" y="${H-4}" text-anchor="end">${w[w.length-1].date.slice(5)}</text></svg>`}paintChrome()}
function status(s){$('status').textContent=s}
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
function paintChrome(){const split=mode==='split';
$('tabDash').classList.toggle('on',!split);$('tabSplit').classList.toggle('on',split);
$('tabDash').setAttribute('aria-pressed',String(!split));$('tabSplit').setAttribute('aria-pressed',String(split));
$('dash').style.display=split?'none':'block';$('splitView').style.display=split?'block':'none';
$('prev').style.visibility=split?'hidden':'visible';$('next').style.visibility=split?'hidden':'visible';
if(split){$('dlabel').firstChild.nodeValue='My Split';$('dsub').textContent=plan==='break'?'Break split':'Semester split'}}
function exBtn(t,title,primary,secondary){const row=Number(t.row);if(!Number.isFinite(row))return '';const on=!!t.done;
return `<button type="button" class="ex${on?' on':''}" data-act="done" data-sheet="${esc(t.sheet||'')}" data-row="${row}" data-col="${esc(t.col||'')}" aria-pressed="${on?'true':'false'}"><span class="box">${on?'✓':''}</span><span class="copy"><span class="nm">${esc(title)}</span>${primary?`<span class="rx">${esc(primary)}</span>`:''}${secondary?`<span class="meta">${esc(secondary)}</span>`:''}</span></button>`}
function extrasHtml(blocks){if(!blocks||!blocks.length)return '';
const parts=blocks.map(b=>{if(b.kind==='checks'){const cols=b.columns||[];if(cols.indexOf(splitDay)<0)return `<p class="sub">${esc(shortTitle(b.title))} is on ${esc(cols.join(', '))}.</p>`;
const items=b.items||[],rows=items.map(item=>{const check=(item.checks||[]).find(c=>c.col===splitDay);if(!check)return '';
check.sheet=item.sheet||b.sheet;check.row=item.row;check.name=item.name;return exBtn(check,item.name,'',[item.meta,item.note].filter(Boolean).join(' · '))}).join('');
const n=items.filter(item=>{const c=(item.checks||[]).find(x=>x.col===splitDay);return c&&c.done}).length;
return `<div class="block"><div class="mh">${esc(shortTitle(b.title))}<span>${n}/${items.length}</span></div>${rows}</div>`}
const rows=(b.items||[]).map(item=>`<div class="it"><div>${esc(item.name)}${item.meta||item.note?`<small>${esc([item.meta,item.note].filter(Boolean).join(' · '))}</small>`:''}</div></div>`).join('');
return `<div class="block"><div class="mh">${esc(shortTitle(b.title))}</div>${rows}</div>`}).join('');
return `<div class="card"><h2>Extras</h2>${parts}</div>`}
function findMark(sheet,row,col){row=+row;const plans=(splitData&&splitData.plans)||{};
for(const k of Object.keys(plans)){for(const r of (plans[k].rows||[])){if(r.sheet===sheet&&+r.row===row&&(r.col||'Done')===col)return r}}
for(const b of ((splitData&&splitData.extras&&splitData.extras.blocks)||[])){for(const item of (b.items||[])){if((item.sheet||b.sheet)!==sheet||+item.row!==row)continue;for(const c of (item.checks||[])){if(c.col===col){c.sheet=item.sheet||b.sheet;c.row=item.row;c.name=item.name;return c}}}}
return null}
function renderSplit(){if(mode!=='split')return;paintChrome();
const today=todayKey();
document.querySelectorAll('#planSeg button').forEach(b=>b.classList.toggle('on',b.dataset.plan===plan));
$('splitDays').innerHTML=WEEK.map(d=>`<button type="button" data-act="day" data-day="${d}" class="${d===splitDay?'on':''}${d===today?' today':''}"><b>${d}</b>${d===today?'<small>Today</small>':''}</button>`).join('');
const sc=$('splitDays'),onBtn=sc.querySelector('.on');
if(onBtn&&sc.clientWidth)sc.scrollLeft=Math.max(0,onBtn.offsetLeft-(sc.clientWidth-onBtn.offsetWidth)/2);
const planData=splitData&&splitData.plans&&splitData.plans[plan];
$('splitBanner').textContent=planData&&planData.banner||'';
$('splitWhen').textContent=FULL[splitDay]+(splitDay===today?' · today':'');
if(splitLoading&&!splitData){$('splitFocus').textContent='Loading…';$('splitMeta').textContent='';$('splitBody').innerHTML='<div class="card"><div class="empty"><b>Loading today’s split…</b>Reading the sheet.</div></div>';return}
if(!splitData||!planData){const deploy=splitErr==='deploy';$('splitFocus').textContent=deploy?'Needs a new version':'Couldn’t load';$('splitMeta').textContent='';
$('splitBody').innerHTML=`<div class="card"><div class="empty"><b>${deploy?'My Split needs a new web app version':'Couldn’t load the split'}</b>${esc(friendly(splitErr)||'Try again in a moment.')}</div><button type="button" class="btn wide" data-act="retry">Try again</button></div>`;return}
const g=groupSplit(planData.rows)[splitDay];
let focus=g&&g.focus||FULL[splitDay],meta='',body='';
if(!g){focus=FULL[splitDay];body=`<div class="card"><div class="empty"><b>Nothing on ${esc(FULL[splitDay])}</b>This day is empty in the sheet.</div></div>`}
else if(isRestDay(g)){focus=g.focus||'Rest';body=`<div class="card"><div class="empty"><b>Rest day</b>${esc(restCopy(g))}</div></div>`}
else{const ex=g.exercises.filter(e=>!isRestName(e.name));const doneN=ex.filter(e=>e.done).length;meta=ex.length?doneN+' of '+ex.length+' done':'';
body=ex.length?`<div class="card"><h2>Exercises</h2>${ex.map(e=>{const rest=e.rest&&!dashy(e.rest)?'Rest '+e.rest:'';return exBtn(e,(e.n?e.n+'  ':'')+e.name,e.sets&&!dashy(e.sets)?e.sets:'',[rest,e.notes].filter(Boolean).join(' · '))}).join('')}</div>`:`<div class="card"><div class="empty"><b>Nothing on ${esc(FULL[splitDay])}</b>This day is empty in the sheet.</div></div>`}
body+=extrasHtml(splitData.extras&&splitData.extras.blocks);
if(splitMsg)body=`<div class="card"><div class="empty bad"><b>${esc(splitMsg)}</b></div></div>`+body;
if(splitErr)body=`<div class="card"><div class="empty"><b>Couldn’t refresh</b>${esc(friendly(splitErr))}</div><button type="button" class="btn wide" data-act="retry">Try again</button></div>`+body;
$('splitFocus').textContent=focus;$('splitMeta').textContent=meta;$('splitBody').innerHTML=body}
function toggleMark(mark){if(!mark)return;const prev=!!mark.done,next=!prev;mark.done=next;if(next&&window.jimNative)window.jimNative.onExerciseChecked();splitMsg='';renderSplit();
if(DEMO)return;
if(!view||!sameConn(view,cfg())){mark.done=prev;splitMsg='Connection changed. Reloading…';renderSplit();location.reload();return}
const key=(mark.sheet||'')+'|'+mark.row+'|'+mark.col,token=(ticks.get(key)||0)+1;ticks.set(key,token);pendingN++;
const mine={url:view.url,key:view.key};
const q='&action=splitDone&sheet='+encodeURIComponent(mark.sheet||'')+'&row='+encodeURIComponent(String(mark.row))+'&col='+encodeURIComponent(mark.col||'')+'&done='+(next?'1':'0')+'&expect='+encodeURIComponent(mark.name||'');
api(q,mine).then(()=>{if(ticks.get(key)!==token)return;ticks.delete(key)}).catch(e=>{if(ticks.get(key)!==token)return;ticks.delete(key);mark.done=prev;splitMsg=e.message==='unauthorized'?'Token rejected. Tap Change connection.':'Couldn’t save. That check was put back.';renderSplit()}).finally(()=>{pendingN=Math.max(0,pendingN-1)})}
async function loadSplit(){if(mode!=='split')return;
if(DEMO){splitLoading=false;splitData=window.JIM_DEMO&&window.JIM_DEMO.split?coerceSplit(window.JIM_DEMO.split):null;splitErr=splitData?'':'Sample split is missing.';renderSplit();return}
if(!cfg().url){splitErr='Connect a sheet first.';splitLoading=false;renderSplit();return}
if(pendingN>0)return;const n=++splitReq;const mine=cfg();
if(!splitData){splitLoading=true;splitErr='';renderSplit()}
try{const data=await api('&action=split',mine);if(n!==splitReq||!sameConn(mine,cfg()))return;
if(!data||!data.plans){splitErr='deploy';splitLoading=false;if(mode==='split')renderSplit();return}
if(pendingN>0){splitLoading=false;return}splitData=coerceSplit(data);splitLoading=false;splitErr='';
if(mode==='split'){status('Updated '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}));renderSplit()}}
catch(e){if(n!==splitReq||!sameConn(mine,cfg()))return;splitLoading=false;splitErr=e.message==='unauthorized'?'Token rejected. Tap Change connection and check your token.':e.message;if(mode==='split')renderSplit()}}
function setMode(next){mode=next;if(!D)return;render();if(mode==='split')loadSplit()}
async function api(extra,c,signal){if(DEMO)throw new Error('Demo mode does not contact a sheet');c=c||cfg();const u=c.url+'?api=1&key='+encodeURIComponent(c.key)+(extra||'');
const r=await fetch(u,{redirect:'follow',signal});const j=await r.json();if(!j.ok)throw new Error(j.error||'error');return j.data}
async function load(){if(DEMO||!cfg().url)return;const mine=cfg();status('Updating…');try{const d=await api('',mine);if(!sameConn(mine,cfg()))return;const prevFood=D&&D.food;D=d;if(window.jimNative)window.jimNative.onFoodData(prevFood,d.food,d.today);view=mine;LS.setItem('jim_data',JSON.stringify(d));status('Updated '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}));render()}
catch(e){if(!sameConn(mine,cfg()))return;status(e.message==='unauthorized'?'Token rejected – tap Change connection':'Offline – showing saved data');}}
function hide(){const s=$('splash');s.style.opacity=0;setTimeout(()=>s.remove(),380)}
function show(){$('setup').style.display='none';$('demoFail').style.display='none';$('app').style.display='block'}
const mask=u=>{const m=/\/s\/([^/]+)\/exec/.exec(u||'');return m?'…/s/'+m[1].slice(0,4)+'…'+m[1].slice(-4)+'/exec':''};
function setup(changing){const cur=cfg().url;$('sUrl').value='';$('sKey').value='';$('sErr').textContent='';
$('sCur').textContent=changing&&cur?'This phone is connected to '+mask(cur)+'. Connecting a different link replaces it here.':'';
$('sCancel').style.display=changing&&cur?'block':'none';$('app').style.display='none';$('setup').style.display='block';scrollTo(0,0)}
let connTry=0,connCtl=null;
$('sGo').onclick=async()=>{if(DEMO)return;const c={url:$('sUrl').value.trim(),key:$('sKey').value.trim()};
if(!/^https:\/\/script\.google\.com\/.+\/exec$/.test(c.url)){$('sErr').textContent='That doesn’t look like an Apps Script web app link. It should start with https://script.google.com/ and end in /exec.';return}
if(!c.key){$('sErr').textContent='Paste the token from your own setupToken step.';return}
if(connCtl)connCtl.abort();connCtl=new AbortController();const ctl=connCtl,tryId=++connTry;
$('sErr').textContent='Connecting…';$('sGo').disabled=true;
try{const d=await api('',c,ctl.signal);if(tryId!==connTry)return;const changed=c.url!==cfg().url;LS.setItem('jim_url',c.url);LS.setItem('jim_key',c.key);if(changed)LS.removeItem('jim_data');
D=d;sel=null;view={url:c.url,key:c.key};LS.setItem('jim_data',JSON.stringify(D));show();render();status('Connected');$('sErr').textContent=''}
catch(e){if(tryId!==connTry||e.name==='AbortError')return;$('sErr').textContent=(e.message==='unauthorized'?'Token rejected. ':'Could not connect ('+e.message+'). ')+'Check that the link and token are both from your own sheet, and that the deployment’s access is set to Anyone.'}
finally{if(tryId===connTry)$('sGo').disabled=false}};
$('sCancel').onclick=()=>{connTry++;if(connCtl){connCtl.abort();connCtl=null}$('sGo').disabled=false;show();render()};
$('reset').onclick=()=>{if(DEMO){location.href=location.pathname;return}splitData=null;splitErr='';splitMsg='';setup(true)};
$('prev').onclick=()=>{sel=shift(sel,-1);render()};$('next').onclick=()=>{if(sel<D.today){sel=shift(sel,1);render()}};
$('ref').onclick=()=>{load();if(mode==='split')loadSplit()};
$('tabDash').onclick=()=>setMode('dash');$('tabSplit').onclick=()=>setMode('split');
$('splitView').onclick=e=>{const t=e.target.closest('[data-act]');if(!t)return;const act=t.dataset.act;
if(act==='plan'){plan=t.dataset.plan==='break'?'break':'semester';LS.setItem('jim_split_plan',plan);splitMsg='';renderSplit();return}
if(act==='day'){splitDay=t.dataset.day;splitMsg='';renderSplit();return}
if(act==='retry'){splitErr='';loadSplit();return}
if(act==='done')toggleMark(findMark(t.dataset.sheet,t.dataset.row,t.dataset.col))};
$('week').onclick=e=>{const c=e.target.closest('.col');if(c){sel=c.dataset.k;render()}};
document.querySelectorAll('.qa button').forEach(b=>b.onclick=async()=>{const f=b.dataset.f,inp=f==='weight'?$('qW'):$('qH'),v=parseFloat(inp.value);if(!v)return;
if(DEMO){$('msg').textContent='Demo mode – nothing is saved';inp.value='';return}
if(!sameConn(view,cfg())){$('msg').textContent='Connection changed. Reloading…';location.reload();return}
const mine={url:view.url,key:view.key};
$('msg').textContent='Saving…';try{const d=await api('&action=add&date='+sel+'&field='+f+'&value='+v,mine);if(!sameConn(mine,cfg())){location.reload();return}D=d;LS.setItem('jim_data',JSON.stringify(D));inp.value='';$('msg').textContent=f==='weight'?'Weight logged ✓':'Water added ✓';render()}catch(e){$('msg').textContent='Could not save: '+e.message}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){load();if(mode==='split'&&!DEMO)loadSplit()}});setInterval(()=>{if(!document.hidden){load();if(mode==='split'&&!DEMO)loadSplit()}},60000);
addEventListener('storage',e=>{if(DEMO)return;if(e.key==='jim_url'||e.key==='jim_key')location.reload()});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');
// boot: sample mode for previews (?demo=1), cached data instantly, then refresh
if(DEMO){const go=()=>{if(!window.JIM_DEMO){$('setup').style.display='none';$('app').style.display='none';$('demoFail').style.display='block';setTimeout(hide,200);return}D=window.JIM_DEMO;show();render();status('Sample data · demo mode');$('reset').textContent='Exit demo';setTimeout(hide,200)};
$('demoRetry').onclick=()=>location.reload();$('demoExit').onclick=()=>{location.href=location.pathname};
if(window.JIM_DEMO)go();else{const sc=document.createElement('script');sc.src='demo.js';sc.onload=sc.onerror=go;document.head.appendChild(sc)}return}
const cached=LS.getItem('jim_data');
if(!cfg().url){setup(false);setTimeout(hide,500);return}
show();if(cached){view=cfg();D=JSON.parse(cached);const t=iso(new Date());if(D.today!==t){D.today=t}render();setTimeout(hide,250);load()}else{load().then(()=>setTimeout(hide,150))}
})();
