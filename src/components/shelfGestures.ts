import { stepShelf } from './shelfLayout.ts';

export function bindShelfGestures(root:HTMLElement,moveFeature:(track:HTMLElement,direction:number)=>void):void {
  let drag:{track:HTMLElement;pointer:number;x:number;y:number;left:number;captured:boolean}|undefined;
  let suppress:HTMLElement|undefined;
  let wheelX=0,lastWheel=0;
  root.addEventListener('wheel',event=>{
    const track=(event.target as Element).closest<HTMLElement>('.feature-track');
    if(!track)return;
    const lateral=event.shiftKey?(event.deltaX||event.deltaY):Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:0;
    if(!lateral)return;
    event.preventDefault();
    if(event.timeStamp-lastWheel>280)wheelX=0;
    lastWheel=event.timeStamp;
    wheelX+=lateral*(event.deltaMode===1?16:event.deltaMode===2?60:1);
    if(Math.abs(wheelX)>=45){
      moveFeature(track,wheelX>0?1:-1);
      wheelX=0;
    }
  },{passive:false});
  root.addEventListener('pointerdown',event=>{
    suppress=undefined;
    const track=(event.target as Element).closest<HTMLElement>('.shelf-track');
    if(!track||!event.isPrimary||event.button!==0)return;
    if(!track.classList.contains('feature-track')&&(event.pointerType!=='mouse'||track.scrollWidth<=track.clientWidth))return;
    drag={track,pointer:event.pointerId,x:event.clientX,y:event.clientY,left:track.scrollLeft,captured:false};
  });
  root.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    const dx=event.clientX-drag.x;
    const dy=event.clientY-drag.y;
    if(!drag.captured){
      if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){drag=undefined;return;}
      if(Math.abs(dx)<8)return;
      drag.captured=true;
      drag.track.setPointerCapture(event.pointerId);
      drag.track.dataset.dragging='';
    }
    if(!drag.track.classList.contains('feature-track'))drag.track.scrollLeft=drag.left-dx;
  });
  function finish(event:PointerEvent):void {
    if(!drag||event.pointerId!==drag.pointer)return;
    const {track,x,captured}=drag;
    drag=undefined;
    if(!captured)return;
    delete track.dataset.dragging;
    suppress=track;
    if(track.classList.contains('feature-track')){
      const dx=event.clientX-x;
      if(event.type==='pointerup'&&Math.abs(dx)>30)moveFeature(track,dx<0?1:-1);
    }else stepShelf(track,0,false);
  }
  window.addEventListener('pointerup',finish);
  window.addEventListener('pointercancel',finish);
  root.addEventListener('lostpointercapture',finish);
  root.addEventListener('click',event=>{
    if(suppress?.contains(event.target as Node)){
      suppress=undefined;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },{capture:true});
}
