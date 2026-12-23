import {test} from 'node:test';
import assert from 'node:assert/strict';
import scoreboard from '../api/scoreboard.js';

globalThis.fetch=async()=>({ok:true,json:async()=>({events:[]})});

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

test('scoreboard: returns 200 with games and failed arrays',async()=>{
  const res=makeRes();
  await scoreboard({},res);
  assert.equal(res.statusCode,200);
  const body=JSON.parse(res.body);
  assert.equal(Array.isArray(body.games),true);
  assert.equal(Array.isArray(body.failed),true);
  assert.equal(typeof body.updated,'number');
});

test('scoreboard: ESPN down returns 502',async()=>{
  globalThis.fetch=async()=>{throw new Error('down');};
  const res=makeRes();
  await scoreboard({},res);
  assert.equal(res.statusCode,502);
});
