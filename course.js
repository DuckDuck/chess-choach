/* Chess Coach — Learn tab: AI Socratic tutor course.
   Talks to the Supabase Edge Functions "tutor" and "billing". Credits are enforced on the server;
   this file only shows them. Stockfish (from lab.js) checks every position and move the tutor uses. */
(function(){
'use strict';
const PRICE_LABEL='$7.99/month', PLAN_MSGS=2000;
const $=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CUR=window.CURRICULUM||[];
const L={unit:null,msgs:[],levels:{},billing:null,busy:false,lastFen:null,lastEval:null,board:null,sessions:{}};
const cc=()=>window.CC||{};
const sb=()=>cc().sb&&cc().sb();

/* ---------- styles ---------- */
const css=`
#learn .lhead{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between;margin-bottom:18px}
.credits{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:10px 14px;border:1px solid var(--line);background:var(--card)}
.credits b{font:400 30px/1 VT323,monospace;color:#cfdcff}
.credits .btn{min-height:38px}
.units{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:14px}
.unit{display:flex;flex-direction:column;gap:6px;text-align:left;background:var(--card);border:1px solid var(--line);color:var(--ink);padding:16px;border-radius:2px;cursor:pointer;font:inherit;min-height:0}
.unit:hover,.unit:focus-visible{border-color:var(--gold)}
.unit .n{color:var(--mute);font-size:17px}.unit h3{font-size:26px;margin:0}
.unit p{margin:0;color:var(--mute);font-size:18px;line-height:1.25}
.unit .bar{height:8px;background:var(--line)}.unit .bar i{display:block;height:100%;background:var(--gold)}
.unit .tags{display:flex;flex-wrap:wrap;gap:6px}.tg{font-size:15px;padding:0 6px;border:1px solid var(--line);color:var(--mute)}
.tg.rec{border-color:#3fd06a;color:#3fd06a}.tg.done{border-color:var(--gold);color:#cfdcff}
.lwrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,440px);gap:20px;align-items:start}
@media(max-width:980px){.lwrap{grid-template-columns:minmax(0,1fr)}.lside{order:-1}}
.chat{background:#000;border:1px solid #1d2a48;display:flex;flex-direction:column;height:min(72vh,760px)}
.chat .log{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px}
.bub{max-width:92%;padding:10px 12px;font-size:21px;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere}
.bub.t{background:#0b1324;border:1px solid #1d2a48;align-self:flex-start}
.bub.u{background:var(--green);color:#fff;align-self:flex-end}
.bub pre.map{margin:8px 0;padding:8px 10px;background:#05070c;border:1px solid #1d2a48;color:#cfdcff;font:14px/1.45 Consolas,'DejaVu Sans Mono','Cascadia Mono',Menlo,monospace;overflow:auto;white-space:pre}
.bub pre.map i{display:inline-block;width:.62em;height:.95em;vertical-align:-.12em;margin-right:1px}.bub pre.map .mf{background:var(--gold)}.bub pre.map .me{background:#1d2a48}
.bub .fenb{display:inline-flex;margin:6px 0;cursor:pointer}
.bub .note{color:var(--mute);font-size:16px}
.mini{display:grid;grid-template-columns:repeat(8,22px);grid-template-rows:repeat(8,22px);border:1px solid #2a3c66}
.mini span{display:grid;place-items:center;font-size:18px;line-height:1;font-family:"Segoe UI Symbol","Noto Sans Symbols 2","DejaVu Sans",serif}
.mini .l{background:#a9b8d9}.mini .d{background:#3b5590}.mini .w{color:#fff;text-shadow:0 0 2px #000,0 0 2px #000}.mini .b{color:#0b0b0b}
.chat form{display:flex;gap:8px;padding:10px;border-top:1px solid #1d2a48}
.chat textarea{flex:1;min-width:0;resize:none;height:52px;background:#05070c;color:#fff;border:1px solid #1d2a48;padding:8px 10px;font:inherit;font-size:20px}
.chat textarea:focus{outline:none;border-color:var(--gold)}
.chat form .btn{min-height:52px}
.typing{color:var(--mute);font-size:19px}
.lside{display:grid;gap:14px}
.lside .panel{background:var(--card);border:1px solid var(--line);padding:14px}
#learn .board{width:min(440px,100%)}
#learn .sq .pc{font-size:calc(min(440px,90vw)/8*.78)}
.lskills{display:grid;gap:6px;font-size:19px}
.lskills .r{display:grid;grid-template-columns:minmax(0,1fr) 80px 3em;gap:10px;align-items:center}.lskills .r>span:last-child{text-align:right;white-space:nowrap}
.lskills .bar{display:block;height:10px;background:var(--line)}.lskills .bar i{display:block;height:100%;background:var(--gold)}
.paywall{border:1px solid var(--gold);background:#0d1830;padding:16px;display:grid;gap:8px}
.paywall b{font-size:26px;font-weight:400}
.qbtns{display:flex;flex-wrap:wrap;gap:6px}.qbtns button{background:#05070c;border:1px solid #1d2a48;color:var(--ink);min-height:34px;padding:0 10px;font-size:17px;cursor:pointer}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- helpers ---------- */
const GLY={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟︎'};
function mini(fen,flip){const rows=fen.split(' ')[0].split('/');if(rows.length!==8)return '';let cells=[];
  rows.forEach((r,ri)=>{let fi=0;for(const ch of r){if(/\d/.test(ch)){for(let k=0;k<+ch;k++){cells.push({ri,fi,p:null});fi++}}else{cells.push({ri,fi,p:ch});fi++}}});
  if(flip)cells=cells.reverse();
  return `<span class="mini" role="img" aria-label="Chess position">${cells.map(c=>`<span class="${(c.ri+c.fi)%2?'d':'l'}">${c.p?`<b class="${c.p===c.p.toUpperCase()?'w':'b'}" style="font-weight:400">${GLY[c.p.toLowerCase()]}</b>`:''}</span>`).join('')}</span>`}
function render(text){
  // tutor text -> html: [map] blocks, [board] FENs, plain text
  let h='';const re=/\[map\]([\s\S]*?)\[\/map\]|\[board\]\s*([^\[\n]+?)\s*\[\/board\]/g;let i=0,m;
  while((m=re.exec(text))){h+=esc(text.slice(i,m.index));
    if(m[1]!=null)h+=`<pre class="map">${esc(m[1].replace(/^\n|\n$/g,'')).replace(/█/g,'<i class="mf"></i>').replace(/░/g,'<i class="me"></i>')}</pre>`;
    else h+=`<span class="fenb" data-fen="${esc(m[2])}" title="Show on the big board">${mini(m[2],L.flip)}</span>`;
    i=re.lastIndex}
  return h+esc(text.slice(i));
}
const lastFenIn=t=>{const all=[...String(t).matchAll(/\[board\]\s*([^\[\n]+?)\s*\[\/board\]/g)];return all.length?all[all.length-1][1].trim():null};
function parseMap(t){const m=[...String(t).matchAll(/\[map\]([\s\S]*?)\[\/map\]/g)].pop();if(!m)return null;const out={};
  for(const line of m[1].split('\n')){const x=line.match(/^\s*(.+?)\s+[█░#.]+\s+(\d)\/5/);if(x)out[x[1].trim()]=+x[2]}return Object.keys(out).length?out:null}
const findLv=(lv,s)=>{const a=s.toLowerCase();return Object.keys(lv||{}).find(x=>{const b=x.toLowerCase();return b.length>=6&&(a.startsWith(b)||b.startsWith(a.slice(0,14)))})};
const unitPct=u=>{const lv=L.sessions[u.id]&&L.sessions[u.id].levels||{};const vals=u.skills.map(s=>{const k=findLv(lv,s);return k?lv[k]:0});return Math.round(100*vals.reduce((a,b)=>a+b,0)/(u.skills.length*4))};

/* ---------- data ---------- */
async function loadBilling(){const c=sb();if(!c)return null;const{data}=await c.from('billing').select('plan,credits,status,period_end').maybeSingle();L.billing=data||{plan:'free',credits:50};return L.billing}
async function loadSessions(){const c=sb();if(!c)return;const{data}=await c.from('lesson_sessions').select('unit_id,levels,updated_at');L.sessions={};for(const r of data||[])L.sessions[r.unit_id]={levels:r.levels||{},at:r.updated_at}}
async function loadUnit(id){const c=sb();const{data}=await c.from('lesson_sessions').select('messages,levels').eq('unit_id',id).maybeSingle();return data||{messages:[],levels:{}}}
async function saveUnit(){const c=sb();if(!c||!L.unit)return;const me=(await c.auth.getUser()).data.user;if(!me)return;
  await c.from('lesson_sessions').upsert({user_id:me.id,unit_id:L.unit.id,messages:L.msgs.slice(-80),levels:L.levels,updated_at:new Date().toISOString()});
  L.sessions[L.unit.id]={levels:L.levels}}

/* ---------- billing ---------- */
async function billing(action){const c=sb();const btn=document.activeElement;if(btn&&btn.tagName==='BUTTON')btn.disabled=true;
  try{const{data,error}=await c.functions.invoke('billing',{body:{action}});
    if(error){let m='Could not open the payment page.';try{const j=await error.context.json();m=j.message||m}catch(_){}throw new Error(m)}
    if(data&&data.url)location.href=data.url;}catch(e){alertBox(e.message)}finally{if(btn)btn.disabled=false}}
function alertBox(t){const a=$('#lAlert');if(a){a.textContent=t;a.hidden=false;setTimeout(()=>{a.hidden=true},8000)}}
function creditsHtml(){const b=L.billing||{};const pro=b.plan==='pro';
  return `<div class="credits"><span><b>${esc(b.credits??'…')}</b> tutor messages left</span><span class="mute small">${pro?`Monthly plan${b.period_end?` · refills ${esc(new Date(b.period_end).toLocaleDateString())}`:''}`:'Free messages'}</span>
    ${pro?`<button class="btn ghost" data-bill="portal">Manage subscription</button>`:`<button class="btn" data-bill="checkout">Get ${PLAN_MSGS.toLocaleString()} a month · ${PRICE_LABEL}</button>`}</div>`}

/* ---------- views ---------- */
function recommended(){const r=cc().rating?cc().rating():null;const ins=(cc().insights&&cc().insights())||[];const k=new Set(ins.map(x=>x.k));const rec=new Set();
  if(r!=null){for(const u of CUR){const [a,b]=u.for.split('-').map(Number);if(r>=a&&r<=b){rec.add(u.id);if(rec.size>=2)break}}}
  if(k.has('fast'))rec.add('u5');if(k.has('mate'))rec.add('u4');if(k.has('time'))rec.add('u9');if(k.has('down'))rec.add('u2');
  return rec}
async function showMap(){
  const el=$('#learnBody');L.unit=null;
  const c=sb();
  if(!c){el.innerHTML=`<div class="panel card"><h3>The course needs real accounts</h3><p class="mute">The AI tutor uses secure server functions, so it only works once the site is connected to Supabase. (Owner: follow SETUP.md in the GitHub repository.)</p></div>`;return}
  el.innerHTML='<p class="mute">Loading your course…</p>';
  await Promise.all([loadBilling(),loadSessions()]).catch(()=>{});
  const rec=recommended();
  el.innerHTML=`<div class="lhead"><div><h2 style="margin:0">Chess course</h2><p class="mute small" style="margin:2px 0 0">10 units with your own AI tutor. It asks questions, checks your moves with Stockfish, and only moves you up when you have really got it.</p></div>${creditsHtml()}</div>
    <p class="err" id="lAlert" hidden></p>
    ${new URLSearchParams(location.search).get('paid')?`<div class="paywall" style="margin-bottom:16px"><b>Thanks for subscribing!</b><span>Your messages will appear in a few seconds.</span></div>`:''}
    <div class="units">${CUR.map((u,i)=>{const p=unitPct(u);return `<button class="unit" data-u="${u.id}"><span class="n">Unit ${i+1} · ${esc(u.level)} · ${esc(u.for)}</span><h3>${esc(u.title)}</h3><p>${esc(u.blurb)}</p>
      <div class="bar"><i style="width:${Math.min(100,p)}%"></i></div><div class="tags">${rec.has(u.id)?'<span class="tg rec">Recommended for you</span>':''}${p>=100?'<span class="tg done">Complete</span>':p>0?`<span class="tg">${p}%</span>`:''}</div></button>`}).join('')}</div>`;
  if(new URLSearchParams(location.search).get('paid')){for(let k=0;k<6;k++){await new Promise(r=>setTimeout(r,3000));await loadBilling();const cr=$('#learnBody .credits');if(cr)cr.outerHTML=creditsHtml();if(L.billing&&L.billing.plan==='pro')break}}
}
async function openUnit(id){
  const u=CUR.find(x=>x.id===id);if(!u)return;L.unit=u;L.lastFen=null;L.lastEval=null;
  const el=$('#learnBody');el.innerHTML='<p class="mute">Opening the lesson…</p>';
  await window.Lab.loadChess().catch(()=>{});
  const saved=await loadUnit(id).catch(()=>({messages:[],levels:{}}));L.msgs=saved.messages||[];L.levels=saved.levels||{};
  el.innerHTML=`<div class="lhead"><div><button class="link" id="lBack">← All units</button><h2 style="margin:4px 0 0">${esc(u.title)}</h2><p class="mute small" style="margin:2px 0 0">${esc(u.blurb)}</p></div>${creditsHtml()}</div>
    <p class="err" id="lAlert" hidden></p>
    <div class="lwrap"><div class="chat"><div class="log" id="lLog" aria-live="polite"></div>
      <form id="lForm"><textarea id="lIn" placeholder="Type your answer, or move a piece on the board…" aria-label="Your answer"></textarea><button class="btn">Send</button></form></div>
      <div class="lside"><div class="panel"><div id="lBoard"></div><div class="lab-hint" id="lBoardH" style="margin-top:6px">The tutor's positions appear here. Move a piece to answer with that move.</div></div>
        <div class="panel"><h3 style="margin:0 0 8px">Your skill map</h3><div class="lskills" id="lSkills"></div></div>
        <div class="panel"><div class="qbtns" id="lQ"><button data-q="show progress">Show progress</button><button data-q="harder">Harder</button><button data-q="easier">Easier</button><button data-q="just tell me">Just tell me</button><button data-q="__reset">Restart unit</button></div></div></div></div>`;
  L.board=window.Lab.makeBoard($('#lBoard'),{interactive:()=>!!L.lastFen&&!L.busy,onMove:m=>{const c=new Chess(L.lastFen);const r=c.move(m);if(r){$('#lIn').value=r.san;L.board.set(c,[r.from,r.to],[]);$('#lIn').focus()}}});
  L.board.set(new Chess(),null,[]);
  drawLog();drawSkills();
  const f=L.msgs.length?lastFenIn([...L.msgs].reverse().find(m=>m.role==='assistant')?.content||''):null;if(f)showFen(f);
  if(!L.msgs.length)send("Hi! I'm ready to start this unit.",true);
}
function drawLog(){const log=$('#lLog');if(!log)return;
  log.innerHTML=L.msgs.map(m=>m.role==='assistant'?`<div class="bub t">${render(m.content)}</div>`:`<div class="bub u">${esc(m.show??m.content)}</div>`).join('')+(L.busy?'<div class="typing">Tutor is thinking…</div>':'');
  log.scrollTop=log.scrollHeight}
function drawSkills(){const el=$('#lSkills');if(!el||!L.unit)return;
  el.innerHTML=L.unit.skills.map(s=>{const k=findLv(L.levels,s);const v=k?L.levels[k]:0;return `<div class="r"><span>${esc(s)}</span><span class="bar" style="background:linear-gradient(90deg,var(--gold) ${v*20}%,var(--line) 0)"></span><span>${v}/5</span></div>`}).join('')}
async function showFen(fen){
  try{const c=new Chess();if(!c.load(fen)){L.lastFen=null;return}L.lastFen=c.fen();L.flip=false;L.board.flip=c.turn()==='b';L.board.set(c,null,[]);
    $('#lBoardH').textContent=(c.turn()==='w'?'White':'Black')+' to move. Move a piece to answer with that move.';
    L.lastEval=null;L.lastEval=window.Lab.evaluate(c.fen(),13)}catch(_){L.lastFen=null}}
async function engineNotes(text){
  // Facts from Stockfish for the tutor: the last shown position, and the student's move if they typed one.
  if(!L.lastFen)return'';const fen=L.lastFen;let ev=null;try{ev=await L.lastEval}catch(_){}
  const c=new Chess(fen);const side=c.turn()==='w'?'White':'Black';const parts=[];
  if(ev&&ev.bestSan)parts.push(`Last position (${side} to move): best move ${ev.bestSan}, eval ${ev.txt}${ev.pv?`, line ${ev.pv}`:''}.`);
  else if(ev&&ev.over)parts.push(`Last position is already ${ev.over}.`);
  const tokens=String(text).replace(/[,.!?;:()]/g,' ').split(/\s+/).map(t=>t.replace(/^\d+\.+/,'')).filter(t=>/^(O-O(-O)?|0-0(-0)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=?[QRBN])?[+#]?)$/.test(t));
  for(const t of tokens.slice(0,2)){const g=new Chess(fen);const mv=g.move(t.replace(/0/g,'O'),{sloppy:true});
    if(!mv){parts.push(`Student's move "${t}" is ILLEGAL in that position.`);continue}
    if(g.in_checkmate()){parts.push(`Student's move ${mv.san} is legal and gives checkmate.`);continue}
    const a=await window.Lab.evaluate(g.fen(),12).catch(()=>null);
    if(a&&a.e&&ev&&ev.e){const before=window.Lab.evWp(ev.e),after=window.Lab.evWp(a.e);const loss=c.turn()==='w'?before-after:after-before;
      parts.push(`Student's move ${mv.san} is legal; eval after it ${a.txt} (${loss>=15?'a blunder':loss>=8?'a mistake':loss>=4?'slightly inaccurate':ev.bestSan===mv.san?'the best move':'a good move'}); best reply ${a.bestSan||'none'}.`)}
    else parts.push(`Student's move ${mv.san} is legal.`)}
  return parts.length?'[engine] '+parts.join(' ')+'\n':'';
}
async function send(text,hidden){
  if(L.busy||!text.trim())return;const c=sb();L.busy=true;
  let notes='';if(!hidden){drawLog();notes=await engineNotes(text).catch(()=>'')}
  const mine={role:'user',content:notes+text,show:hidden?"Let's start!":text};L.msgs.push(mine);drawLog();
  try{
    const{data,error}=await c.functions.invoke('tutor',{body:{unit:L.unit.id,student:(cc().summary&&cc().summary())||'',messages:L.msgs.map(m=>({role:m.role,content:m.content}))}});
    if(error){let j={};try{j=await error.context.json()}catch(_){}
      if(j.error==='no_credits'){L.msgs=L.msgs.filter(m=>m!==mine);if(!hidden)$('#lIn').value=text;drawLog();paywall();return}
      throw new Error(j.message||'The tutor could not answer. Try again.')}
    L.msgs.push({role:'assistant',content:data.reply});
    if(L.billing){L.billing.credits=data.credits;const cr=$('#learnBody .credits');if(cr)cr.outerHTML=creditsHtml()}
    const lv=parseMap(data.reply);if(lv){L.levels=lv;drawSkills()}
    const f=lastFenIn(data.reply);if(f)showFen(f);
    saveUnit().catch(()=>{});
  }catch(e){L.msgs=L.msgs.filter(m=>m!==mine);alertBox(e.message);if(!hidden)$('#lIn').value=text}
  finally{L.busy=false;drawLog()}
}
function paywall(){const log=$('#lLog');const pro=L.billing&&L.billing.plan==='pro';
  log.insertAdjacentHTML('beforeend',`<div class="paywall"><b>${pro?'You have used this month\'s messages.':'You have used your free messages.'}</b>
    <span>${pro?'They refill when your next month starts.':`Keep learning with ${PLAN_MSGS.toLocaleString()} tutor messages every month for ${PRICE_LABEL}. Cancel anytime.`}</span>
    ${pro?'':`<button class="btn" data-bill="checkout">Subscribe · ${PRICE_LABEL}</button>`}</div>`);log.scrollTop=log.scrollHeight}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const u=e.target.closest('#learn .unit');if(u)return openUnit(u.dataset.u);
  if(e.target.closest('#lBack'))return showMap();
  const b=e.target.closest('#learn [data-bill]');if(b)return billing(b.dataset.bill);
  const fb=e.target.closest('#learn .fenb');if(fb)return showFen(fb.dataset.fen);
  const q=e.target.closest('#lQ button');if(q){if(q.dataset.q==='__reset'){if(L.unit&&confirmReset())resetUnit();return}send(q.dataset.q)}
});
function confirmReset(){const b=$('#lQ [data-q="__reset"]');if(b.dataset.sure){delete b.dataset.sure;return true}b.dataset.sure=1;b.textContent='Click again to restart';setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent='Restart unit'}},4000);return false}
async function resetUnit(){L.msgs=[];L.levels={};L.lastFen=null;await saveUnit().catch(()=>{});openUnit(L.unit.id)}
document.addEventListener('submit',e=>{if(e.target.id!=='lForm')return;e.preventDefault();const i=$('#lIn');const t=i.value.trim();if(!t)return;i.value='';send(t)});
document.addEventListener('keydown',e=>{if(e.target.id==='lIn'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#lForm').requestSubmit()}});

window.Learn={show:()=>{if(!L.unit)showMap()}};
})();
