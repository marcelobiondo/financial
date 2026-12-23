import {useEffect,useLayoutEffect,useRef,useState} from 'react';

/** The logo is rendered by the initial HTML, rather than waiting for React. */
export function useLaunchMotion(initialLoading:boolean,homeReady:boolean){
  const [done,setDone]=useState(()=>!document.getElementById('financial-launch'));
  const [homeIntro,setHomeIntro]=useState(false);
  const revealed=useRef(false);
  useEffect(()=>{
    if(done)return;
    const launch=document.getElementById('financial-launch');
    if(!launch){setDone(true);return;}
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const since=Number(launch.dataset.started);
    const elapsed=Number.isFinite(since)?performance.now()-since:0;
    // The network request and the logo run concurrently. On a slow connection
    // hand off to the ordinary loading screen instead of holding a splash.
    const delay=reduced?0:Math.max(0,(initialLoading?2300:1400)-elapsed);
    const timer=window.setTimeout(()=>setDone(true),delay);
    return()=>clearTimeout(timer);
  },[initialLoading,done]);
  useLayoutEffect(()=>{
    if(!done)return;
    const launch=document.getElementById('financial-launch');
    if(!launch)return;
    launch.classList.add('launch-leaving');
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=window.setTimeout(()=>launch.remove(),reduced?0:280);
    return()=>clearTimeout(timer);
  },[done]);
  useLayoutEffect(()=>{
    if(!done||!homeReady||revealed.current)return;
    revealed.current=true;
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)setHomeIntro(true);
  },[done,homeReady]);
  useEffect(()=>{
    if(!homeIntro)return;
    const timer=window.setTimeout(()=>setHomeIntro(false),1400);
    return()=>clearTimeout(timer);
  },[homeIntro]);
  return {homeIntro};
}
