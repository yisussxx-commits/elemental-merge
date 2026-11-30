import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png'};
const base='/home/claude/elemental-merge/www';
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(base,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>srv.listen(0,r));
const url=`http://localhost:${srv.address().port}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for(const [name,w,h] of [['L844',844,390]]){
  const page=await b.newPage(); await page.setViewport({width:w,height:h});
  await page.goto(url); await page.waitForFunction('window.__app',{timeout:8000}).catch(()=>{}); await sleep(800);
  await page.evaluate(async()=>{const ST=await import('/js/game/state.js');const S=ST.S;for(let i=1;i<=10;i++)S.cleared.easy[i]=true;S.gold=5000;S.gems=1500;S.piggy=340;ST.persist();document.querySelectorAll('#modal *').length&&(document.querySelector('#modal').innerHTML='');});
  await page.evaluate(()=>{import('/js/game/state.js').then(ST=>{ST.S.settings.orient='landscape';window.__app.applyOrientation(true);});}); await sleep(400);
  const tabs=['campaign','upgrade','codex','missions','shop'];
  const res={};
  for(const t of tabs){
    await page.evaluate(t=>window.__app.home.show(t),t); await sleep(400);
    res[t]=await page.evaluate(()=>{
      const small={},tiny=[];
      const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&e.offsetParent!==null};
      for(const e of document.querySelectorAll('body *')){
        if(!vis(e))continue;
        const hasText=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
        if(hasText){const fs=parseFloat(getComputedStyle(e).fontSize);if(fs<13){const k=fs.toFixed(0)+'px';small[k]=small[k]||[];if(small[k].length<4)small[k].push(e.textContent.trim().slice(0,30));}}
        if(e.tagName==='BUTTON'||e.onclick){const r=e.getBoundingClientRect();if(r.height<36||r.width<36){if(tiny.length<6)tiny.push(`${e.textContent.trim().slice(0,16)||e.className} ${Math.round(r.width)}x${Math.round(r.height)}`);}}
      }
      const over=document.documentElement.scrollWidth>innerWidth;
      return {small,tiny,over};
    });
    await page.screenshot({path:`/home/claude/elemental-merge/build/shots/l_${name}_${t}.png`});
  }
  console.log('##',name); for(const t of tabs)console.log(t,JSON.stringify(res[t]));
  await page.close();
}
await b.close();srv.close();
