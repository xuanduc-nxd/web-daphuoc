const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.UI_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    for (const width of [1440,375]) {
      const page = await browser.newPage({viewport:{width,height:850}});
      const settings = width===375;
      const name = settings ? 'settings.php' : 'post-edit.php';
      const origin = 'http://127.0.0.1:8798';
      let signed = 0, sent = 0, saved;
      await page.route('**/*', async route => {
        const req = route.request();
        const pathname = new URL(req.url()).pathname;
        if (pathname==='/admin/admin.js') return route.fulfill({path:'public/admin/admin.js',contentType:'text/javascript'});
        if (pathname==='/admin/upload.php') {
          const body = new URLSearchParams(req.postData());
          assert.equal(body.get('token'),'csrf');
          assert.equal(body.get('page'),name);
          assert.equal(body.get('action'),'sign');
          const id = 'asset'+(++signed);
          return route.fulfill({json:{endpoint:origin+'/fake-cloud/'+id,params:{public_id:id},ticket:'ticket-'+id}});
        }
        if (pathname.startsWith('/fake-cloud/')) {
          sent += req.postDataBuffer().length;
          return route.fulfill({json:{public_id:pathname.split('/').pop()}});
        }
        if (req.method()==='POST') {
          saved = req.postDataBuffer();
          return route.fulfill({contentType:'text/html',body:'<div class="flash error">Retry</div>'});
        }
        return route.fulfill({contentType:'text/html',body:`<script src="admin.js" data-direct-upload defer></script>
          <form method="post" data-editor ${settings?'data-settings-form':''} enctype="multipart/form-data">
          <input name="token" type="hidden" value="csrf"><input type="file" multiple name="gallery[]">
          <button type="submit">Save</button></form>`});
      });
      await page.goto(origin+'/admin/'+name);
      const png = fs.readFileSync('tests/fixtures/upload.png');
      const large = Buffer.alloc(10*1024*1024);
      png.copy(large);
      await page.locator('input[type=file]').setInputFiles([large,png].map((buffer,i)=>({buffer,name:i+'.png',mimeType:'image/png'})));
      await page.locator('button').click();
      await page.locator('.flash.error').waitFor({timeout:15000});
      assert.equal(signed,2);
      assert(sent>large.length);
      assert(saved && saved.length<4096);
      assert(!saved.toString().includes('filename='));
      assert.match(saved.toString(),/gallery\[\]:ticket-asset1[\s\S]*gallery\[\]:ticket-asset2/);
      if (settings) assert.equal(await page.locator('input[type=file]').evaluate(input=>input.files.length),2);
      await page.close();
      console.log('Direct upload browser mock passed at '+width+'px. Final POST bytes: '+saved.length);
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
