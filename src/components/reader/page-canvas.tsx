'use client';
import {useEffect,useRef,useState} from 'react';
import {useTranslations} from 'next-intl';
import type {PDFDocumentProxy} from 'pdfjs-dist';

export function PageCanvas({doc,page,width,maxHeight,thumbnail=false}:{doc:PDFDocumentProxy;page:number;width:number;maxHeight?:number;thumbnail?:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [fault,setFault]=useState(false);
  const t=useTranslations();
  useEffect(()=>{
    const node=canvas.current;
    if(!node) return;
    let stopped=false;
    let cancel:(()=>void)|undefined;
    void doc.getPage(page).then(pdfPage=>{
      if(stopped) return;
      const original=pdfPage.getViewport({scale:1});
      const scale=Math.min(width/original.width,maxHeight?maxHeight/original.height:Number.MAX_VALUE);
      const viewport=pdfPage.getViewport({scale});
      const density=Math.min(thumbnail?1:1.75,window.devicePixelRatio||1,Math.sqrt(5_000_000/(viewport.width*viewport.height)));
      node.width=Math.max(1,Math.floor(viewport.width*density));
      node.height=Math.max(1,Math.floor(viewport.height*density));
      node.style.width=viewport.width+'px';node.style.height=viewport.height+'px';
      const task=pdfPage.render({canvas:node,viewport,transform:[density,0,0,density,0,0]});
      cancel=()=>task.cancel();
      return task.promise;
    }).catch(()=>{if(!stopped)setFault(true);});
    return ()=>{stopped=true;cancel?.();};
  },[doc,page,width,maxHeight,thumbnail]);
  return <>{fault&&<span role="status">{t('renderError')}</span>}<canvas ref={canvas} role={thumbnail?undefined:'img'} aria-hidden={thumbnail||undefined} aria-label={thumbnail?undefined:t('pageOf',{page,total:doc.numPages})}/></>;
}
