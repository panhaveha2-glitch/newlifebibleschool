'use client';
import {useEffect,useRef,useState} from 'react';
import {useTranslations} from 'next-intl';
import type {PDFDocumentProxy} from 'pdfjs-dist';

type RenderTask={promise:Promise<unknown>;cancel:()=>void};

function isCancelledError(error:unknown):boolean{
  if(!error||typeof error!=='object') return false;
  const name='name' in error?String((error as {name?:unknown}).name):'';
  return name==='RenderingCancelledException'||name==='AbortException';
}

export function PageCanvas({doc,page,width,maxHeight,thumbnail=false}:{doc:PDFDocumentProxy;page:number;width:number;maxHeight?:number;thumbnail?:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const activeTask=useRef<RenderTask|null>(null);
  const queue=useRef<Promise<void>>(Promise.resolve());
  const [fault,setFault]=useState(false);
  const t=useTranslations();

  useEffect(()=>{
    const node=canvas.current;
    if(!node || width<=0) return;
    let stopped=false;
    activeTask.current?.cancel();

    queue.current=queue.current.catch(()=>{}).then(async()=>{
      if(stopped) return;
      try{
        const pdfPage=await doc.getPage(page);
        if(stopped) return;
        const original=pdfPage.getViewport({scale:1});
        const scale=Math.min(width/original.width,maxHeight?maxHeight/original.height:Number.MAX_VALUE);
        if(!Number.isFinite(scale)||scale<=0) return;
        const viewport=pdfPage.getViewport({scale});
        const density=Math.min(thumbnail?1:1.75,window.devicePixelRatio||1,Math.sqrt(5_000_000/Math.max(1,viewport.width*viewport.height)));
        node.width=Math.max(1,Math.floor(viewport.width*density));
        node.height=Math.max(1,Math.floor(viewport.height*density));
        node.style.width=viewport.width+'px';
        node.style.height=viewport.height+'px';
        const task=pdfPage.render({canvas:node,viewport,transform:[density,0,0,density,0,0]}) as RenderTask;
        activeTask.current=task;
        await task.promise;
        if(!stopped) setFault(false);
      }catch(error){
        if(!stopped && !isCancelledError(error)) setFault(true);
      }finally{
        activeTask.current=null;
      }
    });

    return ()=>{
      stopped=true;
      activeTask.current?.cancel();
    };
  },[doc,page,width,maxHeight,thumbnail]);

  return <>{fault&&<span role="status">{t('renderError')}</span>}<canvas ref={canvas} role={thumbnail?undefined:'img'} aria-hidden={thumbnail||undefined} aria-label={thumbnail?undefined:t('pageOf',{page,total:doc.numPages})}/></>;
}
