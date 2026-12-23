// Turns ESPN responses into one simple game format. No network code, so it is easy to test.
const EVENT_SPORTS=['Golf','Tennis','Racing','Fighting'];
const STREAMERS=/(\+|peacock|prime|netflix|apple|paramount\+|youtube|flo|b1g\+|sec network\+|accnx|max$|^mlb\.tv|nba league pass|wnba league pass|victory\+)/i;
// ESPN's days run on US Eastern time
export const ymd=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d).replace(/-/g,'');

export function channels(comp){
  const all=new Set();
  (comp?.geoBroadcasts||[]).forEach(b=>{if(b.media?.shortName&&!/radio/i.test(b.type?.shortName||''))all.add(b.media.shortName)});
  (comp?.broadcasts||[]).forEach(b=>(b.names||[b.media?.shortName]).forEach(n=>n&&all.add(n)));
  if(!all.size&&comp?.broadcast)all.add(comp.broadcast);
  const list=[...all];
  return {tv:list.filter(n=>!STREAMERS.test(n)),streaming:list.filter(n=>STREAMERS.test(n))};
}
function side(c){
  const t=c.team||c.athlete||{};
  const color=/^[0-9a-f]{6}$/i.test(t.color||'')?'#'+t.color:null;
  const rank=c.curatedRank?.current;
  return {winner:c.winner===true,id:t.id,name:t.shortDisplayName||t.displayName||c.roster?.displayName||'TBD',logo:t.logo,color,score:c.score??'',rank:rank&&rank<=25?rank:null,away:c.homeAway==='away'};
}
// "close" = late in the game and within reach. Edit these numbers to taste.
export function isClose(league,status,teams){
  if(teams.length!==2||teams.some(t=>t.score===''||isNaN(t.score)))return false;
  const gap=Math.abs(teams[0].score-teams[1].score),period=status?.period||0,clock=status?.clock;
  const lastFive=typeof clock==='number'&&clock<=300;
  switch(league.sport){
    case 'Football': return period>=4&&gap<=8;                                   // 4th quarter or OT, one score
    case 'Basketball': return period>=(league.id==='ncaam'?2:4)&&lastFive&&gap<=5; // last 5 minutes or OT
    case 'Hockey': return period>=3&&gap<=1;
    case 'Soccer': return period>=2&&clock>=4500&&gap<=1;                        // 75th minute on
    case 'Baseball': return period>=7&&gap<=2;                                   // 7th inning on
    case 'Softball': return period>=5&&gap<=2;
    case 'Volleyball': return period>=5;                                         // deciding set
    default: return false;
  }
}
export function parse(league,data){
  const out=[];
  for(const ev of data.events||[]){
    let comps=ev.competitions||(ev.groupings||[]).flatMap(g=>g.competitions||[]);
    if(EVENT_SPORTS.includes(league.sport)){
      const st=c=>c.status?.type||ev.status?.type||{};
      const live=comps.filter(c=>st(c).state==='in'&&!/complete|suspend|delay/i.test(st(c).description||''));
      const upcoming=comps.filter(c=>st(c).state==='pre').sort((a,b)=>new Date(a.date)-new Date(b.date));
      const c=live[0]||upcoming[0];
      if(!c)continue;
      let ch=channels(c);
      if(!ch.tv.length&&!ch.streaming.length)ch=channels(ev.competitions?.[0]||ev);
      out.push({leagueId:league.id,id:league.id+ev.id,title:ev.shortName||ev.name,live:!!live.length,start:new Date(c.date||ev.date),
        clock:live.length?(league.sport==='Tennis'?live.length+(live.length>1?' matches':' match')+' in progress':st(c).shortDetail||'In progress'):'',ch,teams:[]});
    }else{
      for(const c of comps){
        const s=c.status?.type||ev.status?.type||{};
        if(/postponed|cancel/i.test(s.description||''))continue;
        const teams=(c.competitors||[]).map(side);
        if(league.sport!=='Soccer')teams.sort((a,b)=>b.away-a.away);
        out.push({leagueId:league.id,id:league.id+c.id,eventId:ev.id,title:'',live:s.state==='in',final:s.state==='post',close:s.state==='in'&&isClose(league,c.status||ev.status,teams),start:new Date(c.date||ev.date),clock:s.shortDetail||'',ch:channels(c),teams});
      }
    }
  }
  return out;
}


// ask for one day at a time: ESPN rejects date ranges
export const daysToFetch=now=>[...new Set([-18,-6,0,6].map(h=>ymd(new Date(now+h*36e5))))];

// only send the browser what the page can show
export function relevant(g,now){
  if(g.live)return true;
  const start=new Date(g.start).getTime();
  return g.final?start>now-18*36e5:start>now-18e5&&start<now+216e5;
}

// the same game can come back for more than one day; a live copy wins
export const dedupe=games=>[...new Map([...games].sort((a,b)=>a.live-b.live).map(g=>[g.id,g])).values()];
