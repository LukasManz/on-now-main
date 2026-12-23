// GET /api/game?league=nba&id=123: stats for one game
import {leagueById} from '../public/leagues.js';
import {espn} from '../lib/espn.js';

// the only parts of ESPN's (large) response that the page reads
const KEEP=['header','boxscore','leaders','scoringPlays','keyEvents','rosters'];

export default async function handler(req,res){
  const league=leagueById.get(req.query.league),id=String(req.query.id||'');
  // accept only known leagues and numeric ids, so this can't be used to fetch other addresses
  if(!league||!/^\d{1,20}$/.test(id))return res.status(400).json({error:'Unknown league or game id'});
  try{
    const data=await espn(`${league.path}/summary?event=${id}`);
    res.setHeader('Cache-Control','public, s-maxage=20, stale-while-revalidate=40');
    res.status(200).json(Object.fromEntries(KEEP.filter(k=>data[k]).map(k=>[k,data[k]])));
  }catch(err){
    console.error(err);
    res.setHeader('Cache-Control','no-store');
    res.status(502).json({error:'Stats unavailable'});
  }
}
