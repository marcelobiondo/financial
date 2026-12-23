import {useLayoutEffect} from 'react';

/** iOS keyboards resize the visual viewport, not necessarily the layout viewport. */
export function modalViewport(viewport:Pick<VisualViewport,'height'|'offsetTop'>|null|undefined,fallback:number){
 const height=viewport?.height;
 const offset=viewport?.offsetTop;
 return {height:typeof height==='number'&&Number.isFinite(height)&&height>0?height:fallback,top:typeof offset==='number'&&Number.isFinite(offset)?Math.max(0,offset):0};
}
export function useModalViewport(open:boolean){
 useLayoutEffect(()=>{
  if(!open)return;
  const root=document.documentElement;
  const viewport=window.visualViewport;
  let frame=0;
  const update=()=>{
   const {height,top}=modalViewport(viewport,window.innerHeight);
   root.style.setProperty('--modal-viewport-height',height+'px');
   root.style.setProperty('--modal-viewport-top',top+'px');
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)};
  update();
  viewport?.addEventListener('resize',schedule);
  viewport?.addEventListener('scroll',schedule);
  window.addEventListener('resize',schedule);
  return()=>{
   cancelAnimationFrame(frame);
   viewport?.removeEventListener('resize',schedule);
   viewport?.removeEventListener('scroll',schedule);
   window.removeEventListener('resize',schedule);
   root.style.removeProperty('--modal-viewport-height');
   root.style.removeProperty('--modal-viewport-top');
  };
 },[open]);
}
