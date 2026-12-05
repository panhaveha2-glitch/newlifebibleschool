import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';

const protectedRoute=/^\/(?:admin|dashboard|teacher|read)(?:\/|$)/;

function loginRedirect(request:NextRequest,source?:NextResponse){
  const target=request.nextUrl.clone();
  target.pathname='/login';
  target.search='';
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
  let response=NextResponse.next({request});
  if(!url || !key){
    if(isProtected && !request.cookies.get('nlbs_demo')?.value) return loginRedirect(request);
    return response;
  }
  const https=process.env.VERCEL==='1' || request.nextUrl.protocol==='https:' || (process.env.APP_ORIGIN ?? '').trim().startsWith('https:');
  const db=createServerClient(url,key,{cookies:{
    getAll:()=>request.cookies.getAll(),
    setAll(values){
      for(const {name,value} of values) request.cookies.set(name,value);
      response=NextResponse.next({request});
      for(const {name,value,options} of values) response.cookies.set(name,value,https?{...options,sameSite:'none',secure:true,partitioned:true}:options);
    }
  }});
  const {data}=await db.auth.getClaims();
  if(isProtected && !data?.claims?.sub) return loginRedirect(request,response);
  response.headers.set('Cache-Control','private, no-store');
  return response;
}
export const config={matcher:['/((?!_next/static|_next/image|api/health|images/|icons/|pdfjs/|offline.html|sw.js|manifest.webmanifest|favicon.ico).*)']};
