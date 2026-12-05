'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {useTranslations} from 'next-intl';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {
  Bookmark,ChevronLeft,ChevronRight,Download,Expand,FileText,GalleryVertical,LayoutGrid,List,Maximize2,Minus,Plus,Printer,Search,Square,StretchHorizontal,X
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ThemeToggle} from '@/components/layout/controls';
import {PageCanvas} from './page-canvas';

type Panel='thumbs'|'outline'|'search'|'marks';
type Outline=NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>;
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));
function ReaderControl({label,icon,onClick,active,disabled}:{label:string;icon:React.ReactNode;onClick:()=>void;active?:boolean;disabled?:boolean}){
  return <Button variant={active?'primary':'ghost'} size="icon" type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled} onClick={onClick}>{icon}</Button>;
}

export function PdfReader({book,slug,title,initial,initialMarks,download}:{book:string;slug:string;title:string;initial:number;initialMarks:number[];download:boolean}){
  const t=useTranslations();
  const url='/api/documents/'+slug;
  const [doc,setDoc]=useState<PDFDocumentProxy|null>(null);
  const [ratio,setRatio]=useState(1.414);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  const [page,setPage]=useState(initial);
  const [pageDraft,setPageDraft]=useState<string|null>(null);
  const [marks,setMarks]=useState(initialMarks);
  const [panel,setPanel]=useState<Panel|null>(null);
  const [mode,setMode]=useState<'single'|'continuous'>('single');
  const [fit,setFit]=useState<'width'|'page'>('width');
  const [zoom,setZoom]=useState(1);
  const [size,setSize]=useState({width:720,height:720});
  const [outline,setOutline]=useState<Outline|null>(null);
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<number[]>([]);
  const [scan,setScan]=useState<'idle'|'working'|'empty'|'done'|'scan'>('idle');
  const [saveError,setSaveError]=useState(false);
  const [savingBookmark,setSavingBookmark]=useState(false);
  const viewer=useRef<HTMLDivElement>(null),shell=useRef<HTMLDivElement>(null);
  const queue=useRef<Promise<unknown>>(Promise.resolve());
  const searchWork=useRef({version:0});
  const touch=useRef<{x:number;y:number}|null>(null);
  const opened=useRef(false);
  const total=doc?.numPages??1;
  const displayed=clamp(page,1,total);
  const width=Math.max(120,Math.min(960,size.width-28)*zoom);
  const height=fit==='page'?Math.max(160,size.height-36)*zoom:undefined;
  const rowHeight=Math.ceil(Math.min(width*ratio,height??Infinity))+24;

  useEffect(()=>{
    let dead=false;
    const search=searchWork.current;
    let destroy:(()=>void)|undefined;
    void (async()=>{
      const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs');
      if(dead) return;
      pdf.GlobalWorkerOptions.workerSrc='/pdfjs/worker.mjs';
      const task=pdf.getDocument({url,withCredentials:true,cMapUrl:'/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdfjs/standard_fonts/',wasmUrl:'/pdfjs/wasm/',disableAutoFetch:true,disableStream:true,rangeChunkSize:131072,isEvalSupported:false});
      destroy=()=>{void task.destroy().catch(()=>{});};
      const document=await task.promise;
      const first=await document.getPage(1);
      if(dead) return;
      const view=first.getViewport({scale:1});
      setRatio(view.height/view.width);setDoc(document);
    })().catch(()=>{if(!dead)setError(true);});
    return ()=>{dead=true;search.version++;destroy?.();};
  },[url,retry]);

  useEffect(()=>{
    const node=viewer.current;
    if(!node) return;
    const measure=()=>{
      if(node.clientWidth>0 && node.clientHeight>0){
        setSize(prev=>prev.width===node.clientWidth && prev.height===node.clientHeight ? prev : {width:node.clientWidth,height:node.clientHeight});
      }
    };
    const frame=window.requestAnimationFrame(measure);
    const resize=new ResizeObserver(measure);
    resize.observe(node);
    return ()=>{window.cancelAnimationFrame(frame);resize.disconnect();};
  },[]);

  const keepPage=useCallback((value:number)=>{
    const open=!opened.current;
    opened.current=true;
    const body=JSON.stringify({kind:'progress',book,page:value,open});
    queue.current=queue.current.catch(()=>{}).then(async()=>{
      try{const response=await fetch('/api/reading',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true});
        if(!response.ok)throw new Error();
        setSaveError(false);
      }catch{if(open)opened.current=false;setSaveError(true);}
    });
  },[book]);
  useEffect(()=>{
    if(!doc) return;
    const timer=setTimeout(()=>keepPage(displayed),280);
    const onHide=()=>{clearTimeout(timer);keepPage(displayed);};
    window.addEventListener('pagehide',onHide);
    return ()=>{clearTimeout(timer);window.removeEventListener('pagehide',onHide);};
  },[displayed,doc,keepPage]);

  const go=useCallback((target:number)=>{
    const nextPage=clamp(Math.round(target)||1,1,total);
    setPage(nextPage);setPageDraft(null);
    viewer.current?.scrollTo({top:mode==='continuous'?(nextPage-1)*rowHeight:0});
  },[mode,rowHeight,total]);
  function setLayout(nextMode:'single'|'continuous',nextFit=fit,nextZoom=zoom){
    setMode(nextMode);setFit(nextFit);setZoom(nextZoom);
    const nextWidth=Math.max(120,Math.min(960,size.width-28)*nextZoom);
    const nextHeight=nextFit==='page'?Math.max(160,size.height-36)*nextZoom:Infinity;
    const step=Math.ceil(Math.min(nextWidth*ratio,nextHeight))+24;
    requestAnimationFrame(()=>viewer.current?.scrollTo({top:nextMode==='continuous'?(displayed-1)*step:0}));
  }
  useEffect(()=>{
    const keyboard=(ev:KeyboardEvent)=>{
      const element=ev.target;
      if(ev.altKey||ev.ctrlKey||ev.metaKey||element instanceof HTMLElement&&element.closest('input,textarea,select,button,a,[contenteditable]')) return;
      if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){
        ev.preventDefault();go(displayed+(ev.key==='ArrowRight'?1:-1));
      }else if(ev.key==='Escape') setPanel(null);
    };
    window.addEventListener('keydown',keyboard);
    return ()=>window.removeEventListener('keydown',keyboard);
  },[displayed,go]);

  function togglePanel(next:Panel){
    setPanel(panel===next?null:next);
    if(next==='outline'&&doc&&!outline)void doc.getOutline().then(value=>setOutline(value??[])).catch(()=>setOutline([]));
  }
  async function jumpOutline(entry:Outline[number]){
    if(!doc||!entry.dest) return;
    try{
      const dest=typeof entry.dest==='string'?await doc.getDestination(entry.dest):entry.dest;
      if(!dest?.length) return;
      const pageIndex=typeof dest[0]==='number'?dest[0]:await doc.getPageIndex(dest[0]);
      go(pageIndex+1);
    }catch{/* Internal destinations can be missing in malformed PDF outlines. */}
  }
  function outlineList(items:Outline,depth=0){
    return depth>=10?null:<ul>{items.map((item,i)=><li key={i}><button onClick={()=>void jumpOutline(item)} disabled={!item.dest}>{item.title}</button>{item.items.length?outlineList(item.items,depth+1):null}</li>)}</ul>;
  }
  async function find(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!doc||!query.trim())return;
    const work=searchWork.current,key=++work.version,needle=query.trim().normalize('NFKC').toLocaleLowerCase();
    setResults([]);setScan('working');
    let hasText=false;
    const hits:number[]=[];
    try{
      for(let i=1;i<=total;i++){
        if(key!==work.version)return;
        const p=await doc.getPage(i);
        const text=await p.getTextContent();
        if(key!==work.version)return;
        const line=text.items.map(item=>'str'in item?item.str:'').join(' ').normalize('NFKC').toLocaleLowerCase();
        hasText ||= !!line.trim();
        if(line.includes(needle)){hits.push(i);if(hits.length===1 || hits.length%8===0)setResults([...hits]);}
      }
      setResults(hits);setScan(hits.length?'done':hasText?'empty':'scan');
    }catch{if(key===work.version)setScan('empty');}
  }
  async function mark(){
    const enabled=!marks.includes(displayed);
    setSavingBookmark(true);
    try{
      const result=await fetch('/api/reading',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'bookmark',book,page:displayed,enabled})});
      if(!result.ok)throw new Error();
      setMarks(old=>enabled?[...old,displayed].sort((a,b)=>a-b):old.filter(p=>p!==displayed));setSaveError(false);
    }catch{setSaveError(true);}finally{setSavingBookmark(false);}
  }
  const buttons={
    thumbs:t('thumbnails'),outline:t('toc'),search:t('readerSearch'),marks:t('bookmarks')
  };
  const first=mode==='single'?displayed:Math.max(1,displayed-2);
  const last=mode==='single'?displayed:Math.min(total,displayed+3);
  const pages=Array.from({length:last-first+1},(_,i)=>first+i);
  const thumbFirst=Math.max(1,Math.min(displayed-3,total-7));
  return <main id="main" className="reader" ref={shell}>
    <header className="reader-title"><Button asChild variant="ghost" size="icon"><Link href={'/books/'+slug} aria-label={t('close')}><ChevronLeft size={22}/></Link></Button><h1>{title}</h1><ThemeToggle/></header>
    <div className="reader-toolbar">
      <div className="reader-tools">
        <ReaderControl label={t('previous')} icon={<ChevronLeft size={20}/>} onClick={()=>go(displayed-1)} disabled={displayed<=1}/>
        <form className="page-form" onSubmit={e=>{e.preventDefault();go(Number(pageDraft??displayed));}}>
          <input inputMode="numeric" aria-label={t('page')} value={pageDraft??displayed} onChange={e=>setPageDraft(e.target.value.replace(/\D/g,''))} onBlur={()=>{if(pageDraft!==null)go(Number(pageDraft)||displayed);}}/><span>/ {doc?total:'…'}</span>
        </form>
        <ReaderControl label={t('next')} icon={<ChevronRight size={20}/>} onClick={()=>go(displayed+1)} disabled={displayed>=total}/>
      </div>
      <div className="reader-tools">
        <ReaderControl label={t('zoomOut')} icon={<Minus size={18}/>} onClick={()=>setLayout(mode,fit,Math.max(.5,zoom-.25))}/>
        <span className="zoom-label">{Math.round(zoom*100)}%</span>
        <ReaderControl label={t('zoomIn')} icon={<Plus size={18}/>} onClick={()=>setLayout(mode,fit,Math.min(2.5,zoom+.25))}/>
        <ReaderControl label={t('fitWidth')} icon={<StretchHorizontal size={17}/>} onClick={()=>setLayout(mode,'width',1)} active={fit==='width'}/>
        <ReaderControl label={t('fitPage')} icon={<Square size={17}/>} onClick={()=>setLayout(mode,'page',1)} active={fit==='page'}/>
        <ReaderControl label={t(mode==='single'?'continuous':'single')} icon={mode==='single'?<GalleryVertical size={17}/>:<FileText size={17}/>} onClick={()=>setLayout(mode==='single'?'continuous':'single')}/>
      </div>
      <div className="reader-tools">
        <ReaderControl label={buttons.thumbs} icon={<LayoutGrid size={17}/>} onClick={()=>togglePanel('thumbs')} active={panel==='thumbs'}/>
        <ReaderControl label={buttons.outline} icon={<List size={19}/>} onClick={()=>togglePanel('outline')} active={panel==='outline'}/>
        <ReaderControl label={buttons.search} icon={<Search size={18}/>} onClick={()=>togglePanel('search')} active={panel==='search'}/>
        <ReaderControl label={buttons.marks} icon={<Bookmark size={18}/>} onClick={()=>togglePanel('marks')} active={panel==='marks'}/>
        <ReaderControl label={marks.includes(displayed)?t('removeBookmark'):t('bookmarkPage')} icon={<Bookmark size={18} fill={marks.includes(displayed)?'currentColor':'none'}/>} onClick={()=>void mark()} active={marks.includes(displayed)} disabled={savingBookmark||!doc}/>
        <ReaderControl label={t('fullscreen')} icon={<Maximize2 size={18}/>} onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});else void shell.current?.requestFullscreen?.().catch(()=>{});}}/>
        {download&&<><Button asChild variant="ghost" size="icon"><a href={url+'?download=1'} aria-label={t('download')}><Download size={17}/></a></Button><Button asChild variant="ghost" size="icon"><a href={url} target="_blank" rel="noopener noreferrer" aria-label={t('print')}><Printer size={17}/></a></Button></>}
      </div>
    </div>
    <progress className="reader-progress" value={doc?displayed:0} max={total} aria-label={t('progress')}/>
    <div className="reader-body">
      {panel&&<aside className="reader-panel"><div className="split-heading"><h2>{buttons[panel]}</h2><ReaderControl label={t('close')} icon={<X size={18}/>} onClick={()=>setPanel(null)}/></div>
        {panel==='thumbs'&&doc&&<div className="thumb-grid">{Array.from({length:Math.min(total,8)},(_,i)=>thumbFirst+i).map(n=><button className={n===displayed?'is-current':''} key={n} onClick={()=>go(n)} aria-label={t('pageOf',{page:n,total})}><PageCanvas doc={doc} page={n} width={82} maxHeight={115} thumbnail/><span>{n}</span></button>)}</div>}
        {panel==='outline'&&(outline?.length?outlineList(outline):<p>{t(outline?'noItems':'loading')}</p>)}
        {panel==='marks'&&(marks.length?<ul>{marks.map(n=><li key={n}><button onClick={()=>go(n)}>{t('pageOf',{page:n,total})}</button></li>)}</ul>:<p>{t('noItems')}</p>)}
        {panel==='search'&&<><form className="stack-form" onSubmit={find}><input aria-label={t('readerSearch')} maxLength={160} value={query} onChange={e=>setQuery(e.target.value)}/><Button size="small" disabled={!doc||!query.trim()}>{t('search')}</Button></form><p className="muted">{t('scanNotice')}</p>{scan==='working'&&<p role="status">{t('loading')}</p>}{(scan==='empty'||scan==='scan')&&<p role="status">{t('noMatches')}</p>}<ul>{results.map(n=><li key={n}><button onClick={()=>go(n)}>{t('pageOf',{page:n,total})}</button></li>)}</ul></>}
      </aside>}
      <div className="reader-canvas-area" tabIndex={0} aria-label={t('pdf')} ref={viewer}
        onScroll={e=>{if(mode==='continuous'){const n=clamp(Math.floor((e.currentTarget.scrollTop+rowHeight*.45)/rowHeight)+1,1,total);setPage(n);}}}
        onTouchStart={e=>{if(e.touches.length===1)touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY};}}
        onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start||zoom>1||mode!=='single'||!e.changedTouches.length)return;
          const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.6)go(displayed+(dx<0?1:-1));}}>
        {error?<div className="empty"><p role="alert">{t('renderError')}</p><Button onClick={()=>{setError(false);setDoc(null);setRetry(retry+1);}}>{t('retry')}</Button></div>:!doc?<div className="empty" role="status">{t('loading')}</div>:
          <div className="pdf-pages" style={mode==='continuous'?{paddingTop:(first-1)*rowHeight,paddingBottom:(total-last)*rowHeight}:undefined}>
            {pages.map(n=><div className="pdf-paper" key={n} style={mode==='continuous'?{height:rowHeight}:undefined}><PageCanvas doc={doc} page={n} width={width} maxHeight={height}/></div>)}
          </div>}
      </div>
    </div>
    <footer className="reader-footer"><span>{t('pageOf',{page:displayed,total})}</span>{saveError&&<span role="status">{t('saveFailed')}</span>}<Expand size={14} aria-hidden="true"/></footer>
  </main>;
}
