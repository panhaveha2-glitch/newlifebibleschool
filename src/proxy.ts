import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
import {cookieFlags,EMBED_COOKIE,isEmbeddedRequest} from '@/lib/auth/cookies';
import {safeNextPath} from '@/lib/validation/security';

const protectedRoute=/^\/(?:admin|dashboard|teacher|read)(?:\/|$)/;

function loginRedirect(request:NextRequest,source?:NextResponse){
  const target=request.nextUrl.clone();
  const next=safeNextPath(request.nextUrl.pathname+request.nextUrl.search);
  target.pathname='/login';
  target.search=next?'?next='+encodeURIComponent(next):'';
  const redirect=NextResponse.redirect(target);
  if(source){
    for(const cookie of source.cookies.getAll()) redirect.cookies.set(cookie);
  }
  redirect.headers.set('Cache-Control','private, no-store');
  return redirect;
}

export async function proxy(request:NextRequest) {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const isProtected=protectedRoute.test(request.nextUrl.pathname);
  const https=process.env.VERCEL==='1' || request.nextUrl.protocol==='https:' || (process.env.APP_ORIGIN ?? '').trim().startsWith('https:');
  const hasEmbedCookie=request.cookies.get(EMBED_COOKIE)?.value==='1';
  const embedded=https && isEmbeddedRequest(request.headers,hasEmbedCookie);
  const flags=cookieFlags(https,embedded);
  let response=NextResponse.next({request});

  const markEmbedded=(res:NextResponse)=>{
    if(embedded && !hasEmbedCookie){
      res.cookies.set(EMBED_COOKIE,'1',{path:'/',httpOnly:true,...flags,maxAge:86400});
    }
  };

  if(!url || !key){
    markEmbedded(response);
    if(isProtected && !request.cookies.get('nlbs_demo')?.value) return loginRedirect(request,response);
    return response;
  }
  const db=createServerClient(url,key,{cookies:{
    getAll:()=>request.cookies.getAll(),
    setAll(values){
      for(const {name,value} of values) request.cookies.set(name,value);
      response=NextResponse.next({request});
      for(const {name,value,options} of values) response.cookies.set(name,value,{...options,...flags});
    }
  }});
  const {data}=await db.auth.getClaims();
  markEmbedded(response);
  if(isProtected && !data?.claims?.sub) return loginRedirect(request,response);
  response.headers.set('Cache-Control','private, no-store');
  return response;
}
export const config={matcher:['/((?!_next/static|_next/image|api/health|api/telegram/webhook|images/|icons/|pdfjs/|offline.html|sw.js|manifest.webmanifest|favicon.ico).*)']};
