import {describe,expect,it} from 'vitest';
import {BIBLE_BOOKS,khmerBibleComUrl,parseYouVersionHtml} from '../../src/lib/bible-books';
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
});
