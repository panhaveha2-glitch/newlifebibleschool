import {createHmac} from 'node:crypto';
import {describe,expect,it} from 'vitest';
import {cookieFlags,isEmbeddedRequest} from '../../src/lib/auth/cookies';
import {BIBLE_BOOKS,khmerBibleComUrl,parseYouVersionHtml} from '../../src/lib/bible-books';
import {detectTelegramWebApp,formatTelegramDisplayName,resolveBackTarget,resolveStartParamPath} from '../../src/lib/telegram/client';
import {verifyTelegramInitData} from '../../src/lib/telegram/init-data';
import {bookSchema,fileSignature,normalizePhone,parseRange,password,readingSchema,resolveAppOrigin,safeNextPath,sameOrigin,storageAuthHeaders} from '../../src/lib/validation/security';
import en from '../../src/messages/en.json';
import km from '../../src/messages/km.json';

describe('request validation',()=>{
  it('requires the configured origin in production',()=>{
    expect(sameOrigin('https://app.test/api','https://app.test',undefined,true)).toBe(false);
    expect(sameOrigin('https://app.test/api','https://app.test','https://app.test',true)).toBe(true);
    expect(sameOrigin('https://app.test/api','https://other.test','https://app.test',true)).toBe(false);
    expect(sameOrigin('https://app.test/api',null)).toBe(false);
  });
  it('resolves explicit and Vercel origins without trusting arbitrary fallbacks',()=>{
    expect(resolveAppOrigin({APP_ORIGIN:'https://library.nlbs.org/'})).toBe('https://library.nlbs.org');
    expect(resolveAppOrigin({VERCEL:'1',VERCEL_ENV:'production',VERCEL_PROJECT_PRODUCTION_URL:'library.nlbs.org',VERCEL_URL:'preview-123.vercel.app'})).toBe('https://library.nlbs.org');
    expect(resolveAppOrigin({VERCEL:'1',VERCEL_ENV:'preview',VERCEL_PROJECT_PRODUCTION_URL:'library.nlbs.org',VERCEL_URL:'preview-123.vercel.app'})).toBe('https://preview-123.vercel.app');
    expect(resolveAppOrigin({APP_ORIGIN:'https://custom.nlbs.org',VERCEL:'1',VERCEL_URL:'preview-123.vercel.app'})).toBe('https://custom.nlbs.org');
    expect(resolveAppOrigin({VERCEL_URL:'preview-123.vercel.app'})).toBeUndefined();
    expect(resolveAppOrigin({APP_ORIGIN:'not-a-url'})).toBeUndefined();
  });
  it('formats Supabase Storage auth headers for both legacy JWTs and sb_secret keys',()=>{
    expect(storageAuthHeaders('sb_secret_abc123')).toEqual({apikey:'sb_secret_abc123','Accept-Encoding':'identity'});
    expect(storageAuthHeaders('eyJhbGciOiJIUzI1NiJ9.payload.sig')).toEqual({
      apikey:'eyJhbGciOiJIUzI1NiJ9.payload.sig',
      Authorization:'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      'Accept-Encoding':'identity'
    });
  });
  it('checks common upload signatures',()=>{
    expect(fileSignature(new TextEncoder().encode('%PDF-1.7'),'application/pdf')).toBe(true);
    expect(fileSignature(new TextEncoder().encode('<html>'),'application/pdf')).toBe(false);
    expect(fileSignature(new TextEncoder().encode('RIFF0000WEBP'),'image/webp')).toBe(true);
    expect(fileSignature(new Uint8Array([137,80,78,71,13,10,26,10]),'image/png')).toBe(true);
    expect(fileSignature(new Uint8Array([255,216,255]),'image/svg+xml')).toBe(false);
  });
  it('handles range and bounds without reading multiple intervals',()=>{
    expect(parseRange(null,10)).toBe(null);
    expect(parseRange('bytes=3-5',10)).toEqual({start:3,end:5});
    expect(parseRange('bytes=7-',10)).toEqual({start:7,end:9});
    expect(parseRange('bytes=-3',10)).toEqual({start:7,end:9});
    expect(parseRange('bytes=5-800',10)).toEqual({start:5,end:9});
    expect(parseRange('bytes=10-',10)).toBe(false);
    expect(parseRange('bytes=0-3,5-7',10)).toBe(false);
    expect(parseRange('bytes=-0',10)).toBe(false);
  });
  it('rejects invalid identifiers, pages, and overly long UTF-8 passwords',()=>{
    expect(bookSchema.shape.slug.safeParse('../book').success).toBe(false);
    expect(readingSchema.safeParse({kind:'progress',book:'20000000-0000-4000-8000-000000000001',page:0}).success).toBe(false);
    expect(password.safeParse('ក'.repeat(30)).success).toBe(false);
    expect(password.safeParse('correct horse staple').success).toBe(true);
  });
  it('normalizes Khmer and ASCII phone numbers and validates safe redirect paths',()=>{
    expect(normalizePhone('012 345 678')).toBe('012345678');
    expect(normalizePhone('០១២-៣៤៥-៦៧៨')).toBe('012345678');
    expect(normalizePhone('+855 12 345 678')).toBe('012345678');
    expect(normalizePhone('+855 012 345 678')).toBe('012345678');
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('012abc678')).toBeNull();
    expect(safeNextPath('/read/servant-of-god')).toBe('/read/servant-of-god');
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath('/\\evil')).toBeNull();
  });
  it('includes all 66 Bible books and safely parses YouVersion passage HTML without raw scripts',()=>{
    expect(BIBLE_BOOKS).toHaveLength(66);
    expect(BIBLE_BOOKS.filter(b=>b.testament==='old')).toHaveLength(39);
    expect(BIBLE_BOOKS.filter(b=>b.testament==='new')).toHaveLength(27);
    expect(BIBLE_BOOKS.reduce((sum,b)=>sum+b.chapters,0)).toBe(1189);
    expect(khmerBibleComUrl('1PE',2)).toBe('https://www.bible.com/bible/85/1PE.2.%E1%9E%82%E1%9E%81%E1%9E%94');
    const blocks=parseYouVersionHtml('<div><div class="d">Psalm</div><div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>The <span class="nd">Lord</span> &amp; <script>alert(1)</script>shepherd</div></div>');
    expect(blocks).toHaveLength(2);
    expect(blocks[0].kind).toBe('heading');
    expect(blocks[1].kind).toBe('poetry');
    expect(blocks[1].parts).toEqual([
      {type:'verse',value:'1'},
      {type:'text',value:'The '},
      {type:'lord',value:'Lord'},
      {type:'text',value:' & shepherd'}
    ]);
  });
  it('ships matching English and Khmer message keys and actual Khmer text',()=>{
    expect(Object.keys(km).sort()).toEqual(Object.keys(en).sort());
    expect(km.home).toMatch(/[\u1780-\u17ff]/u);
  });
  it('validates Telegram initData with HMAC-SHA256 and rejects tampered, expired, or forged payloads',()=>{
    const botToken='123456:TEST_FIXTURE_TOKEN_VALUE';
    const now=1_780_000_000;
    const sign=(entries:Record<string,string>,token=botToken)=>{
      const dataCheck=Object.entries(entries).sort(([a],[b])=>(a<b?-1:a>b?1:0)).map(([k,v])=>`${k}=${v}`).join('\n');
      const secret=createHmac('sha256','WebAppData').update(token).digest();
      const hash=createHmac('sha256',secret).update(dataCheck).digest('hex');
      return new URLSearchParams({...entries,hash}).toString();
    };
    const user=JSON.stringify({id:90012345,first_name:'Sophea',last_name:'Chan',username:'sophea_nlbs',language_code:'km'});
    const valid=sign({auth_date:String(now-30),query_id:'AAHdF6IQAAAAAN0XohDhrOrc',start_param:'library',user});
    const parsed=verifyTelegramInitData(valid,botToken,{nowSeconds:now});
    expect(parsed).toEqual({
      user:{id:90012345,first_name:'Sophea',last_name:'Chan',username:'sophea_nlbs',language_code:'km'},
      authDate:now-30,
      startParam:'library',
      queryId:'AAHdF6IQAAAAAN0XohDhrOrc',
    });
    // Wrong bot token
    expect(verifyTelegramInitData(valid,'999999:WRONG_TOKEN',{nowSeconds:now})).toBeNull();
    // Tampered user payload
    expect(verifyTelegramInitData(valid.replace('Sophea','Admin'),botToken,{nowSeconds:now})).toBeNull();
    // Expired auth_date
    const expired=sign({auth_date:String(now-90000),user});
    expect(verifyTelegramInitData(expired,botToken,{nowSeconds:now,maxAgeSeconds:86400})).toBeNull();
    // Future auth_date beyond skew
    const future=sign({auth_date:String(now+300),user});
    expect(verifyTelegramInitData(future,botToken,{nowSeconds:now})).toBeNull();
    // Bot user rejected
    const botPayload=sign({auth_date:String(now-10),user:JSON.stringify({id:42,is_bot:true,first_name:'FakeBot'})});
    expect(verifyTelegramInitData(botPayload,botToken,{nowSeconds:now})).toBeNull();
    // Duplicate key smuggling rejected
    expect(verifyTelegramInitData(valid+'&auth_date='+String(now),botToken,{nowSeconds:now})).toBeNull();
  });
  it('detects Telegram vs normal browser environments and resolves safe deep-link and back routes',()=>{
    expect(detectTelegramWebApp(null,'',false)).toBe(false);
    expect(detectTelegramWebApp({initData:'',initDataUnsafe:{},version:'9.0',platform:'unknown',colorScheme:'light',themeParams:{},isExpanded:false,viewportHeight:0,viewportStableHeight:0,ready:()=>{},expand:()=>{},close:()=>{}},'',false)).toBe(false);
    expect(detectTelegramWebApp({initData:'auth_date=1&hash=abc',initDataUnsafe:{},version:'9.0',platform:'web',colorScheme:'dark',themeParams:{},isExpanded:true,viewportHeight:700,viewportStableHeight:700,ready:()=>{},expand:()=>{},close:()=>{}},'',false)).toBe(true);
    expect(detectTelegramWebApp(null,'#tgWebAppPlatform=ios',false)).toBe(true);
    expect(detectTelegramWebApp(null,'#tgWebAppPlatform=unknown',false)).toBe(false);
    expect(resolveStartParamPath('library')).toBe('/library');
    expect(resolveStartParamPath('bible_new')).toBe('/bible?testament=new');
    expect(resolveStartParamPath('book_foundations-of-faith')).toBe('/books/foundations-of-faith');
    expect(resolveStartParamPath('book_../secret')).toBeNull();
    expect(resolveStartParamPath('https://evil.example')).toBeNull();
    expect(resolveBackTarget('/')).toBeNull();
    expect(resolveBackTarget('/dashboard')).toBeNull();
    expect(resolveBackTarget('/read/foundations-of-faith')).toBe('/books/foundations-of-faith');
    expect(resolveBackTarget('/books/foundations-of-faith')).toBe('/library');
    expect(resolveBackTarget('/bible')).toBe('/');
    expect(formatTelegramDisplayName({first_name:'Dara',last_name:'Sok'})).toBe('Dara Sok');
  });
  it('chooses Lax cookies for top-level browsers/mobile WebViews and Partitioned None cookies only for cross-site iframes',()=>{
    const makeHeaders=(map:Record<string,string>)=>({get:(k:string)=>map[k.toLowerCase()]??null});
    expect(isEmbeddedRequest(makeHeaders({'sec-fetch-dest':'document','sec-fetch-site':'none'}),false)).toBe(false);
    expect(isEmbeddedRequest(makeHeaders({'sec-fetch-dest':'iframe','sec-fetch-site':'cross-site'}),false)).toBe(true);
    expect(isEmbeddedRequest(makeHeaders({'x-nlbs-embedded':'1'}),false)).toBe(true);
    expect(isEmbeddedRequest(makeHeaders({}),true)).toBe(true);
    expect(cookieFlags(false,true)).toEqual({sameSite:'lax',secure:false});
    expect(cookieFlags(true,false)).toEqual({sameSite:'lax',secure:true});
    expect(cookieFlags(true,true)).toEqual({sameSite:'none',secure:true,partitioned:true});
  });
});
