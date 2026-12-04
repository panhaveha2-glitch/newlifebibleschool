'use client';
import {useState} from 'react';
import Image from 'next/image';
export function CoverImage({slug,sizes,priority}:{slug:string;sizes:string;priority:boolean}){
  const [failed,setFailed]=useState(false);
  return failed?null:<Image unoptimized src={'/api/covers/'+slug} alt="" fill sizes={sizes} priority={priority} onError={()=>setFailed(true)}/>;
}
