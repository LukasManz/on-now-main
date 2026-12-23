// The one place that talks to ESPN
const BASE='https://site.api.espn.com/apis/site/v2/sports/';

export async function espn(path){
  const r=await fetch(BASE+path,{signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Error(`ESPN ${r.status} for ${path}`);
  return r.json();
}
