// Cold local loads against the repository's JSON preview. No external traffic.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { chromium } = require('playwright-core');
const path = require('node:path');

Object.assign(process.env, {
  APP_ENV:'test', APP_PREVIEW_MODE:'true', VERCEL:'0', RENDER:'',
  SUPABASE_URL:'', SUPABASE_SECRET_KEY:'', APP_SESSION_STORE:'file',
  APP_PREVIEW_DATA_DIR:path.resolve(__dirname,'../data'),
});

(async () => {
  const { handle } = await import('../src/app.ts');
  const server = createServer(handle);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.UI_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    for (const width of [1440,375]) {
      for (const route of ['/','/Students.php','/About.php']) {
        const samples=[];
        for (let n=0;n<3;n++) {
          const page=await browser.newPage({viewport:{width,height:900}});
          const errors=[];
          page.on('pageerror',err=>errors.push(err.message));
          await page.route('**/*',r=>{
            const url = r.request().url();
            if (!url.startsWith(base+'/')) return r.abort();
            // Isolate the weight of the two original CSS backgrounds on identical pages.
            if (process.env.COMPARE_ORIGINAL_PNG==='1' && /\/(student-support-hero-bg|scholarship-support-background)\.webp\?v=1$/.test(url)) {
              return r.continue({url:url.replace('.webp?v=1','.png')});
            }
            return r.continue();
          });
          await page.addInitScript(()=>{
            window.stats={lcp:0,cls:0};
            let start=-Infinity, previous=-Infinity, score=0;
            new PerformanceObserver(list=>{
              for(const item of list.getEntries()) window.stats.lcp=Math.round(item.startTime);
            }).observe({type:'largest-contentful-paint',buffered:true});
            new PerformanceObserver(list=>{
              for(const item of list.getEntries()) {
                if(item.hadRecentInput) continue;
                if(item.startTime-previous>=1000 || item.startTime-start>=5000) {
                  score=0;
                  start=item.startTime;
                }
                previous=item.startTime;
                score+=item.value;
                window.stats.cls=Math.max(window.stats.cls,score);
              }
            }).observe({type:'layout-shift',buffered:true});
          });
          const res=await page.goto(base+route,{waitUntil:'networkidle'});
          assert.equal(res.status(),200);
          // Chrome may deliver paint entries after network idle on a busy machine.
          await page.waitForFunction(() => window.stats.lcp > 0, null, {timeout:10000});
          const stats=await page.evaluate(async ()=>{
            await document.fonts.ready;
            return {...window.stats,overflow:document.documentElement.scrollWidth>innerWidth,
              bytes:performance.getEntriesByType('resource').reduce((sum,r)=>sum+r.encodedBodySize,0)};
          });
          assert.deepEqual(errors,[]);
          assert(!stats.overflow);
          assert(stats.lcp>0);
          samples.push(stats);
          await page.close();
        }
        const median=key=>samples.map(row=>row[key]).sort((a,b)=>a-b)[1];
        console.log(JSON.stringify({width,route,lcpMs:median('lcp'),cls:+median('cls').toFixed(4),resourceBytes:median('bytes')}));
      }
    }
  } finally { await browser?.close(); server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
