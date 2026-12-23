import {test} from 'node:test';
import assert from 'node:assert/strict';
import {channels,isClose,parse,relevant,dedupe,daysToFetch} from '../lib/parse.js';
import {leagueById} from '../public/leagues.js';

const teams=(a,b)=>[{score:String(a)},{score:String(b)}];

test('splits TV channels from streaming services',()=>{
  assert.deepEqual(channels({broadcasts:[{names:['ESPN','ESPN+']}]}),{tv:['ESPN'],streaming:['ESPN+']});
});

test('NFL: one-score game in the 4th quarter is close',()=>{
  const nfl=leagueById.get('nfl');
  assert.equal(isClose(nfl,{period:4},teams(21,19)),true);
  assert.equal(isClose(nfl,{period:2},teams(21,19)),false);
  assert.equal(isClose(nfl,{period:4},teams(30,10)),false);
});

test('NBA: only the last five minutes count',()=>{
  const nba=leagueById.get('nba');
  assert.equal(isClose(nba,{period:4,clock:240},teams(100,98)),true);
  assert.equal(isClose(nba,{period:4,clock:600},teams(100,98)),false);
});

test('parses a team game',()=>{
  const event={id:'1',date:'2026-01-01T00:00Z',competitions:[{id:'1',status:{type:{state:'post'}},
    competitors:[{homeAway:'home',score:'1',team:{id:'a',displayName:'Home'}},{homeAway:'away',score:'2',winner:true,team:{id:'b',displayName:'Away'}}]}]};
  const [game]=parse(leagueById.get('nhl'),{events:[event]});
  assert.equal(game.final,true);
  assert.deepEqual(game.teams.map(t=>t.name),['Away','Home']);
});

test('drops games outside the page\'s time window',()=>{
  const now=Date.parse('2026-01-02T00:00Z'),hours=h=>new Date(now+h*36e5);
  assert.equal(relevant({final:true,start:hours(-3)},now),true);
  assert.equal(relevant({final:true,start:hours(-30)},now),false);
  assert.equal(relevant({start:hours(12)},now),false);
});

test('keeps the live copy of a duplicated game',()=>{
  assert.deepEqual(dedupe([{id:'x',live:true},{id:'x',live:false}]),[{id:'x',live:true}]);
});

test('uses US Eastern dates',()=>{
  // 03:00 UTC on Jan 2 is still the evening of Jan 1 in New York
  assert.ok(daysToFetch(Date.parse('2026-01-02T03:00Z')).includes('20260101'));
});

test('parses a soccer game',()=>{
  const event={id:'1',date:'2026-01-01T00:00Z',competitions:[{id:'1',status:{type:{state:'post'}},
    competitors:[{homeAway:'home',score:'1',team:{id:'a',displayName:'Home'}},{homeAway:'away',score:'1',team:{id:'b',displayName:'Away'}}]}]};
  const [game]=parse(leagueById.get('epl'),{events:[event]});
  assert.equal(game.final,true);
  assert.deepEqual(game.teams.map(t=>t.name),['Home','Away']);
});

test('parses an upcoming tennis match',()=>{
  const event={id:'1',date:'2026-01-01T00:00Z',shortName:'A v B',competitions:[{id:'1',status:{type:{state:'pre'}},date:'2026-01-02T00:00Z'}]};
  const [game]=parse(leagueById.get('atp'),{events:[event]});
  assert.equal(game.live,false);
  assert.equal(game.title,'A v B');
  assert.deepEqual(game.teams,[]);
});
