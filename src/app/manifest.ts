import type {MetadataRoute} from 'next';
export default function manifest():MetadataRoute.Manifest{return {
  id:'/',name:'New Life Bible School Digital Library',short_name:'NLBS Library',start_url:'/dashboard',scope:'/',
  display:'standalone',background_color:'#F8F9FC',theme_color:'#010F36',lang:'en',
  icons:[{src:'/icons/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icons/icon-512.png',sizes:'512x512',type:'image/png'},{src:'/icons/maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]
};}
