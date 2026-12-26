import {LEAGUES,leagueById} from './leagues.js';

const $=s=>document.querySelector(s);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const state={gender:store.get('gender','all'),sport:store.get('sport','all'),league:store.get('league','all'),watch:store.get('watch','all'),q:'',games:[],favs:store.get('favs',{}),sizes:store.get('sizes',{}),loaded:false};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sizeOf=l=>state.sizes[l.id]||l.size;

// show how many games are close in the browser tab
function countClose(){
  const n=state.games.filter(g=>g.live&&g.close&&(g.ch.tv.length||g.ch.streaming.length)).length;
  document.title=(n?`(${n} close) `:'')+'On Now: live sports on TV';
}
let busy=false;
async function load(){
  if(busy)return;busy=true;$('#refresh').disabled=true;
  try{
    const r=await fetch('/api/scoreboard',{signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw new Error('error '+r.status);
    const {games,failed,updated}=await r.json();
    // keep the previous games for any league that failed this round
    const kept=state.games.filter(g=>failed.includes(g.league.id));
    state.games=games.map(g=>({...g,league:leagueById.get(g.leagueId),start:new Date(g.start)})).filter(g=>g.league).concat(kept);
    state.loaded=true;
    $('#updated').textContent='Updated '+new Date(updated).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'. Refreshes every minute.';
    $('#status').textContent=failed.length?"Couldn't load: "+failed.map(id=>leagueById.get(id)?.label).join(', ')+'.':'';
  }catch(err){
    $('#status').textContent="Couldn't load scores ("+err.message+'). Check your connection, then press Refresh.'+(state.loaded?' Showing the last results.':'');
  }
  busy=false;$('#refresh').disabled=false;render();countClose();
}

// team ids are only unique within a league (soccer clubs keep one id across competitions)
const favScope=l=>l.sport==='Soccer'?'soccer-'+l.gender:l.id;
const favKey=(g,t)=>favScope(g.league)+'|'+(t.id||t.name);
// move favorites saved in the old format, using the league that was starred
for(const [key,fav] of Object.entries(state.favs)){
  const parts=key.split('|'),league=parts.length===3&&LEAGUES.find(l=>l.label===fav.league);
  if(!league)continue;
  delete state.favs[key];state.favs[favScope(league)+'|'+parts[2]]=fav;
  store.set('favs',state.favs);
}
const isFav=g=>g.teams.some(t=>state.favs[favKey(g,t)]);
function card(g){
  // one tag each for TV and streaming; any extras become "+1" so every header stays one line
  const tag=(list,cls,where)=>{
    if(!list.length)return '';
    const name=`<span>${esc(list[0])}</span>`;
    // only tags with more to show are tappable
    return list.length>1?`<button type="button" class="ch more${cls}" aria-expanded="false" aria-label="${where}: ${esc(list.join(', '))}" data-where="${where}" data-list="${esc(JSON.stringify(list))}">${name}<small>+${list.length-1}</small></button>`:`<span class="ch${cls}" title="${where}">${name}</span>`;
  };
  const time=g.start.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  return `<article class="game ${g.live?'live':''}${g.final?' final':''}${g.close?' close':''}" data-id="${esc(g.id)}">
  <div class="top"><span class="lg" title="${esc(g.league.label)}">${esc(g.league.label)}</span><span class="tags">${g.final?'':tag(g.ch.tv,'','On TV')+tag(g.ch.streaming,' stream','Streaming')}</span></div>
  ${g.title?`<h3 class="title" style="margin:0">${esc(g.title)}</h3>`:''}
  ${g.teams.map(t=>`<div class="team${g.final&&t.winner?' won':''}" ${t.color?`style="--c:${t.color}"`:''}>
    ${t.logo?`<img src="${esc(t.logo)}" alt="" onerror="this.remove()">`:''}
    <span class="nm">${t.rank?`<small>${t.rank}</small> `:''}${esc(t.name)}</span>
    <button type="button" class="star" data-fav="${esc(favKey(g,t))}" data-name="${esc(t.name)}" data-league="${esc(g.league.label)}" aria-pressed="${!!state.favs[favKey(g,t)]}" aria-label="Favorite ${esc(t.name)}" title="Favorite ${esc(t.name)}">${state.favs[favKey(g,t)]?'★':'☆'}</button>
    <span class="num">${g.live||g.final?esc(t.score):''}</span></div>`).join('')}
  <div class="clock">${esc(g.live||g.final?g.clock:'Starts '+time)}${g.close?'<span class="flag">Close game</span>':''}${g.eventId?`<button type="button" class="open" data-open="${esc(g.id)}" aria-label="Stats for ${esc(g.teams.map(t=>t.name).join(' and '))}">Stats ›</button>`:''}</div></article>`;
}
const isRecent=g=>g.final&&g.start>Date.now()-18*36e5;
function passes(g,{ignoreSport,ignoreLeague}={}){
  const {gender,sport,league,q}=state;
  if(gender!=='all'&&g.league.gender!==gender&&g.league.gender!=='x')return false;
  if(!ignoreSport&&sport!=='all'&&g.league.sport!==sport)return false;
  if(!ignoreSport&&!ignoreLeague&&league!=='all'&&g.league.id!==league)return false;
  return !q||(g.league.label+' '+g.teams.map(t=>t.name).join(' ')).toLowerCase().includes(q);
}
let allFinals=false;
function renderFinals(){
  // your teams first, then main leagues, then the latest games
  const rank=g=>['big','mid','small'].indexOf(sizeOf(g.league));
  const list=state.games.filter(g=>isRecent(g)&&passes(g)).sort((a,b)=>isFav(b)-isFav(a)||rank(a)-rank(b)||LEAGUES.indexOf(a.league)-LEAGUES.indexOf(b.league)||b.start-a.start);
  $('#finals').innerHTML=list.length?`<div class="small">${(allFinals?list:list.slice(0,12)).map(g=>card(g)).join('')}</div>`:'<p class="none">No finished games match these filters.</p>';
  $('#allfinals').hidden=list.length<=12;
  $('#allfinals').textContent=allFinals?'Show fewer':`Show all ${list.length}`;
}
function matches(g,{ignoreSport,ignoreLeague}={}){
  const {gender,sport,league,watch,q}=state;
  if(!g.ch.tv.length&&!g.ch.streaming.length)return false;
  if(watch==='tv'&&!g.ch.tv.length)return false;
  if(watch==='stream'&&!g.ch.streaming.length)return false;
  if(gender!=='all'&&g.league.gender!==gender&&g.league.gender!=='x')return false;
  if(!ignoreSport&&sport!=='all'&&g.league.sport!==sport)return false;
  if(!ignoreSport&&!ignoreLeague&&league!=='all'&&g.league.id!==league)return false;
  if(q&&!(g.title+' '+g.league.label+' '+g.teams.map(t=>t.name).join(' ')+' '+g.ch.tv.join(' ')+' '+g.ch.streaming.join(' ')).toLowerCase().includes(q))return false;
  return true;
}
function section(el,games,empty){
  const order=g=>LEAGUES.indexOf(g.league);
  games.sort((a,b)=>!!b.close-!!a.close||!a.ch.tv.length-!b.ch.tv.length||order(a)-order(b)||a.start-b.start);
  el.innerHTML=['big','mid','small'].map(s=>{
    const list=games.filter(g=>sizeOf(g.league)===s);
    return list.length?`<div class="${s}">${list.map(g=>card(g)).join('')}</div>`:'';
  }).join('')||`<p class="none">${empty}</p>`;
}
function slide(el){
  const on=el.querySelector('[aria-pressed=true]'),t=el.querySelector('.thumb');
  if(on&&t){t.style.width=on.offsetWidth+'px';t.style.transform=`translateX(${on.offsetLeft}px)`}
}
const slideAll=()=>document.querySelectorAll('.seg,.tabs').forEach(slide);
addEventListener('resize',slideAll);document.fonts?.ready.then(slideAll);
function chips(el,items,key){
  let thumb=el.querySelector('.thumb');
  if(!thumb){thumb=document.createElement('span');thumb.className='thumb';thumb.setAttribute('aria-hidden','true');el.append(thumb)}
  const old=new Map([...el.querySelectorAll('button')].map(b=>[b.dataset.v,b]));
  items.forEach(([v,text],i)=>{
    let b=old.get(v);old.delete(v);
    if(!b){b=document.createElement('button');b.type='button';b.dataset.v=v}
    if(b.innerHTML!==text)b.innerHTML=text;
    b.setAttribute('aria-pressed',state[key]===v);
    if(el.children[i]!==b)el.insertBefore(b,el.children[i]); // only move what changed, so focus stays put
  });
  old.forEach(b=>b.remove());
  slide(el);
  el.onclick=e=>{const b=e.target.closest('button');if(!b)return;state[key]=b.dataset.v;store.set(key,state[key]);render()};
}
// the league drop-down, grouped by sport, with live counts
let leagueHtml='';
function leagueMenu(leagues,live){
  const el=$('#league');
  const html='<option value="all">All leagues</option>'+[...new Set(leagues.map(l=>l.sport))].map(sport=>`<optgroup label="${esc(sport)}">${leagues.filter(l=>l.sport===sport).map(l=>{const n=live.filter(g=>g.league===l).length;return `<option value="${l.id}">${esc(l.label)}${n?` (${n} live)`:''}</option>`}).join('')}</optgroup>`).join('');
  if(html!==leagueHtml)el.innerHTML=leagueHtml=html; // untouched unless it changed, so an open menu stays open
  el.value=state.league;
  el.classList.toggle('on',state.league!=='all');
}
const startsSoon=(g,now)=>g.start>now-18e5&&g.start<=now+216e5;
function render(){
  const now=Date.now();
  hideTip();
  chips($('#gender'),[['all','All'],['m',"Men's"],['w',"Women's"]],'gender');
  chips($('#watch'),[['all','TV + streaming'],['tv','TV'],['stream','Streaming']],'watch');
  const live=state.games.filter(g=>g.live&&matches(g,{ignoreSport:true}));
  const soon=state.games.filter(g=>g.final?isRecent(g)&&passes(g,{ignoreSport:true}):(g.live||startsSoon(g,now))&&matches(g,{ignoreSport:true}));
  const sports=[...new Set(LEAGUES.map(l=>l.sport))].filter(s=>s===state.sport||soon.some(g=>g.league.sport===s));
  const count=n=>n?`<small>${n}</small>`:'';
  chips($('#sports'),[['all','All sports'+count(live.length)]].concat(sports.map(s=>[s,s+count(live.filter(g=>g.league.sport===s).length)])),'sport');
  // leagues with something to show, narrowed to the chosen sport
  const inSport=soon.filter(g=>state.sport==='all'||g.league.sport===state.sport);
  const leagues=LEAGUES.filter(l=>inSport.some(g=>g.league===l));
  // fall back to all if the chosen league belongs to another sport or has nothing on
  if(state.loaded&&state.league!=='all'&&!leagues.some(l=>l.id===state.league)){state.league='all';store.set('league','all')}
  leagueMenu(leagues,live);
  if(!state.loaded){$('#live').innerHTML=$('#next').innerHTML='<p class="none">No game data yet.</p>';return}
  const mine=state.games.filter(g=>isFav(g)&&!g.final&&(g.live||startsSoon(g,now))).sort((a,b)=>a.start-b.start);
  $('#mine').hidden=!mine.length;
  $('#fav-live').innerHTML=mine.filter(g=>g.live).map(card).join('');
  $('#fav-next').innerHTML=mine.filter(g=>!g.live).map(card).join('');
  renderFavList();
  renderFinals();
  section($('#live'),state.games.filter(g=>g.live&&!isFav(g)&&matches(g)),'Nothing live matches these filters.');
  section($('#next'),state.games.filter(g=>!g.live&&!g.final&&!isFav(g)&&startsSoon(g,now)&&matches(g)),'Nothing starting soon matches these filters.');
}

// channel list pop-up: opens on hover, tap or keyboard focus
let tipFor=null,pinned=false,hideTimer;
function showTip(b){
  clearTimeout(hideTimer);
  if(tipFor&&tipFor!==b){tipFor.setAttribute('aria-expanded','false');pinned=false}
  tipFor=b;b.setAttribute('aria-expanded','true');
  const tip=$('#tip');
  tip.innerHTML=`<p>${esc(b.dataset.where)}</p><ul>${JSON.parse(b.dataset.list).map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`;
  tip.hidden=false;
  // open beside the card so the score stays visible; below the tag only if neither side has room
  const r=b.getBoundingClientRect(),c=b.closest('.game').getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
  const right=c.right+8,left=c.left-w-8;
  const side=right+w<=innerWidth-8?right:left>=8?left:null;
  tip.style.left=(side??Math.max(8,Math.min(r.right-w,innerWidth-w-8)))+'px';
  tip.style.top=(side!=null?Math.max(8,Math.min(r.top,innerHeight-h-8)):r.bottom+6+h<innerHeight?r.bottom+6:r.top-h-6)+'px';
}
function hideTip(){clearTimeout(hideTimer);$('#tip').hidden=true;tipFor?.setAttribute('aria-expanded','false');tipFor=null;pinned=false}
// a short delay lets the pointer travel from the tag into the pop-up
const hideSoon=()=>{clearTimeout(hideTimer);if(!pinned)hideTimer=setTimeout(hideTip,350)};
const mouse=fn=>e=>{if(e.pointerType==='mouse')fn(e)};
document.addEventListener('pointerover',mouse(e=>{const b=e.target.closest('.more');if(b)showTip(b);else if(e.target.closest('#tip'))clearTimeout(hideTimer)}));
document.addEventListener('pointerout',mouse(e=>{
  const from=e.target.closest('.more,#tip');
  if(from&&!e.relatedTarget?.closest?.('.more,#tip'))hideSoon();
}));
document.addEventListener('click',e=>{
  const b=e.target.closest('.more');
  if(b){if(pinned&&tipFor===b)hideTip();else{showTip(b);pinned=true}}
  else if(!e.target.closest('#tip'))hideTip();
});
document.addEventListener('focusin',e=>{if(e.target.matches('.more:focus-visible'))showTip(e.target)});
document.addEventListener('focusout',e=>{if(e.target.matches('.more'))hideSoon()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip()});
addEventListener('scroll',hideTip,{passive:true});
addEventListener('resize',hideTip);
// ---- game detail panel ----
let openGame=null,openTimer;
const table=(head,rows,cls='')=>`<div class="scroll"><table class="${cls}">${head?`<thead><tr>${head.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>`:''}<tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const section2=(title,body)=>body?`<h3>${esc(title)}</h3>${body}`:'';
const who=a=>a?.athlete?.shortName||a?.athlete?.displayName||'';
const abbr=t=>t?.abbreviation||t?.shortDisplayName||t?.displayName||'';

function scoreByPeriod(d){
  const comps=[...(d.header?.competitions?.[0]?.competitors||[])].sort((a,b)=>(a.homeAway==='home')-(b.homeAway==='home'));
  const n=Math.max(0,...comps.map(c=>c.linescores?.length||0));
  if(!n)return '';
  const baseball=comps.some(c=>c.hits!=null);
  return table(['Team',...Array.from({length:n},(_,i)=>i+1),...(baseball?['R','H','E']:['Total'])],
    comps.map(c=>[abbr(c.team),...Array.from({length:n},(_,i)=>c.linescores?.[i]?.displayValue??''),c.score??'',...(baseball?[c.hits??'',c.errors??'']:[])]));
}
// the few team stats most fans check first, by sport
const KEY_STATS={
  Football:['total yards','turnovers','passing','rushing','possession'],
  Basketball:['fg%|field goal %|field goal pct','3p%|three point %|three point field goal %','rebounds','assists','turnovers'],
  Hockey:['shots|shots on goal|total shots','power play goals','hits','faceoff win %|faceoff percentage','penalty minutes'],
  Soccer:['possession','shots','on goal|shots on goal','corner kicks','fouls'],
  Baseball:['hits','home runs','strikeouts','walks','left on base'],
  Softball:['hits','home runs','strikeouts','walks'],
  Volleyball:['kills','aces','blocks|total blocks','hitting %|hitting percentage']
};
function teamStats(d,keys){
  const teams=[...(d.boxscore?.teams||[])].sort((a,b)=>(a.homeAway==='home')-(b.homeAway==='home'));
  if(teams.length!==2)return '';
  // most sports send a flat list; baseball sends groups
  const flat=t=>new Map((t.statistics||[]).flatMap(s=>s.stats?s.stats.map(x=>[s.name+x.name,x]):[[s.name,s]])
    .filter(([,x])=>x.displayValue!=null).map(([k,x])=>[k,[x.label||x.shortDisplayName||x.displayName||x.name,x.displayValue]]));
  const [a,b]=teams.map(flat);
  if(keys){ // big comparison rows for the headline stats only
    const all=[...a];
    const found=keys.map(names=>all.find(([,[label]])=>names.split('|').includes(String(label).toLowerCase()))).filter(Boolean);
    const pick=found.length>=3?found:all.slice(0,4);
    return pick.length?`<div class="keys"><div class="kteams"><span>${esc(abbr(teams[0].team))}</span><span>${esc(abbr(teams[1].team))}</span></div>${pick.map(([k,[label,v]])=>`<div><b>${esc(v)}</b><span>${esc(label)}</span><b>${esc(b.get(k)?.[1]??'')}</b></div>`).join('')}</div>`:'';
  }
  const rows=[...a].map(([k,[label,v]])=>[v,label,b.get(k)?.[1]??'']);
  return rows.length?table([abbr(teams[0].team),'',abbr(teams[1].team)],rows,'compare'):'';
}
function playerStats(d){
  let out='';
  for(const side of d.boxscore?.players||[]){
    for(const group of side.statistics||[]){
      const head=group.labels||group.names||[];
      const rows=(group.athletes||[]).filter(a=>!a.didNotPlay&&a.stats?.length).map(a=>[who(a),...a.stats]);
      const kind=group.text||group.name||group.type||'';
      if(rows.length)out+=section2(`${side.team?.displayName||''} ${kind}`.trim(),table(['Player',...head],rows));
    }
  }
  // soccer lists players under rosters instead
  if(!out)for(const side of d.rosters||[]){
    const players=(side.roster||[]).filter(p=>p.stats?.length&&(p.starter||p.subbedIn));
    const head=(players[0]?.stats||[]).map(s=>s.abbreviation||s.name);
    if(players.length)out+=section2(side.team?.displayName||'Players',table(['Player',...head],players.map(p=>[who(p),...head.map((h,i)=>p.stats[i]?.displayValue??'')])));
  }
  return out;
}
// each side's best players, away team first
function leaders(d){
  const order=(d.header?.competitions?.[0]?.competitors||[]).filter(c=>c.homeAway==='away').map(c=>c.team?.id);
  const teams=[...(d.leaders||[])].sort((a,b)=>order.includes(b.team?.id)-order.includes(a.team?.id));
  const cols=teams.map(t=>(t.leaders||[]).slice(0,3).map(cat=>{const top=cat.leaders?.[0];return top?`<div class="star-player"><small>${esc(abbr(t.team))} ${esc(cat.displayName||cat.name)}</small><b>${esc(who(top))}</b><span>${esc(top.displayValue)}</span></div>`:''}).join(''));
  return cols.some(Boolean)?`<div class="performers">${cols.map(c=>`<div>${c}</div>`).join('')}</div>`:'';
}
function hero(sides,live){
  return `<div class="hero">${sides.map(c=>{const logo=c.team?.logos?.[0]?.href||c.team?.logo;return `<div>${logo?`<img src="${esc(logo)}" alt="" onerror="this.remove()">`:''}<span class="hname">${esc(c.team?.displayName)}</span><span class="num">${live||c.winner!=null?esc(c.score??''):''}</span></div>`}).join('')}</div>`;
}
const playList=plays=>`<ul class="plays">${plays.map(p=>`<li>${esc(p.text||p.shortText||p.type?.text)}<small>${esc([abbr(p.team),p.period?.number?'Period '+p.period.number:'',p.clock?.displayValue,p.awayScore!=null?p.awayScore+' to '+p.homeScore:''].filter(Boolean).join(', '))}</small></li>`).join('')}</ul>`;
const allPlays=d=>d.scoringPlays?.length?d.scoringPlays:(d.keyEvents||[]).filter(e=>e.scoringPlay);
// the popup's pages, switched with the same sliding pills as the main filters
let pages=[];
function showPage(){
  const el=$('#dtabs');
  if(!pages.some(p=>p[0]===state.tab))state.tab=pages[0]?.[0];
  el.hidden=pages.length<2;
  chips(el,pages.map(([id,label])=>[id,label]),'tab');
  el.onclick=e=>{const b=e.target.closest('button');if(b){state.tab=b.dataset.v;showPage();$('#detail').scrollTop=0}};
  $('#dbody').querySelectorAll('[data-page]').forEach(p=>p.hidden=p.dataset.page!==state.tab);
}
async function loadDetail(){
  const g=openGame;if(!g)return;
  clearTimeout(openTimer);
  try{
    const r=await fetch(`/api/game?league=${g.league.id}&id=${encodeURIComponent(g.eventId)}`,{signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error('error '+r.status);
    const d=await r.json();
    if(openGame!==g)return; // closed or switched while loading
    const comp=d.header?.competitions?.[0];
    const sides=[...(comp?.competitors||[])].sort((a,b)=>(a.homeAway==='home')-(b.homeAway==='home'));
    if(sides.length===2){
      $('#dtitle').textContent=sides.map(c=>c.team?.displayName||'').join(' at ');
      $('#dsub').textContent=[g.league.label,comp.status?.type?.shortDetail,[...g.ch.tv,...g.ch.streaming].join(', ')].filter(Boolean).join(' | ');
    }
    const top=$('#detail').scrollTop;
    const plays=allPlays(d);
    const keys=teamStats(d,KEY_STATS[g.league.sport]||[]),all=teamStats(d);
    pages=[
      ['summary','Summary',(sides.length===2?hero(sides,g.live):'')+scoreByPeriod(d)+section2('Top performers',leaders(d))+section2('Latest scores',plays.length?playList(plays.slice(-3).reverse()):'')],
      ['team','Team stats',section2('Key stats',keys)+section2('All team stats',all)],
      ['players','Players',playerStats(d)],
      ['plays','Scoring plays',plays.length?playList([...plays].reverse()):'']
    ].filter(p=>p[2]);
    $('#dbody').innerHTML=pages.map(([id,,body])=>`<div data-page="${id}">${body}</div>`).join('')||'<p>No stats for this game yet. Check back once it starts.</p>';
    showPage();
    $('#detail').scrollTop=top;
  }catch(err){
    if(openGame!==g)return;
    if($('#dbody').dataset.ready!==g.id)$('#dbody').innerHTML=`<p>Couldn't load stats for this game (${esc(err.message)}). Trying again shortly.</p>`;
  }
  $('#dbody').dataset.ready=g.id;
  openTimer=setTimeout(loadDetail,30000);
}
function openDetail(id){
  const g=state.games.find(x=>x.id===id);if(!g?.eventId)return;
  openGame=g;
  state.tab='summary';pages=[];$('#dtabs').hidden=true;
  $('#dtitle').textContent=g.teams.map(t=>t.name).join(' at ');
  $('#dsub').textContent=g.league.label;
  $('#dbody').innerHTML='<p>Loading stats…</p>';delete $('#dbody').dataset.ready;
  $('#detail').showModal();$('#detail').scrollTop=0;
  loadDetail();
}
$('#dclose').onclick=()=>$('#detail').close();
$('#detail').onclose=()=>{openGame=null;clearTimeout(openTimer)};
$('#detail').onclick=e=>{if(e.target===$('#detail'))$('#detail').close()}; // click outside to close
document.querySelector('main').addEventListener('click',e=>{
  const open=e.target.closest('.open');
  const card=e.target.closest('.game');
  if(open)openDetail(open.dataset.open);
  else if(card&&!e.target.closest('button'))openDetail(card.dataset.id);
});
function renderFavList(){
  $('#favlist').innerHTML=Object.entries(state.favs).map(([k,v])=>`<button type="button" data-fav="${esc(k)}" aria-label="Remove ${esc(v.name)}">${esc(v.name)} (${esc(v.league)}) ✕</button>`).join('')||'<p class="none">Tap the star next to a team to add it here.</p>';
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-fav]');if(!b)return;
  const k=b.dataset.fav,inList=!!b.closest('#favlist');
  if(state.favs[k])delete state.favs[k];else state.favs[k]={name:b.dataset.name,league:b.dataset.league};
  store.set('favs',state.favs);render();
  if(!inList)document.querySelector(`main [data-fav="${CSS.escape(k)}"]`)?.focus({preventScroll:true});
});
renderFavList();
function renderSizes(){
  $('#sizes').innerHTML=[...new Set(LEAGUES.map(l=>l.sport))].map(sport=>`<section><h3>${sport}</h3>${LEAGUES.filter(l=>l.sport===sport).map(l=>`<fieldset><legend>${esc(l.label)}</legend><span class="name" aria-hidden="true">${esc(l.label)}</span><span class="choice">${[['small','Small'],['mid','Medium'],['big','Large']].map(([v,t])=>`<label><input type="radio" name="size-${l.id}" data-id="${l.id}" value="${v}" ${sizeOf(l)===v?'checked':''}><span>${t}</span></label>`).join('')}</span></fieldset>`).join('')}</section>`).join('');
  $('#reset').disabled=!LEAGUES.some(l=>sizeOf(l)!==l.size);
}
renderSizes();
$('#sizes').onchange=e=>{
  state.sizes[e.target.dataset.id]=e.target.value;store.set('sizes',state.sizes);
  $('#reset').disabled=!LEAGUES.some(l=>sizeOf(l)!==l.size);render();
};
$('#reset').onclick=()=>{state.sizes={};store.set('sizes',{});renderSizes();render()};
$('#q').oninput=e=>{state.q=e.target.value.trim().toLowerCase();render()};
$('#refresh').onclick=load;
$('#league').onchange=e=>{state.league=e.target.value;store.set('league',state.league);render()};
$('#allfinals').onclick=()=>{allFinals=!allFinals;render()};
// follows the computer's setting until you pick one
const icon=d=>`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SUN=icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
const MOON=icon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
function setTheme(t){
  document.documentElement.dataset.theme=t;
  $('#favicon').href=t==='dark'?'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%2260%22%20height%3D%2260%22%20rx%3D%2213%22%20fill%3D%22%23162743%22%20stroke%3D%22%23eef3fb%22%20stroke-width%3D%224%22/%3E%3Crect%20x%3D%2230%22%20y%3D%2211%22%20width%3D%2223%22%20height%3D%2213%22%20rx%3D%223%22%20fill%3D%22%23ffd23f%22/%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2217.5%22%20r%3D%226%22%20fill%3D%22%23c81e28%22/%3E%3Crect%20x%3D%2211%22%20y%3D%2231%22%20width%3D%2242%22%20height%3D%229%22%20rx%3D%223%22%20fill%3D%22%23eef3fb%22/%3E%3Crect%20x%3D%2211%22%20y%3D%2245%22%20width%3D%2230%22%20height%3D%229%22%20rx%3D%223%22%20fill%3D%22%236d93ff%22/%3E%3C/svg%3E':'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Crect%20x%3D%222%22%20y%3D%222%22%20width%3D%2260%22%20height%3D%2260%22%20rx%3D%2213%22%20fill%3D%22%23ffffff%22%20stroke%3D%22%2310233f%22%20stroke-width%3D%224%22/%3E%3Crect%20x%3D%2230%22%20y%3D%2211%22%20width%3D%2223%22%20height%3D%2213%22%20rx%3D%223%22%20fill%3D%22%23ffd23f%22/%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2217.5%22%20r%3D%226%22%20fill%3D%22%23c81e28%22/%3E%3Crect%20x%3D%2211%22%20y%3D%2231%22%20width%3D%2242%22%20height%3D%229%22%20rx%3D%223%22%20fill%3D%22%2310233f%22/%3E%3Crect%20x%3D%2211%22%20y%3D%2245%22%20width%3D%2230%22%20height%3D%229%22%20rx%3D%223%22%20fill%3D%22%231f4fd8%22/%3E%3C/svg%3E';
  const b=$('#theme'),label='Switch to '+(t==='dark'?'light':'dark')+' mode';
  b.innerHTML=t==='dark'?SUN:MOON;b.title=label;b.setAttribute('aria-label',label);
}
setTheme(store.get('theme',matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
$('#theme').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';store.set('theme',t);setTheme(t)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
setInterval(load,60000);
render();load();

// ---- installable app ----
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
// Chrome and Edge can install in one click; other browsers need a couple of manual steps
let installPrompt;
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
$('#install').hidden=installed; // already running as the app
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
addEventListener('appinstalled',()=>{$('#install').hidden=true});
function installSteps(){
  const ua=navigator.userAgent;
  if(/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))return ['Tap the Share button.','Choose Add to Home Screen.','Tap Add.'];
  if(/Android/.test(ua))return ["Open your browser's menu.",'Choose Install app or Add to Home screen.'];
  if(/Safari/.test(ua)&&!/Chrome|Chromium|Edg/.test(ua))return ['Open the File menu in Safari.','Choose Add to Dock.','Click Add.'];
  return ['Look for the install icon at the right of the address bar.',"If there isn't one, try this page in Chrome or Edge."];
}
$('#install').onclick=async()=>{
  if(installPrompt){await installPrompt.prompt();installPrompt=null;return}
  $('#steps').innerHTML=installSteps().map(t=>`<li>${t}</li>`).join('');
  $('#howto').showModal();
};
