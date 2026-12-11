import {useEffect,useRef} from 'react';
import {tiktokRequest} from './tiktokReports';
// Observe persisted results even after the user leaves the connection page.
export function useSellerUpdates(onUpdate:()=>void){
 const callback=useRef(onUpdate);callback.current=onUpdate;
 useEffect(()=>{let active=true,timer:ReturnType<typeof setTimeout>,last='';
 const poll=async()=>{let delay=5000;try{const {job}=await tiktokRequest('connection');if(!active)return;const revision=JSON.stringify([job.id,Object.entries(job.results||{}).filter(([,result])=>(result as {ok:boolean}).ok)]);if(last&&last!==revision&&Object.values(job.results||{}).some(r=>(r as {ok:boolean}).ok))callback.current();last=revision;if(job.status==='running')delay=1500}catch{/* Connection screen reports errors; existing module data remains usable. */}finally{if(active)timer=setTimeout(poll,delay)}};
 void poll();return()=>{active=false;clearTimeout(timer)};
 },[]);
}
