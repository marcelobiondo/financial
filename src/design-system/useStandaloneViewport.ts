import {useLayoutEffect} from 'react';

type StandaloneViewport = {
 userAgent:string;
 standalone:boolean;
 screenWidth:number;
 screenHeight:number;
 layoutWidth:number;
};

/**
 * On some iPhone home-screen PWAs, WebKit reports a reduced dynamic
 * viewport even though its standalone window covers the entire screen.
 * Only use screen dimensions when the layout really is full-width.
 * Do not use visualViewport here: opening the keyboard must not move the nav.
 */
export function standaloneScreenHeight({userAgent,standalone,screenWidth,screenHeight,layoutWidth}:StandaloneViewport):number|null{
 if(!standalone||!/iPhone|iPod/i.test(userAgent))return null;
 if(![screenWidth,screenHeight,layoutWidth].every(n=>Number.isFinite(n)&&n>0))return null;
 if(Math.abs(screenWidth-layoutWidth)<=2)return screenHeight;
 // Some WebKit versions keep screen dimensions in portrait orientation.
 if(Math.abs(screenHeight-layoutWidth)<=2)return screenWidth;
 return null;
}

export function useStandaloneViewport(){
 useLayoutEffect(()=>{
  const standalone=(navigator as Navigator&{standalone?:boolean}).standalone===true||window.matchMedia('(display-mode: standalone)').matches;
  const root=document.documentElement;
  let frame=0;
  const update=()=>{
   const height=standaloneScreenHeight({userAgent:navigator.userAgent,standalone,screenWidth:screen.width,screenHeight:screen.height,layoutWidth:document.documentElement.clientWidth});
   if(height!==null)root.style.setProperty('--financial-standalone-height',height+'px');
   else root.style.removeProperty('--financial-standalone-height');
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)};
  update();
  window.addEventListener('resize',schedule);
  window.addEventListener('orientationchange',schedule);
  window.addEventListener('pageshow',schedule);
  return()=>{
   cancelAnimationFrame(frame);
   window.removeEventListener('resize',schedule);
   window.removeEventListener('orientationchange',schedule);
   window.removeEventListener('pageshow',schedule);
   root.style.removeProperty('--financial-standalone-height');
  };
 },[]);
}
