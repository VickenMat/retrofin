export interface CasePose {
  angle:number;
  pitch?:number;
  open:boolean;
  manual:boolean;
  remaining:number;
  revealed:boolean;
}

const rearHalf=(angle:number)=>{
  const normalized=(angle%360+360)%360;
  return normalized>=90&&normalized<270;
};

export class CaseMotion {
  private animation?: {motion:Animation; lid:Animation; start:number; delta:number; align:boolean};
  private observer: IntersectionObserver;
  private visible = false;
  private pointer?: {id: number; x: number; y: number; start: number; moved: boolean};
  private skipClick = false;
  private mount: HTMLElement;
  private releaseWaiters: Array<() => void> = [];

  constructor(
    private stage: HTMLElement,
    private rotator: HTMLElement,
    readonly pose: CasePose,
    private options: () => {enabled: boolean; staticView: boolean; seconds: number; autoOpen:boolean}
  ) {
    this.mount = stage.querySelector<HTMLElement>('.viewer-mount')!;
    this.mount.addEventListener('lostpointercapture', this.end);
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.refresh();
    }, {threshold: 0.15});
    this.observer.observe(this.rotator);
    document.addEventListener('visibilitychange', this.refresh);
    this.paint();
  }

  private stop():void {
    const turn=this.animation;
    if(!turn)return;
    this.animation=undefined;
    const elapsed=turn.motion.effect?.getComputedTiming().progress??0;
    this.pose.angle=turn.start+turn.delta*elapsed;
    if(!turn.align)this.pose.remaining=Math.max(0,this.pose.remaining-turn.delta*elapsed);
    turn.motion.cancel();
    turn.lid.cancel();
  }

  readonly refresh=():void=>{
    const {enabled,staticView,seconds,autoOpen}=this.options();
    const spin=enabled&&!staticView&&!this.pose.revealed&&!this.pose.open&&!this.pose.manual&&!this.pointer&&this.visible&&!document.hidden;
    if(!spin){
      this.stop();
      this.paint();
      return;
    }
    if(this.animation)return;

    const start=this.pose.angle;
    const align=this.pose.remaining<.01;
    const delta=align?Math.round(start/360)*360-start:this.pose.remaining;
    if(align&&Math.abs(delta)<.01){
      this.pose.angle=0;
      this.pose.revealed=true;
      this.pose.open=autoOpen;
      this.paint();
      return;
    }

    const duration=align?Math.min(480,Math.max(180,Math.abs(delta)*3)):seconds*1000*delta/360;
    const rotate=(angle:number)=>`${this.pose.pitch?`rotateX(${this.pose.pitch}deg) `:''}rotateY(${angle}deg)`;
    const motion=this.rotator.animate(
      [{transform:rotate(start)},{transform:rotate(start+delta)}],
      {duration,fill:'both',easing:align?'ease-in-out':'linear'}
    );
    // WebKit can composite the mirrored lid through the nested 3D scene.
    // At the edge-on crossings the lid can be culled without affecting the case sides.
    const frame=(angle:number,offset:number)=>({opacity:rearHalf(angle)?0:1,offset,easing:'steps(1,end)'});
    const finish=start+delta;
    const boundaries:number[]=[];
    const min=Math.min(start,finish),max=Math.max(start,finish);
    for(let boundary=90+180*Math.ceil((min-90)/180);boundary<max;boundary+=180){
      if(boundary>min)boundaries.push(boundary);
    }
    if(delta<0)boundaries.reverse();
    const lid=this.stage.querySelector<HTMLElement>('.case-lid')!.animate([
      frame(start+Math.sign(delta)*.01,0),...boundaries.map(angle=>frame(angle+Math.sign(delta)*.01,(angle-start)/delta)),frame(finish,1)
    ],{duration,fill:'both',easing:align?'ease-in-out':'linear'});
    this.animation={motion,lid,start,delta,align};
    this.stage.dataset.rotating='true';
    this.stage.dataset.reveal=align?'align':'turn';
    motion.onfinish=()=>{
      if(this.animation?.motion!==motion)return;
      this.stop();
      this.refresh();
    };
  };

  private paint(): void {
    const staticView = this.options().staticView;
    this.paintAngle();
    this.stage.dataset.rotating=String(Boolean(this.animation));
    this.stage.dataset.reveal=this.pose.revealed?'done':'pending';
    this.stage.classList.toggle('case-static', staticView);
    this.stage.classList.toggle('case-open', this.pose.open);
    this.rotator.classList.toggle('is-open', this.pose.open);
    const toggle = this.stage.parentElement?.querySelector<HTMLButtonElement>('[data-open-case]');
    if (toggle) {
      toggle.textContent = this.pose.open ? 'Close case' : 'Open case';
      toggle.setAttribute('aria-pressed', String(this.pose.open));
    }
    this.stage.querySelector('.case-interaction')?.setAttribute('aria-pressed',String(this.pose.open));
  }

  private paintAngle():void {
    this.rotator.style.setProperty('--angle',`${this.pose.angle}deg`);
    this.rotator.style.setProperty('--case-pitch',`${this.pose.pitch??0}deg`);
    this.stage.dataset.rearHalf=String(!this.pose.open&&rearHalf(this.pose.angle));
  }

  pause(): void { this.pose.manual = true; this.refresh(); }

  resume(): void { if (this.pointer) return; this.pose.manual = false; this.refresh(); }

  rotate(delta: number): void {
    if (this.pose.open) return;
    this.pause();
    this.pose.angle += delta;
    this.paint();
  }

  tilt(amount:number):void{
    if(this.options().staticView)return;
    this.pause();
    this.pose.pitch=amount===0?0:Math.max(-55,Math.min(55,(this.pose.pitch??0)+amount));
    this.paint();
  }

  toggle(): void {
    this.stop();
    this.pose.revealed=true;
    this.pose.open=!this.pose.open;
    this.pose.angle=0;
    this.pose.pitch=0;
    this.refresh();
  }

  down(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.pointer) return;
    if(event.pointerType==='mouse')event.preventDefault();
    this.skipClick = false;
    this.pose.manual=false;
    this.pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,start:this.pose.angle,moved:false};
    this.refresh();
    this.pointer.start=this.pose.angle;
    this.mount.setPointerCapture(event.pointerId);
  }

  move(event: PointerEvent): void {
    const pointer=this.pointer;
    if (!pointer || pointer.id!==event.pointerId) return;
    const dx=event.clientX-pointer.x, dy=event.clientY-pointer.y;
    if(!pointer.moved && Math.hypot(dx,dy)<5)return;
    this.skipClick=true;
    if(!pointer.moved && Math.abs(dy)>Math.abs(dx))return;
    pointer.moved=true;
    if(this.pose.open || this.options().staticView)return;
    this.pose.angle=pointer.start+dx*.7;
    this.paintAngle();
  }

  readonly end = (event: PointerEvent):void => {
    if(this.pointer?.id!==event.pointerId)return;
    this.pointer=undefined;
    if(event.type!=='pointerup')this.skipClick=true;
    this.refresh();
    this.flushWaiters();
  };

  afterPointer(): Promise<void> | undefined {
    if(this.pointer)return new Promise(resolve=>this.releaseWaiters.push(resolve));
  }

  private flushWaiters():void {
    if(!this.releaseWaiters.length)return;
    const waiters=this.releaseWaiters.splice(0);
    window.setTimeout(()=>{for(const release of waiters)release();},0);
  }

  activate(): void {
    if (!this.skipClick) {
      this.toggle();
      if (!this.pose.open) this.resume();
    }
    this.skipClick = false;
  }

  destroy(): void {
    this.stop();
    this.mount.removeEventListener('lostpointercapture',this.end);
    this.flushWaiters();
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.refresh);
  }
}
