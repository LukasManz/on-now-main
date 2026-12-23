// Runs the site on your own computer: npm run dev
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import scoreboard from '../api/scoreboard.js';
import game from '../api/game.js';

const routes={'/api/scoreboard':scoreboard,'/api/game':game};
const files={'/':['index.html','text/html'],'/terms.html':['terms.html','text/html'],'/privacy.html':['privacy.html','text/html'],'/accessibility.html':['accessibility.html','text/html'],'/contact.html':['contact.html','text/html'],'/app.js':['app.js','text/javascript'],'/leagues.js':['leagues.js','text/javascript'],'/styles.css':['styles.css','text/css']};

createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(routes[url.pathname]){
    req.query=Object.fromEntries(url.searchParams);
    res.status=code=>(res.statusCode=code,res);
    res.json=body=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body))};
    return routes[url.pathname](req,res);
  }
  const file=files[url.pathname];
  if(!file){res.statusCode=404;return res.end('Not found')}
  res.setHeader('Content-Type',file[1]);
  res.end(await readFile(new URL('../public/'+file[0],import.meta.url)));
}).listen(3000,()=>console.log('Open http://localhost:3000'));
