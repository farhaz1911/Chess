const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const APP = 'file:///' + path.resolve('index.html').replace(/\\/g, '/');
const PORT = 8765;
const GLYPH = { '\u2654':'K','\u2655':'Q','\u2656':'R','\u2657':'B','\u2658':'N','\u2659':'P', '\u265A':'k','\u265B':'q','\u265C':'r','\u265D':'b','\u265E':'n','\u265F':'p' };
let browser, page;
async function start(){
  browser = await chromium.launch({ headless: false });
  page = await browser.newPage();
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
}
function parseSq(name){ const c='abcdefgh'.indexOf(name[0]); const r=8-parseInt(name[1]); return [r,c]; }
async function getState(){
  const data = await page.evaluate((glyph)=>{
    const squares=[];
    document.querySelectorAll('.sq').forEach(el=>{
      const r=+el.dataset.r, c=+el.dataset.c;
      const pe=el.querySelector('.piece'); let piece=null, color=null;
      if(pe){ piece=glyph[pe.textContent]||pe.textContent; color=pe.classList.contains('white')?'w':'b'; }
      squares.push({r,c,name:'abcdefgh'[c]+(8-r),piece,color});
    });
    const status=document.getElementById('status').textContent;
    return {squares,status,turn:/Black to move/.test(status)?'b':'w',over:/wins|Draw/.test(status)};
  }, GLYPH);
  data.screenshot = (await page.screenshot()).toString('base64');
  return data;
}
function asciiBoard(squares){
  const grid=Array.from({length:8},()=>Array(8).fill('.'));
  for(const s of squares) if(s.piece) grid[s.r][s.c]=s.piece;
  let out='    a   b   c   d   e   f   g   h\n  +---+---+---+---+---+---+---+---+\n';
  for(let r=0;r<8;r++){
    out+=(8-r)+' |';
    for(let c=0;c<8;c++){ const p=grid[r][c]; out+=' '+(p&&p===p.toUpperCase()?p:p)+' |'; }
    out+=' '+(8-r)+'\n  +---+---+---+---+---+---+---+---+\n';
  }
  out+='    a   b   c   d   e   f   g   h\n';
  return out;
}
async function clickSq(r,c){ await page.click(`[data-r="${r}"][data-c="${c}"]`); await page.waitForTimeout(120); }
async function applyMove(from,to,promo){
  const [fr,fc]=parseSq(from), [tr,tc]=parseSq(to);
  await clickSq(fr,fc); await clickSq(tr,tc);
  if(promo){
    await page.waitForTimeout(300);
    const lab={q:'Q',r:'R',b:'B',n:'N'}[promo]||'Q';
    await page.evaluate((L)=>{
      const G={'\u2654':'K','\u2655':'Q','\u2656':'R','\u2657':'B','\u2658':'N','\u2659':'P'};
      const el=Array.from(document.querySelectorAll('.promo .choices .piece')).find(e=>{const g=G[e.textContent]||e.textContent;return g===L;});
      if(el){el.click();return true;}return false;
    },lab);
    await page.waitForTimeout(200);
  }
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*'); res.setHeader('Content-Type','application/json');
  if(req.url==='/state'&&req.method==='GET'){
    const s=await getState();
    res.end(JSON.stringify({ok:true,board:asciiBoard(s.squares),status:s.status,turn:s.turn,over:s.over,screenshot:s.screenshot}));
  } else if(req.url==='/move'&&req.method==='POST'){
    let body=''; req.on('data',c=>body+=c); req.on('end',async()=>{
      try{ const {from,to,promo}=JSON.parse(body); await applyMove(from,to,promo); const s=await getState(); res.end(JSON.stringify({ok:true,board:asciiBoard(s.squares),status:s.status,turn:s.turn,over:s.over,screenshot:s.screenshot})); }
      catch(e){ res.statusCode=500; res.end(JSON.stringify({ok:false,error:String(e)})); }
    });
  } else { res.statusCode=404; res.end(JSON.stringify({ok:false})); }
});
start().then(()=>server.listen(PORT,()=>console.log('chess server http://localhost:'+PORT))).catch(e=>{console.error(e);process.exit(1);});
