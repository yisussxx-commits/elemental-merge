import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png'};
const base='/home/claude/elemental-merge/www';
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(base,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>srv.listen(0,r));
const url=`http://localhost:${srv.address().port}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for(const [name,w,h,land] of [['P360',360,640,false],['L844',844,390,true]]){
  const page=await b.newPage(); await page.setViewport({width:w,height:h});
  await page.goto(url); await page.waitForFunction('window.__app',{timeout:8000}).catch(()=>{}); await sleep(800);
  await page.evaluate(async(land)=>{const ST=await import('/js/game/state.js');const S=ST.S;for(let i=1;i<=10;i++)S.cleared.easy[i]=true;S.gold=5000;S.gems=1500;S.settings.orient=land?'landscape':'portrait';ST.persist();document.querySelector('#modal').innerHTML='';window.__app.applyOrientation(true);},land);
  await sleep(300);
  const shot=async n=>page.screenshot({path:`/home/claude/elemental-merge/build/shots/b_${name}_${n}.png`});
  await page.evaluate(()=>{window.__app.home.hide();window.__app.battle.start({mode:'stage',stageNo:11,diff:'medium'});}); await sleep(1500);
  await page.evaluate(()=>{window.__app.battle.run.xu=400;});
  for(const el of ['fire','fire','water','earth','wind','lightning']){await page.evaluate(e=>window.__app.battle.buy(e),el);await sleep(60);}
  await shot('prep');
  await page.evaluate(()=>window.__app.battle.startFight()); await sleep(3500); await shot('fight');
  await page.evaluate(()=>window.__app.battle.pauseMenu&&window.__app.battle.pauseMenu()); await sleep(300); await shot('pause');
  await page.evaluate(()=>{document.querySelector('#modal').innerHTML='';window.__app.backHome&&window.__app.backHome();}); await sleep(600);
  await page.evaluate(()=>{window.__app.home.show('campaign');}); await sleep(300);
  await page.evaluate(()=>{const b=document.querySelector('.home-body');b.scrollTop=2000;}); await sleep(300); await shot('campaign_bottom');
  await page.close();
}
await b.close();srv.close();
