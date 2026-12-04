import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const sample='foundations-of-faith';
const restricted='called-to-serve';
const documentUrl=(slug:string)=>'/api/documents/'+slug;
async function demoSignIn(page:Page,role:'Student'|'Teacher'|'Administrator'){
  await page.goto('/login');
  await page.getByRole('button',{name:role,exact:true}).click();
  await expect(page).toHaveURL(role==='Administrator'?/\/admin$/:role==='Teacher'?/\/teacher$/:/\/dashboard$/);
}

test('home and catalog work on desktop, tablet and mobile in English and Khmer',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('heading',{name:/Grow in God's Word/})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Featured Books'})).toBeVisible();
  const heroBooks=page.locator('.hero-art').getByRole('link');
  const recentBooks=page.locator('main > .content-section').last().locator('.book-info h3 a');
  await expect(heroBooks).toHaveCount(4);
  const destinations=(links:HTMLAnchorElement[])=>links.map(link=>link.getAttribute('href'));
  expect(await heroBooks.evaluateAll(destinations)).toEqual(await recentBooks.evaluateAll(destinations));
  await page.getByRole('button',{name:/Language/}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','km');
  const khmerHeading=page.getByRole('heading',{name:/លូតលាស់ក្នុងព្រះបន្ទូល/});
  await expect(khmerHeading).toBeVisible();
  await expect(khmerHeading).toHaveCSS('font-family',/^['"]?Krasar['"]?,/);
  await expect.poll(()=>page.evaluate(async()=>{
    await document.fonts.ready;
    return [...document.fonts].some(face=>/Krasar|Noto Serif Khmer/.test(face.family)&&face.status==='loaded');
  })).toBe(true);
  await page.setViewportSize({width:390,height:844});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:/ភាសា/}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:950});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const coversFit=await heroBooks.evaluateAll(links=>links.every(link=>{
      const {left,right}=link.getBoundingClientRect();
      return left>=0&&right<=innerWidth;
    }));
    expect(coversFit).toBe(true);
  }
  await page.getByRole('link',{name:'Explore Library',exact:true}).first().click();
  await page.getByRole('textbox',{name:'Search by title or author'}).fill('Foundations');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.getByText('1 books')).toBeVisible();
  await expect(page.getByRole('link',{name:'Foundations of Faith'})).toBeVisible();
  await page.goto('/library?category=old-testament');
  await expect(page.getByRole('link',{name:'Journey Through the Old Testament'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Foundations of Faith'})).toHaveCount(0);
  await page.getByRole('link',{name:'List view'}).click();
  await expect(page.locator('.book-list')).toBeVisible();
  await page.getByRole('button',{name:'Toggle color theme'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
});

test('anonymous access is denied and a student can read, mark, save, and resume',async({page,request,browser,baseURL})=>{
  expect((await request.get(documentUrl(sample))).status()).toBe(401);
  expect((await request.post('/api/reading',{data:{kind:'progress',book:'20000000-0000-4000-8000-000000000001',page:2}})).status()).toBe(403);
  await demoSignIn(page,'Student');
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/dashboard$/);
  expect((await page.request.post('/api/admin/books',{headers:{Origin:baseURL!},data:{}})).status()).toBe(403);
  expect((await page.request.get(documentUrl(restricted))).status()).toBe(403);
  const range=await page.request.get(documentUrl(sample),{headers:{Range:'bytes=0-31'}});
  expect(range.status()).toBe(206);
  expect(range.headers()['cache-control']).toContain('no-store');
  expect((await range.body()).subarray(0,5).toString()).toBe('%PDF-');
  expect((await page.request.get(documentUrl(sample)+'?download=1')).status()).toBe(403);
  await page.goto('/books/'+sample);
  await page.getByRole('button',{name:'Add to My Library'}).click();
  await expect(page.getByRole('button',{name:'Remove from My Library'})).toBeVisible();
  await page.getByRole('link',{name:/Read Now|Continue Reading/}).first().click();
  await expect(page.getByRole('img',{name:'Page 1 of 4'})).toBeVisible();
  await expect.poll(()=>page.locator('.pdf-paper canvas').evaluate((node:HTMLCanvasElement)=>node.getContext('2d')?.getImageData(5,5,1,1).data[3])).toBe(255);
  const progress=page.waitForResponse(r=>r.url().includes('/api/reading')&&r.request().postData()?.includes('"page":2')===true&&r.request().postData()?.includes('"kind":"progress"')===true&&r.ok());
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByRole('img',{name:'Page 2 of 4'})).toBeVisible();
  await progress;
  await page.getByRole('button',{name:'Bookmark this page'}).click();
  await expect(page.getByRole('button',{name:'Remove bookmark'})).toBeVisible();
  await page.getByRole('button',{name:'Table of contents'}).click();
  await expect(page.getByRole('button',{name:'Learn in community'})).toBeVisible();
  await page.getByRole('button',{name:'Find in document'}).click();
  await page.getByRole('textbox',{name:'Find in document'}).fill('listen closely');
  await page.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.getByRole('button',{name:'Page 3 of 4'})).toBeVisible();
  await page.goto('/read/'+sample);
  await expect(page.getByRole('img',{name:'Page 2 of 4'})).toBeVisible();
  await page.goto('/dashboard/library');
  await expect(page.getByRole('heading',{name:'Favorite Books'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Bookmarks'})).toBeVisible();
  const otherContext=await browser.newContext({baseURL});
  try{
    const otherDevice=await otherContext.newPage();
    await demoSignIn(otherDevice,'Student');
    await otherDevice.goto('/read/'+sample);
    await expect(otherDevice.getByRole('img',{name:'Page 2 of 4'})).toBeVisible();
  }finally{await otherContext.close();}
});

test('teacher workspace is scoped to assigned classes',async({page,baseURL})=>{
  await demoSignIn(page,'Teacher');
  await expect(page.getByRole('heading',{name:'Teacher workspace'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Demo class A'})).toBeVisible();
  expect((await page.request.post('/api/admin/upload',{headers:{Origin:baseURL!},data:{}})).status()).toBe(403);
  expect((await page.request.get(documentUrl(restricted))).status()).toBe(403);
});

test('production PWA serves only the public offline shell',async({page,context})=>{
  test.skip(!!process.env.NLBS_BASE_URL,'Runs against the production build started by Playwright.');
  await page.goto('/');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  expect(await page.evaluate(async()=>{
    const cache=await caches.open('nlbs-public-shell-v2');
    return (await cache.keys()).map(r=>new URL(r.url).pathname).sort();
  })).toEqual(['/icons/icon-192.png','/offline.html']);
  const [worker]=context.serviceWorkers();
  await worker.evaluate(()=>{
    const onlineFetch=globalThis.fetch.bind(globalThis);
    globalThis.fetch=(input,init)=>input instanceof Request&&new URL(input.url).pathname==='/dashboard'
      ?Promise.reject(new TypeError('Simulated network failure')):onlineFetch(input,init);
  });
  await context.route('**/api/documents/**',route=>route.abort('internetdisconnected'));
  try{
    const response=await page.goto('/dashboard');
    expect(response?.fromServiceWorker()).toBe(true);
    await expect(page.getByRole('heading',{name:'You’re offline'})).toBeVisible();
    expect(await page.evaluate(async()=>await fetch('/api/documents/foundations-of-faith').then(()=>true,()=>false))).toBe(false);
  }finally{await context.unrouteAll();}
});

test('admin uploads, publishes and grants a book, and revocation and suspension apply to PDF requests',async({browser,page,baseURL})=>{
  await demoSignIn(page,'Administrator');
  await expect(page.getByText('Active readers (30 days)')).toBeVisible();
  await page.goto('/admin/books/new');
  const form=page.locator('.book-editor');
  await form.getByLabel('Title · English').fill('Library QA Textbook');
  await form.getByLabel('Title · Khmer').fill('សៀវភៅសាកល្បង');
  await form.getByLabel('URL identifier').fill('library-qa-textbook');
  await form.getByLabel('Author').fill('NLBS QA');
  await form.getByLabel('Show book details in the public catalog').check();
  await form.getByLabel('PDF document').setInputFiles({name:'invalid.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
  await form.getByRole('button',{name:'Save',exact:true}).click();
  await expect(form.getByText(/selected file is invalid/)).toBeVisible();
  await form.getByLabel('PDF document').setInputFiles({name:'nlbs-sample.pdf',mimeType:'application/pdf',buffer:await readFile('fixtures/nlbs-sample.pdf')});
  await form.getByLabel('Cover image').setInputFiles('public/images/covers/foundations-of-faith.png');
  await form.getByRole('button',{name:'Save',exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/books\/[0-9a-f-]{36}$/);
  await expect(form.getByText('PDF attached')).toBeVisible();
  await page.getByRole('button',{name:'Publish',exact:true}).click();
  await expect(page.getByRole('button',{name:'Unpublish',exact:true})).toBeVisible();
  const context=await browser.newContext({baseURL});
  const student=await context.newPage();
  try{
    await demoSignIn(student,'Student');
    expect((await student.request.get(documentUrl('library-qa-textbook'))).status()).toBe(403);
    await page.goto('/admin/access');
    await page.getByRole('combobox',{name:'People',exact:true}).selectOption({label:'Dara (Demo)'});
    await page.getByRole('combobox',{name:'Book',exact:true}).selectOption({label:'Library QA Textbook'});
    await page.getByRole('button',{name:'Grant access'}).click();
    await expect(page.getByRole('button',{name:'Revoke access'})).toBeVisible();
    expect((await student.request.get(documentUrl('library-qa-textbook'))).status()).toBe(200);
    expect((await student.request.get('/api/covers/library-qa-textbook')).status()).toBe(200);
    await page.getByRole('button',{name:'Revoke access'}).click();
    await expect(page.getByRole('button',{name:'Revoke access'})).toHaveCount(0);
    expect((await student.request.get(documentUrl('library-qa-textbook'))).status()).toBe(403);
    await page.goto('/admin/people/30000000-0000-4000-8000-000000000001');
    await page.getByRole('button',{name:'Suspend',exact:true}).click();
    await expect(page.getByRole('button',{name:'Reactivate',exact:true})).toBeVisible();
    expect((await student.request.get(documentUrl(sample))).status()).toBe(401);
    await page.getByRole('button',{name:'Reactivate',exact:true}).click();
    await expect(page.getByRole('button',{name:'Suspend',exact:true})).toBeVisible();
    expect((await student.request.get(documentUrl(sample))).status()).toBe(200);
  }finally{await context.close();}
});
