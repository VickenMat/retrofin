import { initialCaseAngle } from './caseGeometry.ts';

export interface CasePose { angle: number; open: boolean; manual: boolean }

export class CaseMotion {
  private animation?: Animation;
  private observer: IntersectionObserver;
  private visible = false;
  private pointer?: {id: number; x: number; y: number; start: number; moved: boolean};
  private skipClick = false;

  constructor(
    private stage: HTMLElement,
    private rotator: HTMLElement,
    readonly pose: CasePose,
    private options: () => {enabled: boolean; staticView: boolean; seconds: number}
  ) {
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
    const elapsed = Number(this.animation.currentTime ?? 0) % this.duration;
    this.pose.angle += 360 * elapsed / this.duration;
    this.animation.cancel();
    this.animation = undefined;
  }

  readonly refresh = (): void => {
    const {enabled, staticView} = this.options();
    const spin = enabled && !staticView && !this.pose.open && !this.pose.manual && this.visible && !document.hidden;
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
    this.rotator.style.setProperty('--angle', `${this.pose.open ? -14 : staticView && !this.pose.manual ? 0 : this.pose.angle}deg`);
    this.stage.classList.toggle('case-static', staticView);
    this.stage.classList.toggle('case-open', this.pose.open);
    this.rotator.classList.toggle('is-open', this.pose.open);
    const toggle = this.stage.querySelector<HTMLButtonElement>('[data-open-case]');
    if (toggle) {
      toggle.textContent = this.pose.open ? 'Close case' : 'Open case';
      toggle.setAttribute('aria-pressed', String(this.pose.open));
    }
    const resume = this.stage.querySelector<HTMLButtonElement>('[data-resume-case]');
    if (resume) resume.hidden = !this.pose.manual || this.pose.open || staticView || !this.options().enabled;
  }

  pause(): void { this.pose.manual = true; this.refresh(); }

  resume(): void { this.pose.manual = false; this.refresh(); }

  rotate(delta: number): void {
    if (this.pose.open) return;
    this.pause();
    this.pose.angle += delta;
    this.paint();
  }

  toggle(): void {
    this.pause();
    this.pose.open = !this.pose.open;
    this.pose.angle = this.pose.open ? -14 : initialCaseAngle;
    this.refresh();
  }

  down(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;
    this.skipClick = false;
    this.pause();
    this.pointer = {id:event.pointerId, x:event.clientX, y:event.clientY, start:this.pose.angle, moved:false};
  }

  move(event: PointerEvent): void {
    const p = this.pointer;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.moved && (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(dy))) return;
    if (!p.moved) this.rotator.setPointerCapture(event.pointerId);
    p.moved = this.skipClick = true;
    if (this.pose.open || this.options().staticView) return;
    this.pose.angle = p.start + dx * 0.7;
    this.paint();
  }

  end(event: PointerEvent): void {
    if (this.pointer?.id === event.pointerId) this.pointer = undefined;
  }

  activate(): void {
    if (!this.skipClick) this.toggle();
    this.skipClick = false;
  }

  destroy(): void {
    this.stop();
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.refresh);
  }
}
