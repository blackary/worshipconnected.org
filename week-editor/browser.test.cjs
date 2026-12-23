const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const root='_site';

const {posts}=JSON.parse(fs.readFileSync(root+'/admin-week/index.json'));
const sunday=posts.find(p=>p.slug==='lords-day-dec-27-2026');
assert(sunday);
async function run(browser,width) {
  const origin=width===390?'https://editor.test':'https://worshipconnected.org';
  const branch=width===390?'editor-staging-31':'master';
  const page=await browser.newPage({viewport:{width,height:900}});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const writes=[];
  const files=new Map(posts.map(p=>[p.source,p.base]));
  let newContent, treeCount=0;
  const newSha='a'.repeat(40);
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.hostname==='identity.netlify.com')return route.fulfill({contentType:'application/javascript',body:
      "window.netlifyIdentity={on(){},currentUser:()=>localStorage.signed?{email:'sample@example.org',jwt:async()=>'fake'}:null,open(){localStorage.signed='1';location.reload()}}"});
    if(url.origin!==origin) return route.abort();
    if(path.startsWith('/.netlify/git/')){
      assert.equal(req.headers().authorization,'Bearer fake');
      const endpoint=path.split('/github/git/')[1];
      const method=req.method();
      if(method==='GET'){
        if(endpoint==='refs/heads/'+branch)return route.fulfill({json:{ref:'refs/heads/'+branch,object:{sha:'head'}}});
        if(endpoint==='trees/head'){
          treeCount++;
          return route.fulfill({json:{sha:'base',tree:[...files].map(([path,sha])=>({path,sha,type:'blob'}))}});
        }
        if(endpoint==='blobs/'+newSha)return route.fulfill({json:{sha:newSha,encoding:'base64',content:Buffer.from(newContent).toString('base64')}});
      }
      const body=req.postDataJSON();
      writes.push(endpoint);
      if(endpoint==='trees'){
        assert.equal(body.tree[0].path,sunday.source);
        newContent=body.tree[0].content;
        return route.fulfill({json:{sha:'tree2'}});
      }
      if(endpoint==='commits')return route.fulfill({json:{sha:'commit2'}});
      if(endpoint==='refs/heads/'+branch&&method==='PATCH'){
        assert.equal(body.force,false);
        files.set(sunday.source,newSha);
        return route.fulfill({json:{}});
      }
      return route.abort();
    }
    const file=root+decodeURIComponent(path)+(path.endsWith('/')?'index.html':'');
    if(!fs.existsSync(file)) return route.fulfill({status:404,body:'missing'});
    return route.fulfill({path:file});
  });
  const $=s=>page.locator(s);
  const click=s=>$(s).click();
  const visible=s=>$(s).waitFor({state:'visible'});
  const findSunday=async()=>{
    await visible('#form');
    await $('#find').fill('lords-day-dec-27-2026');
    await click('#results button');
    await visible('#form');
    assert.equal(await $('#title').inputValue(),sunday.title);
    await $('#find').fill('');
  };
  await page.goto(origin+'/admin-week/');
  await findSunday();
  assert(await $('#commit').isDisabled());
  const original=await $('#body').inputValue();
  await click('#toggle');
  await visible('#reading');
  const layout=await $('#reading').evaluate(async el=>{
    const imgs=[...el.querySelectorAll('img')];
    await Promise.all(imgs.map(img=>img.decode()));
    const li=el.querySelector('ol>li');
    const range=document.createRange();
    range.selectNodeContents(li.querySelector('p')||li);
    return {count:imgs.length,raw:el.innerText.includes('<img'),overflow:document.documentElement.scrollWidth-innerWidth,
      offset:range.getBoundingClientRect().top-li.getBoundingClientRect().top,
      gap:el.querySelector('p').getBoundingClientRect().top-el.querySelector('h3').getBoundingClientRect().bottom,
      widths:imgs.map(i=>i.getBoundingClientRect().width)};
  });
  console.log(width,layout);
  assert.equal(layout.count,6);
  assert(layout.widths.every(w=>w===33));
  assert(!layout.raw && layout.overflow<=1 && layout.offset<10 && layout.gap<24);
  await page.screenshot({path:'week-'+width+'.png',fullPage:true});
  await click('#toggle');
  assert.equal(await $('#body').inputValue(),original);
  await $('#body').fill(original+'\n\n**Draft test**\n\n<script>invalid()</script><img src="bad" onerror="invalid()">');
  await click('#toggle');
  assert.equal(await $('#reading script,#reading [onerror]').count(),0);
  await click('#toggle');
  await $('#body').fill(original+'\n\n**Draft test**');
  await click('#form button.primary');
  await page.reload();
  await findSunday();
  assert((await $('#body').inputValue()).includes('Draft test'));
  await click('#prepare');
  await visible('#form');
  assert.equal(await $('#days button').count(),8);
  await click('#login');
  await page.waitForFunction(()=>!document.querySelector('#workspace').inert && !document.querySelector('#commit').disabled && !document.querySelector('#form').hidden);
  await findSunday();
  page.on('dialog',dialog=>dialog.accept());
  await click('#commit');
  await page.waitForFunction(()=>document.querySelector('#receipt').textContent.includes('commit2'));
  assert.deepEqual(writes,['trees','commits','refs/heads/'+branch]);
  assert(newContent.includes('Draft test') && newContent.includes(sunday.weekly_post));
  assert(treeCount>=3);
  await $('#description').fill('Conflict test');
  files.set(sunday.source,'b'.repeat(40));
  await click('#commit');
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('changed since'));
  assert.equal(writes.length,3);
  assert.deepEqual(errors,[]);
  await page.close();
}
(async()=>{
 const browser=await chromium.launch();
 try{for(const width of [390,1280]) await run(browser,width);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
