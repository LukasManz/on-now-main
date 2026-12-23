import {test} from 'node:test';
import assert from 'node:assert/strict';
import game from '../api/game.js';

const calls=[];
let fakeJson;
globalThis.fetch=async(path)=>{
  calls.push(path);
  return {ok:true,json:async()=>fakeJson};
};

function makeRes(){
  let code=200,body='';
  return {
    get statusCode(){return code;},
    setHeader(){},
    status(c){code=c;return this;},
    json(b){body=JSON.stringify(b);},
    get body(){return body;}
  };
}

test('game: unknown league returns 400 without calling ESPN',async()=>{
  calls.length=0;
  const res=makeRes();
  await game({query:{league:'nope',id:'123'}},res);
  assert.equal(res.statusCode,400);
  assert.equal(calls.length,0);
});

test('game: non-numeric id returns 400',async()=>{
  calls.length=0;
  const res=makeRes();
  await game({query:{league:'nba',id:'abc'}},res);
  assert.equal(res.statusCode,400);
  assert.equal(calls.length,0);
});

test('game: id longer than 20 digits returns 400',async()=>{
  const res=makeRes();
  await game({query:{league:'nba',id:'123456789012345678901'}},res);
  assert.equal(res.statusCode,400);
});

test('game: fetches ESPN summary and returns only kept fields',async()=>{
  calls.length=0;
  fakeJson={header:{},boxscore:{},leaders:{},scoringPlays:[],keyEvents:[],rosters:[],ignored:true};
  const res=makeRes();
  await game({query:{league:'nba',id:'123'}},res);
  assert.equal(res.statusCode,200);
  assert.equal(calls[0],'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=123');
  const body=JSON.parse(res.body);
  assert.deepEqual(Object.keys(body).sort(),['boxscore','header','keyEvents','leaders','rosters','scoringPlays']);
});
