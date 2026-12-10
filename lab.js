/* Chess Coach — Stockfish lab: game review, analysis board, play vs Stockfish.
   Engine: Stockfish 10 (WASM) from jsDelivr, run in a Web Worker; falls back to the asm.js build on cdnjs.
   Rules/moves: chess.js 0.10.3 from cdnjs. Exposes window.Lab. */
(function(){
'use strict';
const CHESSJS='https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js';
const SF_WASM='https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/';
const SF_ASM='https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
/* Stockfish 10 reports larger, jumpier centipawn scores than modern Stockfish (start position ~+1.1 at depth 12).
   Scale them so 100 = about one pawn on the modern scale the win% formula below is built for. */
const CP_SCALE=0.6;
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const $=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(_){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}};

/* ---------- styles ---------- */
const css=`
#lab{position:fixed;inset:0;z-index:40;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;overflow:auto}
#lab[hidden]{display:none}
.lab-top{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px max(3vw,12px);border-bottom:1px solid var(--line);background:var(--card);position:sticky;top:0;z-index:2}
.lab-top .seg{margin-right:auto}
.lab-body{display:grid;grid-template-columns:auto minmax(0,1fr);gap:24px;padding:20px max(3vw,12px);max-width:1240px;width:100%;margin:0 auto;align-items:start}
@media(max-width:860px){.lab-body{grid-template-columns:minmax(0,1fr)}}
.bwrap{display:flex;gap:10px;align-items:stretch}
.evbar{width:22px;flex:none;background:#0a0a0a;border:1px solid var(--line);position:relative;overflow:hidden}
.evbar i{position:absolute;left:0;right:0;bottom:0;background:#e9eef8;transition:height .3s}
.evbar b{position:absolute;left:0;right:0;text-align:center;font-size:14px;font-weight:400;z-index:1;color:#111}
.evbar b.top{top:4px;color:#e9eef8}.evbar b.bot{bottom:4px}
.board{position:relative;width:min(560px,92vw - 40px,72vh);aspect-ratio:1;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);border:2px solid #2a3c66;user-select:none;touch-action:manipulation}
.sq{position:relative;display:grid;place-items:center;border:0;padding:0;min-height:0;border-radius:0;cursor:pointer;font:inherit}
.sq.l{background:#a9b8d9}.sq.d{background:#3b5590}
.sq.lm::after,.sq.sel::after{content:"";position:absolute;inset:0;background:rgba(242,200,60,.45);pointer-events:none}
.sq.sel::after{background:rgba(110,160,255,.55)}
.sq.chk{box-shadow:inset 0 0 0 4px #f07a6a}
.sq .pc{font-family:"Segoe UI Symbol","Noto Sans Symbols 2","DejaVu Sans","Apple Symbols",serif;font-size:calc(min(560px,92vw - 40px,72vh)/8*.78);line-height:1;pointer-events:none}
.pc.w{color:#fff;text-shadow:0 0 2px #000,0 0 2px #000,0 1px 0 #000}
.pc.b{color:#0b0b0b;text-shadow:0 0 2px rgba(255,255,255,.75)}
.sq .dot{position:absolute;width:28%;height:28%;border-radius:50%;background:rgba(10,20,40,.45);pointer-events:none}
.sq .dot.cap{width:86%;height:86%;background:none;border:4px solid rgba(10,20,40,.45)}
.sq .co{position:absolute;font-size:13px;line-height:1;pointer-events:none;opacity:.8}
.sq .co.f{right:3px;bottom:2px}.sq .co.r{left:3px;top:2px}
.sq.l .co{color:#3b5590}.sq.d .co{color:#a9b8d9}
.arrows{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.sidecol{display:flex;flex-direction:column;gap:14px;min-width:0}
.side{display:flex;flex-direction:column;gap:14px;min-width:0}
.panel{background:var(--card);border:1px solid var(--line);border-radius:2px;padding:14px 16px}
.panel h3{font-size:24px;margin:0 0 8px}
.big2{font:400 40px/1 VT323,monospace}
.mlist{display:grid;grid-template-columns:3em 1fr 1fr;gap:2px 6px;max-height:340px;overflow:auto;font-size:19px}
.mlist .n{color:var(--mute)}
.mv{background:none;border:0;color:var(--ink);text-align:left;padding:2px 6px;min-height:0;cursor:pointer;border-radius:2px;font-size:19px;display:flex;gap:6px;align-items:center}
.mv:hover{background:var(--sq)}.mv.on{background:var(--green);color:#fff}
.tag{display:inline-block;min-width:1.6em;text-align:center;font-size:16px;padding:0 3px;border-radius:2px;color:#fff}
.t-blunder{background:#d84a3a}.t-mistake{background:#e8893a}.t-inacc{background:#d8b43a;color:#111}.t-best{background:#3d9a5a}.t-good{background:#3a4f7a}
.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.stats .who{font-size:18px;color:var(--mute)}
.ctl{display:flex;flex-wrap:wrap;gap:8px}
.ctl .btn{min-height:40px;padding:0 14px}
.prog{height:8px;background:var(--line);margin-top:8px}.prog i{display:block;height:100%;background:var(--gold);width:0;transition:width .2s}
.lines{display:grid;gap:6px;font-size:18px}
.line{display:flex;gap:10px;align-items:baseline}
.line .ev{min-width:4.2em;font-size:22px;color:#cfdcff}
.line .pv{color:var(--mute);overflow-wrap:anywhere}
.explain{margin-top:8px;font-size:20px;line-height:1.3}
.fen{width:100%;min-height:40px;padding:0 10px;font-size:16px}
.banner{font-size:26px}
.lab-hint{font-size:16px;color:var(--mute)}
.lv{display:flex;flex-wrap:wrap;gap:6px}
.lv button{min-width:44px}
.glist{display:grid;gap:4px;max-height:52vh;overflow:auto}
.grow{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 10px;align-items:center;text-align:left;width:100%;background:var(--bg);border:1px solid var(--line);color:var(--ink);padding:8px 10px;border-radius:2px;cursor:pointer;font:inherit;font-size:19px;min-height:0}
.grow:hover,.grow:focus-visible{border-color:var(--gold)}
.grow .o{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.grow .m{grid-column:2/4;color:var(--mute);font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rt{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:2px;color:#fff;font-size:18px}
.rt.W{background:#3d9a5a}.rt.L{background:#d84a3a}.rt.D{background:#6b7486}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chips button{min-height:36px;padding:0 10px;font-size:18px}
.lastg{width:100%;text-align:left;padding:12px 14px;min-height:0}
.lsearch{display:flex;gap:8px}.lsearch input{flex:1;min-width:0}
.lv button[aria-pressed=true],#plCol button[aria-pressed=true]{background:var(--green);border-color:var(--green);color:#fff}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- loaders ---------- */
let chessP=null;
function loadChess(){
  if(window.Chess)return Promise.resolve();
  return chessP||(chessP=new Promise((ok,bad)=>{const s=document.createElement('script');s.src=CHESSJS;s.onload=ok;s.onerror=()=>{chessP=null;bad(new Error('Could not load the chess rules library.'))};document.head.appendChild(s)}));
}

/* ---------- engine ---------- */
const Eng={
  w:null,ready:null,cur:null,q:Promise.resolve(),skill:20,mpv:1,
  makeWorker(kind){
    const src=kind==='wasm'
      ?`const B='${SF_WASM}';const fx=u=>(typeof u==='string'&&!/^(https?:|blob:|data:)/.test(u))?B+u.replace(/^.*\\//,''):u;
        const of=self.fetch;self.fetch=(u,o)=>of(fx(typeof u==='string'?u:u.url),o);
        const oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u,...r){return oo.call(this,m,fx(u),...r)};
        var Module={locateFile:f=>B+f};importScripts(B+'stockfish.wasm.js');`
      :`importScripts('${SF_ASM}');`;
    return new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));
  },
  init(){
    if(this.ready)return this.ready;
    const tryKind=kind=>new Promise((ok,bad)=>{
      let w;try{w=this.makeWorker(kind)}catch(e){return bad(e)}
      const t=setTimeout(()=>{w.terminate();bad(new Error('timeout'))},kind==='wasm'?12000:20000);
      w.onmessage=e=>{if(String(e.data).startsWith('uciok')){clearTimeout(t);ok(w)}};
      w.onerror=()=>{clearTimeout(t);w.terminate();bad(new Error('worker error'))};
      w.postMessage('uci');
    });
    this.ready=tryKind('wasm').catch(()=>tryKind('asm')).then(w=>{
      this.w=w;w.onmessage=e=>this.onLine(String(e.data));
      this.skill=20;this.mpv=1;
      w.postMessage('setoption name Hash value 32');w.postMessage('isready');
    }).catch(e=>{this.ready=null;throw new Error('Could not start Stockfish. Check your internet connection.')});
    return this.ready;
  },
  onLine(l){
    const c=this.cur;if(!c)return;
    if(l.startsWith('info')&&l.includes(' pv ')&&l.includes(' score ')){
      const t=l.split(' ');const g=k=>{const i=t.indexOf(k);return i<0?null:t[i+1]};
      const mp=+(g('multipv')||1),depth=+g('depth');
      const si=t.indexOf('score');const kind=t[si+1];let val=+t[si+2];
      const pv=t.slice(t.indexOf('pv')+1);
      const sgn=c.turn==='b'?-1:1;
      c.lines[mp-1]={depth,cp:kind==='cp'?Math.round(val*CP_SCALE)*sgn:null,mate:kind==='mate'?val*sgn:null,pv};
      if(c.onInfo&&mp===c.mpv)c.onInfo(c.lines.filter(Boolean),depth);
    }else if(l.startsWith('bestmove')){
      this.cur=null;c.res({best:l.split(' ')[1],lines:c.lines.filter(Boolean)});
    }
  },
  stop(){if(this.cur&&this.w)this.w.postMessage('stop')},
  search(o){
    const run=()=>this.init().then(()=>new Promise(res=>{
      if(o.cancelled&&o.cancelled()){return res(null)}
      const skill=o.skill??20,mpv=o.multipv||1;
      if(skill!==this.skill){this.w.postMessage('setoption name Skill Level value '+skill);this.skill=skill}
      if(mpv!==this.mpv){this.w.postMessage('setoption name MultiPV value '+mpv);this.mpv=mpv}
      this.cur={res,onInfo:o.onInfo,lines:[],turn:o.fen.split(' ')[1],mpv};
      this.w.postMessage('position fen '+o.fen);
      this.w.postMessage('go'+(o.depth?' depth '+o.depth:'')+(o.movetime?' movetime '+o.movetime:'')+(o.infinite?' infinite':''));
    }));
    const p=this.q.then(run,run);this.q=p.catch(()=>{});return p;
  }
};

/* ---------- coach hook (the page's coach listens for these) ---------- */
const coach=(h,b)=>document.dispatchEvent(new CustomEvent('coach',{detail:{h,b:b||''}}));

/* ---------- helpers ---------- */
const FILES='abcdefgh';
const wp=cp=>50+50*(2/(1+Math.exp(-0.00368208*cp))-1);
const evWp=e=>e.mate!=null?(e.mate>0?100:e.mate<0?0:(e.over==='w'?100:e.over==='b'?0:50)):wp(Math.max(-2000,Math.min(2000,e.cp)));
const evTxt=e=>{if(!e)return'';if(e.mate!=null)return e.mate===0?'#':(e.mate>0?'M':'-M')+Math.abs(e.mate);const v=e.cp/100;return(v>0?'+':'')+v.toFixed(Math.abs(v)>=10?0:1)};
function uciToSan(fen,uci){try{const c=new Chess(fen);const m=c.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||'q'});return m?m.san:uci}catch(_){return uci}}
function pvSan(fen,pv,n=8){try{const c=new Chess(fen);const out=[];for(const u of pv.slice(0,n)){const turn=c.turn(),num=+c.fen().split(' ')[5];const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||'q'});if(!m)break;out.push((turn==='w'?num+'. ':(out.length?'':num+'… '))+m.san)}return out.join(' ')}catch(_){return pv.join(' ')}}
function terminal(c){if(c.in_checkmate())return{mate:0,over:c.turn()==='w'?'b':'w',cp:null};if(c.game_over())return{cp:0,mate:null};return null}
function parsePgn(pgn){
  const head={};pgn.replace(/\[(\w+)\s+"([^"]*)"\]/g,(_,k,v)=>{head[k]=v});
  let body=pgn.replace(/\[[^\]]*\]/g,' ').replace(/\{[^}]*\}/g,' ').replace(/\([^)]*\)/g,' ').replace(/\$\d+/g,' ');
  const toks=body.split(/\s+/).filter(t=>t&&!/^\d+\.+$/.test(t)&&!/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)).map(t=>t.replace(/^\d+\.+/,'')).filter(Boolean);
  return {head,start:head.FEN||START,sans:toks};
}

/* ---------- board ---------- */
const GLY={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟︎'};
function Board(el,o){
  const B={flip:false,sel:null,interactive:o.interactive||(()=>false),onMove:o.onMove,game:null,last:null,arrows:[]};
  el.innerHTML='';const g=document.createElement('div');g.className='board';el.appendChild(g);
  const sqs=[];for(let i=0;i<64;i++){const b=document.createElement('button');b.type='button';b.className='sq';g.appendChild(b);sqs.push(b)}
  const svgNS='http://www.w3.org/2000/svg';const ar=document.createElementNS(svgNS,'svg');ar.setAttribute('class','arrows');ar.setAttribute('viewBox','0 0 8 8');g.appendChild(ar);
  const sqAt=i=>{const r=Math.floor(i/8),f=i%8;return B.flip?FILES[7-f]+(r+1):FILES[f]+(8-r)};
  const xy=sq=>{const f=FILES.indexOf(sq[0]),r=+sq[1]-1;return B.flip?[7-f+.5,r+.5]:[f+.5,7-r+.5]};
  B.draw=()=>{
    const c=B.game;if(!c)return;
    let legal=[];if(B.sel)legal=c.moves({square:B.sel,verbose:true});
    const chk=c.in_check()?(()=>{for(let i=0;i<64;i++){const p=c.get(sqAt(i));if(p&&p.type==='k'&&p.color===c.turn())return sqAt(i)}})():null;
    sqs.forEach((b,i)=>{const sq=sqAt(i),f=FILES.indexOf(sq[0]),r=+sq[1];const p=c.get(sq);
      b.className='sq '+((f+r)%2?'l':'d')+(B.last&&(B.last[0]===sq||B.last[1]===sq)?' lm':'')+(B.sel===sq?' sel':'')+(chk===sq?' chk':'');
      b.dataset.sq=sq;b.setAttribute('aria-label',sq+(p?' '+(p.color==='w'?'white ':'black ')+p.type:''));
      const lg=legal.find(m=>m.to===sq);const col=i%8===0,row=Math.floor(i/8)===7;
      b.innerHTML=(p?`<span class="pc ${p.color}">${GLY[p.type]}</span>`:'')+(lg?`<span class="dot${p?' cap':''}"></span>`:'')+(row?`<span class="co f">${sq[0]}</span>`:'')+(col?`<span class="co r">${sq[1]}</span>`:'');
    });
    ar.innerHTML=B.arrows.map(([a,b,color])=>{const[x1,y1]=xy(a),[x2,y2]=xy(b);const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L;const ex=x2-ux*.32,ey=y2-uy*.32;const px=-uy*.22,py=ux*.22;
      return `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${color}" stroke-width=".18" stroke-linecap="round" opacity=".85"/><polygon points="${x2},${y2} ${ex+px},${ey+py} ${ex-px},${ey-py}" fill="${color}" opacity=".85"/>`}).join('');
  };
  g.addEventListener('click',e=>{
    const b=e.target.closest('.sq');if(!b||!B.game||!B.interactive())return;const sq=b.dataset.sq,c=B.game;
    if(B.sel){const m=c.moves({square:B.sel,verbose:true}).find(x=>x.to===sq);
      if(m){const from=B.sel;B.sel=null;B.onMove&&B.onMove({from,to:sq,promotion:m.flags.includes('p')?'q':undefined});return}}
    const p=c.get(sq);B.sel=p&&p.color===c.turn()&&B.sel!==sq?sq:null;B.draw();
  });
  B.set=(game,last,arrows)=>{B.game=game;B.last=last||null;B.arrows=arrows||[];B.sel=null;B.draw()};
  return B;
}
function setBar(el,e,flip){
  if(!el)return;const p=e?evWp(e):50;el.style.transform=flip?'rotate(180deg)':'';
  el.innerHTML=`<i style="height:${p}%"></i><b class="${p>=50?'bot':'top'}" style="${flip?'transform:rotate(180deg)':''}">${esc(evTxt(e)||'')}</b>`;
}

/* ---------- lab shell ---------- */
let root,board,mode='',token=0;
function shell(){
  if(root)return;
  root=document.createElement('div');root.id='lab';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-label','Stockfish');
  root.innerHTML=`<div class="lab-top"><div class="seg" id="labTabs" role="group" aria-label="Mode"><button data-m="review">Game review</button><button data-m="analyze">Analysis board</button><button data-m="play">Play Stockfish</button></div><span class="lab-hint" id="labEng">Stockfish 10</span><button class="x" id="labX" aria-label="Close">×</button></div>
  <div class="lab-body"><div class="bwrap"><div class="evbar" id="evb"></div><div id="bd"></div></div><div class="sidecol"><div id="labCoach"></div><div class="side" id="labSide"></div></div></div>`;
  document.body.appendChild(root);
  document.dispatchEvent(new Event('labopen'));
  board=Board($('#bd',root),{interactive:()=>mode==='analyze'||(mode==='play'&&P.live&&P.game.turn()===P.me),onMove:m=>mode==='analyze'?A.move(m):P.move(m)});
  $('#labX',root).onclick=close;
  $('#labTabs',root).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const m=b.dataset.m;
    if(m==='review'){if(R.data)openReview(R.data);else openPicker()}
    else if(m==='analyze')openAnalyze(A.game?A.game.fen():START);else openPlay()});
  document.addEventListener('keydown',e=>{if(root.hidden)return;
    if(e.key==='Escape')close();
    if(mode==='review'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();R.go(R.i+(e.key==='ArrowRight'?1:-1))}});
}
function setMode(m){mode=m;token++;Eng.stop();for(const b of root.querySelectorAll('#labTabs button'))b.setAttribute('aria-pressed',b.dataset.m===m)}
function sideMsg(t){$('#labSide',root).innerHTML=`<div class="panel">${esc(t)}</div>`}
async function open(){shell();root.hidden=false;document.body.style.overflow='hidden';
  try{await loadChess()}catch(e){sideMsg(e.message);throw e}}
function close(){if(!root)return;token++;Eng.stop();root.hidden=true;document.body.style.overflow='';mode=''}

/* ---------- MOVE EXPLANATIONS (rules + Stockfish's best moves) ---------- */
const PV={p:1,n:3,b:3,r:5,q:9,k:0};const PN={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const CENTER=new Set(['d4','e4','d5','e5','c4','c5','f4','f5']);
function mk(fen,uci){try{const c=new Chess(fen);const m=c.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||'q'});return m?{c,m}:null}catch(_){return null}}
function hits(fen,sq){const p=fen.split(' ');p[1]=p[1]==='w'?'b':'w';p[3]='-';try{const c=new Chess();if(!c.load(p.join(' ')))return[];return c.moves({square:sq,verbose:true}).filter(x=>x.captured&&PV[x.captured]>=3).map(x=>({t:x.captured,sq:x.to}))}catch(_){return[]}}
function purpose(fen,m){
  const n=+fen.split(' ')[5],out=[];
  if(m.san.includes('#'))return['delivers checkmate'];
  if(m.flags.includes('k')||m.flags.includes('q'))out.push('castles, tucking the king away and connecting the rooks');
  else if(m.flags.includes('p'))out.push(`promotes to a ${PN[m.promotion]||'queen'}`);
  else if(m.captured)out.push(`takes the ${PN[m.captured]}`);
  else if((m.piece==='n'||m.piece==='b')&&(m.from[1]==='1'||m.from[1]==='8')&&n<=15)out.push(`develops the ${PN[m.piece]}`+(['c3','f3','c6','f6','d2','e2','d7','e7','c4','f4','c5','f5','b5','g5','b4','g4'].includes(m.to)?' to a natural square':''));
  else if(m.piece==='p'&&CENTER.has(m.to)&&n<=12)out.push('fights for the center');
  else if(m.piece==='q'&&n<=6)out.push('brings the queen out early, where it can get chased around');
  else if(m.piece==='k'&&n<=25&&/[KQ]/i.test(fen.split(' ')[2].replace(m.color==='w'?/[kq]/g:/[KQ]/g,'')))out.push('moves the king and gives up castling');
  else if(m.piece==='r'&&n>10)out.push('activates the rook');
  else if(m.piece==='p'&&n>25)out.push('pushes a pawn forward');
  if(m.san.includes('+'))out.push('gives check');
  const fen2=mk(fen,m.from+m.to+(m.promotion||''));
  const base=out.length;
  if(fen2&&!m.san.includes('#')){const h=hits(fen2.c.fen(),m.to);if(h.length>=2)out.push(`attacks the ${h.map(x=>PN[x.t]).slice(0,2).join(' and ')} at once (a fork)`);else if(h.length===1&&PV[h[0].t]>PV[m.piece])out.push(`attacks the ${PN[h[0].t]}`)}
  if(!base)out.unshift(`moves the ${PN[m.piece]} to ${m.to}`);
  return out;
}
const join=a=>a.length<2?a[0]||'':a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function explain(k){
  const m=R.moves[k];if(!m)return'';const before=R.pos[k],after=R.pos[k+1],cl=R.cls[k],best=R.best[k],reply=R.best[k+1],a=R.ev[k],b=R.ev[k+1];
  const you=m.color===R.me,yr=you?'your':'their',Yo=you?'You':'They';
  let t=`${m.san} ${join(purpose(before,m))}.`;
  if(!cl)return t;
  const played=m.from+m.to;const bm=best&&best.slice(0,4)!==played?mk(before,best):null;const bSan=bm&&bm.m.san;
  if(cl==='best')return `Best move! ${t}`;
  if(cl==='good')return `Good move. ${t}`+(bSan?` ${bSan} was a little more accurate.`:'');
  // what went wrong
  let why='';const rp=reply?mk(after,reply):null;
  if(b&&b.mate!=null&&((m.color==='w'&&b.mate<0)||(m.color==='b'&&b.mate>0)))why=`This allows checkmate in ${Math.abs(b.mate)}${rp?`, starting with ${rp.m.san}`:''}.`;
  else if(rp){const r=rp.m;
    if(r.captured&&PV[r.captured]>=1){const recap=rp.c.moves({verbose:true}).some(x=>x.to===r.to&&x.captured);
      const piece=PN[r.captured];
      if(!recap)why=`It leaves ${yr} ${piece} on ${r.to} hanging: ${r.san} just takes it.`;
      else if(PV[r.captured]>PV[r.piece])why=`${r.san} wins ${yr} ${piece} for a ${PN[r.piece]}.`;
      else why=`It allows ${r.san}, and ${yr} position gets worse.`}
    else{const h=hits(rp.c.fen(),r.to);const chk=r.san.includes('+');
      if(chk&&h.length)why=`It allows ${r.san}, a check that also hits ${yr} ${PN[h[0].t]}.`;
      else if(h.length>=2)why=`It allows ${r.san}, forking ${yr} ${PN[h[0].t]} and ${PN[h[1].t]}.`;
      else if(chk)why=`It allows the strong check ${r.san}.`;
      else why=`It lets the opponent play ${r.san}.`}}
  let better='';
  if(bm){const B=bm.m;
    if(a&&a.mate!=null&&((m.color==='w'&&a.mate>0)||(m.color==='b'&&a.mate<0)))better=`${Yo} had mate in ${Math.abs(a.mate)} starting with ${B.san}.`;
    else if(B.captured)better=`Better was ${B.san}, which takes the ${PN[B.captured]}.`;
    else better=`Better was ${B.san}: it ${join(purpose(before,B))}.`}
  let cost='';if(a&&b&&a.mate==null&&b.mate==null){const d=Math.round(((m.color==='w'?a.cp-b.cp:b.cp-a.cp))/10)/10;if(d>=0.5)cost=` That costs about ${d.toFixed(1)} pawns.`}
  return `${t} ${why}${cost} ${better}`.replace(/\s+/g,' ').trim();
}

/* ---------- REVIEW ---------- */
const R={data:null,pos:[],moves:[],ev:[],best:[],cls:[],i:0,go(){}};
const CLS={blunder:['??','Blunder','t-blunder'],mistake:['?','Mistake','t-mistake'],inacc:['?!','Inaccuracy','t-inacc'],best:['★','Best move','t-best'],good:['✓','Good','t-good']};
async function openReview(data){
  await open();setMode('review');R.data=data;const my=token;
  const {start,sans}=parsePgn(data.pgn||'');const c=new Chess(start);
  R.pos=[c.fen()];R.moves=[];
  for(const s of sans){const m=c.move(s,{sloppy:true});if(!m)break;R.moves.push(m);R.pos.push(c.fen())}
  R.me=data.color==='black'?'b':'w';board.flip=R.me==='b';
  const key='cc_rev2_'+(data.url||'')+'_'+R.moves.length;const cached=data.url?ls.get(key,null):null;
  R.ev=cached?cached.ev:[];R.best=cached?cached.best:[];R.cls=[];R.i=R.moves.length;
  $('#labSide',root).innerHTML=`<div class="panel"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><h3 style="margin:0">Game review</h3><button class="btn ghost" id="rvPick" style="min-height:36px">☰ Pick another game</button></div>
      <div>${esc(data.title||'')}</div>
      <div class="lab-hint">${esc(data.sub||'')}</div>
      <div id="rvProg"><div class="lab-hint" id="rvPt" style="margin-top:8px"></div><div class="prog"><i id="rvBar"></i></div></div></div>
    <div class="panel" id="rvSum"></div>
    <div class="panel"><div id="rvNow"></div><div class="ctl" style="margin-top:10px"><button class="btn ghost" id="rvF">⏮</button><button class="btn ghost" id="rvP">◀ Prev</button><button class="btn ghost" id="rvN">Next ▶</button><button class="btn ghost" id="rvL">⏭</button><button class="btn ghost" id="rvA">Analyze from here</button>${data.url?`<a class="btn ghost" style="display:inline-grid;place-items:center;text-decoration:none" href="${esc(data.url)}" target="_blank" rel="noopener">Chess.com ↗</a>`:''}</div></div>
    <div class="panel"><h3>Moves</h3><div class="mlist" id="rvList"></div></div>`;
  $('#rvPick',root).onclick=()=>openPicker();
  $('#rvF',root).onclick=()=>R.go(0);$('#rvP',root).onclick=()=>R.go(R.i-1);$('#rvN',root).onclick=()=>R.go(R.i+1);$('#rvL',root).onclick=()=>R.go(R.moves.length);
  $('#rvA',root).onclick=()=>openAnalyze(R.pos[R.i],board.flip);
  $('#rvList',root).addEventListener('click',e=>{const b=e.target.closest('.mv');if(b)R.go(+b.dataset.i)});
  R.go=i=>{R.i=Math.max(0,Math.min(R.moves.length,i));R.nav=true;renderReview()};
  classify();renderReview();
  if(R.ev.length<R.pos.length){
    $('#rvProg',root).hidden=false;
    for(let i=0;i<R.pos.length;i++){
      if(my!==token)return;
      if(R.ev[i])continue;
      const cg=new Chess(R.pos[i]);const t=terminal(cg);
      if(t){R.ev[i]=t;R.best[i]=null}
      else{const r=await Eng.search({fen:R.pos[i],depth:14,cancelled:()=>my!==token}).catch(e=>{sideMsg(e.message);return null});
        if(my!==token||!r)return;const L=r.lines[0]||{cp:0,mate:null};R.ev[i]={cp:L.cp,mate:L.mate};R.best[i]=r.best}
      $('#rvPt',root).textContent=`Stockfish is checking move ${Math.ceil(i/2)||1} of ${Math.ceil(R.moves.length/2)}…`;
      $('#rvBar',root).style.width=(100*(i+1)/R.pos.length)+'%';
      if(i%4===0||i===R.pos.length-1){classify();renderReview()}
    }
    if(data.url)ls.set(key,{ev:R.ev,best:R.best});
  }
  $('#rvProg',root).hidden=true;classify();renderReview();
  if(my!==token)return;
  const mine=R.cls.map((c,j)=>({c,j})).filter(x=>R.moves[x.j].color===R.me);
  const nb=mine.filter(x=>x.c==='blunder').length,nm=mine.filter(x=>x.c==='mistake').length;
  const a=R.acc[R.me].length?Math.round(R.acc[R.me].reduce((x,y)=>x+y,0)/R.acc[R.me].length):null;
  const fb=mine.find(x=>x.c==='blunder'||x.c==='mistake');
  coach(`Review done: ${a!=null?a+'% accuracy, ':''}${nb} blunder${nb===1?'':'s'}, ${nm} mistake${nm===1?'':'s'}.`,
    fb?`Your first big slip was move ${Math.floor(fb.j/2)+1}${R.moves[fb.j].color==='b'?'…':'.'} ${R.moves[fb.j].san}. Jump there and compare it with the green arrow.`:'No big slips from you. Well played.');
}
function classify(){
  R.cls=[];R.acc={w:[],b:[]};
  for(let k=0;k<R.moves.length;k++){
    const a=R.ev[k],b=R.ev[k+1];if(!a||!b){R.cls.push(null);continue}
    const side=R.moves[k].color;const pa=evWp(a),pb=evWp(b);
    const before=side==='w'?pa:100-pa,after=side==='w'?pb:100-pb,loss=Math.max(0,before-after);
    const played=R.moves[k].from+R.moves[k].to+(R.moves[k].promotion||'');
    let c=loss>=15?'blunder':loss>=10?'mistake':loss>=5?'inacc':(R.best[k]&&R.best[k].slice(0,4)===played.slice(0,4)?'best':'good');
    R.cls.push(c);R.acc[side].push(Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*loss)-3.1669)));
  }
}
function renderReview(){
  if(mode!=='review')return;
  const i=R.i,c=new Chess(R.pos[i]);const mv=R.moves[i-1];
  const arrows=[];
  if(i>0&&R.best[i-1]&&R.cls[i-1]&&R.cls[i-1]!=='best'){const b=R.best[i-1];arrows.push([b.slice(0,2),b.slice(2,4),'#3d9a5a'])}
  board.set(c,mv?[mv.from,mv.to]:null,arrows);
  setBar($('#evb',root),R.ev[i],board.flip);
  const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
  const cnt=(side,k)=>R.cls.filter((x,j)=>x===k&&R.moves[j].color===side).length;
  const box=side=>{const a=avg(R.acc[side]);return `<div><div class="who">${side===R.me?'You':'Opponent'} · ${side==='w'?'White':'Black'}</div><div class="big2">${a==null?'…':a+'%'}</div><div class="lab-hint">accuracy</div>
    <div style="margin-top:6px;font-size:18px"><span class="tag t-blunder">??</span> ${cnt(side,'blunder')} <span class="tag t-mistake">?</span> ${cnt(side,'mistake')} <span class="tag t-inacc">?!</span> ${cnt(side,'inacc')}</div></div>`};
  $('#rvSum',root).innerHTML=`<div class="stats">${box(R.me)}${box(R.me==='w'?'b':'w')}</div>`;
  let now='';
  if(i===0)now=`<div class="banner">Start position</div><div class="lab-hint">Use ◀ ▶ or your arrow keys to step through the game.</div>`;
  else{const cl=R.cls[i-1];const num=Math.ceil(i/2)+(mv.color==='w'?'. ':'… ');
    now=`<div class="banner">${num}${esc(mv.san)} ${cl?`<span class="tag ${CLS[cl][2]}">${CLS[cl][0]}</span> <span style="font-size:20px">${CLS[cl][1]}</span>`:''}</div>
      <div class="lab-hint">Eval after: ${esc(evTxt(R.ev[i])||'…')}</div>
      <div class="explain">${esc(explain(i-1))}</div>
      ${R.best[i-1]&&cl&&cl!=='best'?`<div class="lab-hint" style="margin-top:4px">Green arrow = Stockfish's move</div>`:''}`}
  $('#rvNow',root).innerHTML=now;
  if(R.nav&&i>0&&R.cls[i-1]&&R.lastSaid!==i){R.lastSaid=i;R.nav=false;const cl=R.cls[i-1];
    coach(`${Math.ceil(i/2)}${mv.color==='b'?'…':'.'} ${mv.san}: ${CLS[cl][1]}${cl==='blunder'?'!':''}`,explain(i-1).replace(/^(Best move!|Good move\.)\s*/,''))}
  let h='';for(let k=0;k<R.moves.length;k+=2){
    const cell=j=>{if(j>=R.moves.length)return'<span></span>';const cl=R.cls[j];return `<button class="mv${R.i===j+1?' on':''}" data-i="${j+1}">${esc(R.moves[j].san)}${cl&&cl!=='good'?`<span class="tag ${CLS[cl][2]}">${CLS[cl][0]}</span>`:''}</button>`};
    h+=`<span class="n">${k/2+1}.</span>${cell(k)}${cell(k+1)}`}
  const L=$('#rvList',root);const keep=L.scrollTop;L.innerHTML=h;L.scrollTop=keep;const on=L.querySelector('.on');
  if(on){const lr=L.getBoundingClientRect(),or=on.getBoundingClientRect();if(or.top<lr.top)L.scrollTop-=lr.top-or.top;else if(or.bottom>lr.bottom)L.scrollTop+=or.bottom-lr.bottom}
}

/* ---------- ANALYZE ---------- */
const A={game:null,hist:[],move(){}};
async function openAnalyze(fen,flip){
  await open();setMode('analyze');
  A.game=new Chess(fen||START);A.hist=[];if(flip!=null)board.flip=flip;
  $('#labSide',root).innerHTML=`<div class="panel"><h3>Analysis board</h3><div class="lab-hint">Click a piece, then a square, to move. Stockfish analyzes every position.</div></div>
    <div class="panel"><div class="lab-hint" id="anD">Starting Stockfish…</div><div class="lines" id="anL" style="margin-top:8px"></div></div>
    <div class="panel"><div class="ctl"><button class="btn ghost" id="anU">↶ Undo</button><button class="btn ghost" id="anFl">⇅ Flip</button><button class="btn ghost" id="anR">Reset</button><button class="btn ghost" id="anB">Play best move</button></div>
      <div style="margin-top:12px"><label class="lab-hint" for="anFen">Position (FEN)</label><input id="anFen" class="fen" spellcheck="false"><div class="ctl" style="margin-top:8px"><button class="btn ghost" id="anLoad">Load position</button><button class="btn ghost" id="anCopy">Copy</button></div><p class="err" id="anErr"></p></div></div>`;
  $('#anU',root).onclick=()=>{if(A.game.undo()){A.hist.pop();A.upd()}};
  $('#anFl',root).onclick=()=>{board.flip=!board.flip;A.upd()};
  $('#anR',root).onclick=()=>{A.game=new Chess();A.hist=[];A.upd()};
  $('#anB',root).onclick=()=>{const b=A.bestNow;if(b)A.move({from:b.slice(0,2),to:b.slice(2,4),promotion:b[4]})};
  $('#anLoad',root).onclick=()=>{const f=$('#anFen',root).value.trim();const c=new Chess();if(!c.load(f)){$('#anErr',root).textContent='That position (FEN) is not valid.';return}$('#anErr',root).textContent='';A.game=c;A.hist=[];A.upd()};
  $('#anCopy',root).onclick=async()=>{try{await navigator.clipboard.writeText(A.game.fen());$('#anCopy',root).textContent='Copied'}catch(_){}};
  A.move=m=>{const r=A.game.move(m);if(r){A.hist.push(r);A.upd()}};
  A.upd=()=>{
    const my=++token;Eng.stop();const g=A.game,last=A.hist[A.hist.length-1];
    board.set(g,last?[last.from,last.to]:null,[]);$('#anFen',root).value=g.fen();A.bestNow=null;
    const t=terminal(g);
    if(t){setBar($('#evb',root),t,board.flip);$('#anD',root).textContent=g.in_checkmate()?'Checkmate.':'Game over: draw.';$('#anL',root).innerHTML='';return}
    const fen=g.fen();let lastDraw=0;
    const show=(lines,depth,final)=>{if(my!==token)return;const now=performance.now();if(now-lastDraw<120&&!final)return;lastDraw=now;
      setBar($('#evb',root),lines[0],board.flip);A.bestNow=lines[0]&&lines[0].pv[0];A.lines=lines;A.fen=fen;
      if(A.bestNow)board.arrows=[[A.bestNow.slice(0,2),A.bestNow.slice(2,4),'#3d9a5a']],board.draw();
      $('#anD',root).textContent='Stockfish · depth '+depth;
      $('#anL',root).innerHTML=lines.map(L=>`<div class="line"><span class="ev">${esc(evTxt(L))}</span><span class="pv">${esc(pvSan(fen,L.pv))}</span></div>`).join('')};
    Eng.search({fen,depth:18,multipv:3,onInfo:show,cancelled:()=>my!==token}).then(r=>{if(r&&my===token&&r.lines.length){show(r.lines,Math.max(...r.lines.map(l=>l.depth||0)),true);const L0=r.lines[0],e=L0.mate!=null?Math.abs(L0.mate):L0.cp;const side=g.turn()==='w'?'White':'Black';coach(`Best move here: ${uciToSan(fen,r.best)}.`,L0.mate!=null?(L0.mate>0?'White':'Black')+` has mate in ${Math.abs(L0.mate)}.`:Math.abs(L0.cp)<40?'The position is about equal.':(L0.cp>0?'White':'Black')+` is better by about ${(Math.abs(L0.cp)/100).toFixed(1)} pawns.`)}}).catch(e=>{$('#anD',root).textContent=e.message});
  };
  A.upd();
}

/* ---------- PLAY ---------- */
const LV=[[0,1,150],[2,2,200],[4,4,300],[7,6,400],[10,8,600],[13,11,800],[16,14,1000],[20,18,1500]];
const P={game:null,me:'w',lv:ls.get('cc_lv',3),live:false,move(){}};
async function openPlay(){
  await open();setMode('play');P.live=false;
  if(!P.game){P.game=new Chess();P.live=false}
  board.flip=P.me==='b';board.set(P.game,null,[]);setBar($('#evb',root),null,board.flip);
  $('#labSide',root).innerHTML=`<div class="panel"><h3>Play Stockfish</h3>
      <div class="lab-hint">Level (1 = easiest, 8 = strongest)</div><div class="lv" id="plLv">${LV.map((_,i)=>`<button class="btn ghost" data-l="${i}" aria-pressed="${i===P.lv}">${i+1}</button>`).join('')}</div>
      <div class="lab-hint" style="margin-top:10px">Your color</div><div class="ctl" id="plCol"><button class="btn ghost" data-c="w">White</button><button class="btn ghost" data-c="b">Black</button><button class="btn ghost" data-c="r">Random</button></div>
      <div class="ctl" style="margin-top:12px"><button class="btn" id="plNew">New game</button></div></div>
    <div class="panel"><div class="banner" id="plSt">Pick a level and color, then press New game.</div><div class="ctl" style="margin-top:10px"><button class="btn ghost" id="plU">↶ Take back</button><button class="btn ghost" id="plRs">Resign</button><button class="btn ghost" id="plRv" hidden>Review this game</button></div></div>
    <div class="panel"><h3>Moves</h3><div class="mlist" id="plList"></div></div>`;
  const mark=()=>{for(const b of root.querySelectorAll('#plLv button'))b.setAttribute('aria-pressed',+b.dataset.l===P.lv);for(const b of root.querySelectorAll('#plCol button'))b.setAttribute('aria-pressed',b.dataset.c===P.col)};
  P.col=P.col||'w';mark();
  $('#plLv',root).onclick=e=>{const b=e.target.closest('button');if(b){P.lv=+b.dataset.l;ls.set('cc_lv',P.lv);mark()}};
  $('#plCol',root).onclick=e=>{const b=e.target.closest('button');if(b){P.col=b.dataset.c;mark()}};
  $('#plNew',root).onclick=()=>{token++;Eng.stop();P.game=new Chess();P.me=P.col==='r'?(Math.random()<.5?'w':'b'):P.col;board.flip=P.me==='b';P.live=true;P.over='';P.upd();coach(`New game vs Stockfish level ${P.lv+1}.`,`You have ${P.me==='w'?'White':'Black'}. Develop your pieces, castle early, and check for threats every move.`);if(P.game.turn()!==P.me)P.think()};
  $('#plU',root).onclick=()=>{if(!P.game||P.over)return;token++;Eng.stop();P.game.undo();if(P.game.turn()!==P.me)P.game.undo();P.live=true;P.upd()};
  $('#plRs',root).onclick=()=>{if(!P.live)return;P.live=false;P.over='You resigned. Stockfish wins.';token++;Eng.stop();P.upd();coach('You resigned.','Press Review this game to find the move where it went wrong.')};
  $('#plRv',root).onclick=()=>openReview({pgn:P.game.pgn(),color:P.me==='w'?'white':'black',title:'You vs Stockfish level '+(P.lv+1),sub:new Date().toLocaleDateString()});
  P.move=m=>{if(!P.live||P.game.turn()!==P.me)return;if(P.game.move(m)){P.upd();if(!P.end())P.think()}};
  P.end=()=>{const g=P.game;if(!g.game_over())return false;P.live=false;
    P.over=g.in_checkmate()?(g.turn()===P.me?'Checkmate. Stockfish wins.':'Checkmate! You win.'):g.in_stalemate()?'Stalemate: draw.':g.in_threefold_repetition()?'Draw by repetition.':g.insufficient_material()?'Draw: not enough material.':'Draw.';P.upd();
    const won=g.in_checkmate()&&g.turn()!==P.me;coach(won?`You beat level ${P.lv+1}!`:P.over,won?(P.lv<7?`Try level ${P.lv+2} next.`:'You beat the strongest level. Impressive.'):'Press Review this game to see where it turned.');return true};
  P.think=()=>{const my=++token;const [skill,depth,mt]=LV[P.lv];P.upd('Stockfish is thinking…');
    Eng.search({fen:P.game.fen(),skill,depth,movetime:mt,cancelled:()=>my!==token}).then(r=>{if(!r||my!==token||!P.live)return;
      const b=r.best;if(b&&b!=='(none)')P.game.move({from:b.slice(0,2),to:b.slice(2,4),promotion:b[4]||'q'});P.upd();P.end()}).catch(e=>P.upd(e.message))};
  P.upd=(msg)=>{const g=P.game,h=g.history({verbose:true}),last=h[h.length-1];board.set(g,last?[last.from,last.to]:null,[]);
    $('#plSt',root).textContent=P.over||msg||(P.live?(g.turn()===P.me?'Your move'+(g.in_check()?' (check!)':''):'Stockfish is thinking…'):'Pick a level and color, then press New game.');
    $('#plRv',root).hidden=!P.over||h.length<2;
    let s='';for(let k=0;k<h.length;k+=2)s+=`<span class="n">${k/2+1}.</span><span class="mv">${esc(h[k].san)}</span><span class="mv">${h[k+1]?esc(h[k+1].san):''}</span>`;
    const L=$('#plList',root);L.innerHTML=s;L.scrollTop=L.scrollHeight};
  P.upd();
}

/* ---------- GAME PICKER ---------- */
const DRAWS=new Set(['agreed','repetition','stalemate','insufficient','50move','timevsinsufficient']);
const LOSEC={checkmated:'checkmated',resigned:'resigned',timeout:'lost on time',abandoned:'abandoned'};
const WINC={checkmated:'by checkmate',resigned:'opponent resigned',timeout:'on time',abandoned:'opponent left',timevsinsufficient:'on time'};
const TCN={rapid:'Rapid',blitz:'Blitz',bullet:'Bullet',daily:'Daily'};
const Pk={mine:[],user:'',view:null,cache:{}};
function opName(eco){const seg=decodeURIComponent((eco||'').split('/').pop()||'');const w=[];for(const x of seg.split('-')){if(/^\d/.test(x))break;w.push(x)}return w.join(' ')||'Unknown opening'}
function normG(g,u){
  const me=g.white.username.toLowerCase()===u?'white':'black',mine=g[me],opp=g[me==='white'?'black':'white'];
  const out=mine.result==='win'?'W':DRAWS.has(mine.result)?'D':'L';
  return {pgn:g.pgn||'',url:g.url,color:me,me:mine.username,rating:mine.rating,opp:opp.username,oppR:opp.rating,out,tc:g.time_class,end:g.end_time*1000,cause:out==='L'?mine.result:opp.result,name:opName(g.eco)};
}
const howTxt=g=>g.out==='D'?'Draw':g.out==='W'?'Win '+(WINC[g.cause]||''):'Loss, '+(LOSEC[g.cause]||g.cause);
function reviewGame(g){openReview({pgn:g.pgn,url:g.url,color:g.color,title:`${g.me} (${g.rating}) vs ${g.opp} (${g.oppR})`,
  sub:`${new Date(g.end).toLocaleDateString()} · ${TCN[g.tc]||g.tc} · ${howTxt(g)} · ${g.name}`}).catch(()=>{})}
const row=(g,i)=>`<button class="grow" data-i="${i}"><span class="rt ${g.out}">${g.out}</span><span class="o">vs <b>${esc(g.opp)}</b> <span class="lab-hint">(${esc(g.oppR)})</span></span><span class="lab-hint">${esc(new Date(g.end).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</span><span class="m">${esc(TCN[g.tc]||g.tc)} · ${esc(g.color==='white'?'White':'Black')} · ${esc(howTxt(g))} · ${esc(g.name)}</span></button>`;
async function fetchGames(u){
  u=u.trim().toLowerCase();if(Pk.cache[u])return Pk.cache[u];
  const r=await fetch('https://api.chess.com/pub/player/'+encodeURIComponent(u)+'/games/archives');
  if(r.status===404)throw new Error('No Chess.com player named "'+u+'".');
  if(!r.ok)throw new Error('Chess.com returned an error ('+r.status+'). Try again in a minute.');
  const arch=((await r.json()).archives||[]).slice(-2).reverse();let games=[];
  for(const a of arch){const m=await fetch(a).then(x=>x.ok?x.json():{games:[]}).catch(()=>({games:[]}));games=games.concat((m.games||[]).filter(g=>g.rules==='chess'&&g.pgn))}
  const list=games.map(g=>normG(g,u)).sort((a,b)=>b.end-a.end).slice(0,50);Pk.cache[u]=list;return list;
}
async function openPicker(view){
  await open();setMode('review');
  if(view!==undefined)Pk.view=view;
  board.flip=false;board.set(new Chess(),null,[]);setBar($('#evb',root),null,false);
  const mine=Pk.mine,v=Pk.view;
  const opps=[];const seen=new Set();for(const g of mine){const k=g.opp.toLowerCase();if(!seen.has(k)){seen.add(k);opps.push(g.opp)}if(opps.length>=16)break}
  const side=$('#labSide',root);
  if(v){
    side.innerHTML=`<div class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="margin:0">Games of ${esc(v)}</h3><button class="btn ghost" id="pkBack" style="min-height:36px">← Back</button></div>
      <div class="lab-hint" id="pkSt" style="margin:6px 0 10px">Loading their recent games from Chess.com…</div><div class="glist" id="pkL"></div></div>`;
    $('#pkBack',root).onclick=()=>openPicker(null);
    try{const list=await fetchGames(v);if(mode!=='review'||Pk.view!==v)return;
      $('#pkSt',root).textContent=list.length?`${list.length} recent games. Click one to review it with Stockfish.`:'No standard chess games in the last two months.';
      $('#pkL',root).innerHTML=list.map(row).join('');
      $('#pkL',root).onclick=e=>{const b=e.target.closest('.grow');if(b)reviewGame(list[+b.dataset.i])};
    }catch(e){$('#pkSt',root).textContent=e.message}
    return;
  }
  const last=mine[0];
  side.innerHTML=`<div class="panel"><h3>Pick a game to review</h3>
      ${last?`<button class="btn lastg" id="pkLast"><div style="font-size:16px;opacity:.85">Last game</div><div style="font-size:22px">${last.out==='W'?'Win':last.out==='D'?'Draw':'Loss'} vs ${esc(last.opp)} (${esc(last.oppR)})</div><div style="font-size:16px;opacity:.85">${esc(TCN[last.tc]||last.tc)} · ${esc(new Date(last.end).toLocaleDateString())} · ${esc(last.name)}</div></button>`:'<div class="lab-hint">Link your Chess.com account to see your games here.</div>'}
    </div>
    <div class="panel"><h3>Look up a player</h3><form class="lsearch" id="pkF"><input id="pkU" class="fen" placeholder="Any Chess.com username" aria-label="Chess.com username" spellcheck="false" autocomplete="off"><button class="btn">Search</button></form>
      ${opps.length?`<div class="lab-hint" style="margin:12px 0 6px">Past opponents</div><div class="chips" id="pkO">${opps.map(o=>`<button class="btn ghost" data-u="${esc(o)}">${esc(o)}</button>`).join('')}</div>`:''}</div>
    ${mine.length?`<div class="panel"><h3>Your recent games</h3><div class="glist" id="pkL">${mine.slice(0,40).map(row).join('')}</div></div>`:''}`;
  if(last)$('#pkLast',root).onclick=()=>reviewGame(last);
  const L=$('#pkL',root);if(L)L.onclick=e=>{const b=e.target.closest('.grow');if(b)reviewGame(mine[+b.dataset.i])};
  const O=$('#pkO',root);if(O)O.onclick=e=>{const b=e.target.closest('button');if(b)openPicker(b.dataset.u)};
  $('#pkF',root).onsubmit=e=>{e.preventDefault();const u=$('#pkU',root).value.trim();if(u)openPicker(u)};
}

/* ---------- position questions from the coach ---------- */
const sideName=t=>t==='w'?'White':'Black';
function evalWords(e,fen){if(!e)return'';if(e.mate!=null){if(e.mate===0)return'It is checkmate.';return `${e.mate>0?'White':'Black'} has mate in ${Math.abs(e.mate)}.`}
  const a=Math.abs(e.cp);return a<40?'The position is about equal.':`${e.cp>0?'White':'Black'} is ${a<120?'slightly':a<300?'clearly':'much'} better (${evTxt(e)}).`}
async function posAnswer(kind){
  if(!root||root.hidden||!mode)return null;
  if(mode==='analyze'){
    if(!A.game)return null;const fen=A.game.fen(),t=terminal(A.game);if(t)return{h:A.game.in_checkmate()?'It is checkmate.':'The game is over: draw.',b:''};
    if(!A.lines||A.fen!==fen)return{h:'Stockfish is still thinking about this position.',b:'Ask me again in a second.'};
    const L=A.lines[0];return kind==='eval'?{h:evalWords(L,fen),b:`Best move: ${uciToSan(fen,L.pv[0])}. Line: ${pvSan(fen,L.pv,6)}`}:{h:`Best move: ${uciToSan(fen,L.pv[0])}.`,b:`${evalWords(L,fen)} The idea: ${pvSan(fen,L.pv,6)}`};
  }
  if(mode==='review'){
    if(!R.pos.length)return{h:'Pick a game first.',b:'Choose one from the list and I will talk you through it.'};
    const i=R.i,fen=R.pos[i],e=R.ev[i],b=R.best[i];if(!e)return{h:'Stockfish has not reached this move yet.',b:'Give it a few seconds.'};
    const turn=fen.split(' ')[1];
    if(kind==='eval')return{h:evalWords(e,fen),b:b?`${sideName(turn)} to move. Best here was ${uciToSan(fen,b)}.`:''};
    const nx=R.moves[i];return{h:b?`Best move here: ${uciToSan(fen,b)} for ${sideName(turn)}.`:'There are no moves left here.',b:nx?`In the game, ${sideName(turn)} played ${nx.san}${R.cls[i]?' ('+CLS[R.cls[i]][1].toLowerCase()+')':''}.`:''};
  }
  if(mode==='play'){
    if(!P.game)return null;if(P.game.game_over())return{h:'The game is over.',b:'Start a new game, or review this one.'};
    if(P.game.turn()!==P.me)return{h:'Wait for Stockfish to move.',b:''};
    const fen=P.game.fen();const r=await Eng.search({fen,depth:12});if(!r)return null;const L=r.lines[0]||{};
    return kind==='eval'?{h:evalWords(L,fen),b:''}:{h:`Hint: try ${uciToSan(fen,r.best)}.`,b:evalWords(L,fen)};
  }
  return null;
}

/* ---------- shared helpers for the course ---------- */
async function evaluate(fen,depth=13){await loadChess();const c=new Chess();if(!c.load(fen))return{bad:true};const t=terminal(c);if(t)return{over:c.in_checkmate()?'checkmate':'draw',e:t};
  const r=await Eng.search({fen,depth});if(!r)return null;const L=r.lines[0]||{cp:0,mate:null};return{best:r.best,bestSan:uciToSan(fen,r.best),e:{cp:L.cp,mate:L.mate},txt:evTxt(L),pv:pvSan(fen,L.pv||[],6)}}
window.Lab={loadChess,makeBoard:(el,o)=>Board(el,o),setBar,evaluate,evTxt,evWp,pickUser:u=>openPicker(u).catch(()=>{}),posAnswer,mode:()=>root&&!root.hidden?mode:'',setGames:(g,u)=>{Pk.mine=(g||[]).filter(x=>x.pgn);Pk.user=u||''},reviewGame,pick:()=>openPicker(null).catch(()=>{}),review:d=>openReview(d).catch(()=>{}),analyze:f=>openAnalyze(f).catch(()=>{}),play:()=>openPlay().catch(()=>{}),close};
})();
