import { initialCaseAngle } from './caseGeometry.ts';

export interface CasePose { angle: number; open: boolean; manual: boolean }

export class CaseMotion {
  private animation?: Animation;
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
    private options: () => {enabled: boolean; staticView: boolean; seconds: number}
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

  private get duration(): number { return this.options().seconds * 1000; }

  private stop(): void {
    if (!this.animation) return;
    const duration = Number(this.animation.effect?.getTiming().duration) || this.duration;
    const elapsed = Number(this.animation.currentTime ?? 0) % duration;
    this.pose.angle = (this.pose.angle + 360 * elapsed / duration) % 360;
    this.animation.cancel();
    this.animation = undefined;
  }

  readonly refresh = (): void => {
    const {enabled, staticView} = this.options();
    const spin = enabled && !staticView && !this.pose.open && !this.pose.manual && !this.pointer && this.visible && !document.hidden;
    if (spin && !this.animation) {
      this.paint();
      this.animation = this.rotator.animate(
        [{transform:`rotateY(${this.pose.angle}deg)`}, {transform:`rotateY(${this.pose.angle + 360}deg)`}],
        {duration: this.duration, iterations: Infinity}
      );
    } else if (!spin) {
      this.stop();
      this.paint();
    }
    this.stage.dataset.rotating = String(Boolean(this.animation));
  };

  private paint(): void {
    const staticView = this.options().staticView;
    this.rotator.style.setProperty('--angle', `${this.pose.open ? -14 : this.pose.angle}deg`);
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

  pause(): void { this.pose.manual = true; this.refresh(); }

  resume(): void { if (this.pointer) return; this.pose.manual = false; this.refresh(); }

  rotate(delta: number): void {
    if (this.pose.open) return;
    this.pause();
    this.pose.angle += delta;
    this.paint();
  }

  toggle(): void {
    this.pause();
    this.pose.open = !this.pose.open;
    if(!this.pose.open) this.pose.angle = initialCaseAngle;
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
    this.rotator.style.setProperty('--angle',`${this.pose.angle}deg`);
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
