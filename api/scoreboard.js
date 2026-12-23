// GET /api/scoreboard: every league, fetched here once and cached for all visitors
import {LEAGUES} from '../public/leagues.js';
import {parse,daysToFetch,relevant,dedupe} from '../lib/parse.js';
import {espn} from '../lib/espn.js';

async function leagueGames(league,days){
  const settled=await Promise.allSettled(days.map(async day=>{
    const query=`dates=${day}&limit=400${league.query?'&'+league.query:''}`;
    return parse(league,await espn(`${league.path}/scoreboard?${query}`));
  }));
  const byDay=settled.filter(r=>r.status==='fulfilled').map(r=>r.value);
  if(byDay.length===0)throw new Error(`${league.id}: all dates failed`);
  return dedupe(byDay.flat());
}

export default async function handler(req,res){
  const now=Date.now(),days=daysToFetch(now);
  // one league failing shouldn't take down the rest
  const results=await Promise.allSettled(LEAGUES.map(l=>leagueGames(l,days)));
  const failed=LEAGUES.filter((l,i)=>results[i].status==='rejected').map(l=>l.id);
  if(failed.length===LEAGUES.length){
    console.error('All leagues failed:',results[0].reason);
    res.setHeader('Cache-Control','no-store');
    return res.status(502).json({error:'Score feed unavailable'});
  }
  const games=results.flatMap(r=>r.value||[]).filter(g=>relevant(g,now));
  // Vercel's network serves this copy for 30 seconds, then refreshes it in the background
  res.setHeader('Cache-Control','public, s-maxage=30, stale-while-revalidate=60');
  res.status(200).json({games,failed,updated:now});
}
