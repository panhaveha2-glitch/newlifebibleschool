import {expect,test,type Page} from '@playwright/test';

const fixture=process.env.NLBS_CONNECTED_FIXTURE;
const connected=fixture?JSON.parse(fixture) as {
  slug:string;book:string;accounts:{student:{email:string;password:string};admin:{email:string;password:string}};
}:null;
test.skip(!connected||!process.env.NLBS_BASE_URL,'Requires a seeded disposable Supabase connection and its app URL.');

async function login(page:Page,account:{email:string;password:string},role:'admin'|'student'='student'){
  await page.goto('/login');
  if(role==='admin') await page.getByRole('button',{name:'Administrator',exact:true}).click();
  else await page.getByRole('button',{name:'Sign in with email instead'}).click();
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
}

test('connected Auth and Storage honor grants, progress synchronization, and revocation',async({browser,page,baseURL})=>{
  if(!connected)return;
  const {accounts,slug}=connected;
  await login(page,accounts.admin,'admin');
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/access');
  const context=await browser.newContext({baseURL}),separate=await browser.newContext({baseURL});
  try{
    const student=await context.newPage();
    await login(student,accounts.student);
    await expect(student).toHaveURL(/\/dashboard$/);
    expect((await student.request.get('/api/documents/'+slug)).status()).toBe(403);
    await page.getByRole('combobox',{name:'People',exact:true}).selectOption({label:'Dara (Fixture)'});
    await page.getByRole('combobox',{name:'Book',exact:true}).selectOption({label:'Connected Library Sample'});
    await page.getByRole('button',{name:'Grant access'}).click();
    await expect(page.getByRole('button',{name:'Revoke access'})).toBeVisible();
    const range=await student.request.get('/api/documents/'+slug,{headers:{Range:'bytes=0-31'}});
    expect(range.status()).toBe(206);
    await student.goto('/read/'+slug);
    await expect(student.getByRole('img',{name:'Page 1 of 4'})).toBeVisible();
    const save=student.waitForResponse(r=>r.url().includes('/api/reading')&&r.request().postData()?.includes('"page":2')===true&&r.ok());
    await student.getByRole('button',{name:'Next',exact:true}).click();
    await save;
    const otherDevice=await separate.newPage();
    await login(otherDevice,accounts.student);
    await expect(otherDevice).toHaveURL(/\/dashboard$/);
    await otherDevice.goto('/read/'+slug);
    await expect(otherDevice.getByRole('img',{name:'Page 2 of 4'})).toBeVisible();
    await page.getByRole('button',{name:'Revoke access'}).click();
    await expect(page.getByRole('button',{name:'Revoke access'})).toHaveCount(0);
    expect((await student.request.get('/api/documents/'+slug)).status()).toBe(403);
  }finally{await context.close();await separate.close();}
});
