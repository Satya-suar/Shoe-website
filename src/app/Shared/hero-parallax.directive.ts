import { Directive, ElementRef, NgZone, OnDestroy, OnInit, inject } from '@angular/core';

/**
 * Makes the hero react to the cursor.
 * It writes four CSS variables on the host element:
 *   --mx, --my   cursor position from -1 to 1 (smoothed), used for parallax / tilt
 *   --px, --py   cursor position in px inside the hero, used for the light that follows the cursor
 *
 * Usage:  <section class="hero" appHeroParallax> ... </section>
 */
@Directive({
  selector: '[appHeroParallax]',
  standalone: true
})
export class HeroParallaxDirective implements OnInit, OnDestroy {

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private zone = inject(NgZone);

  private targetX = 0;
  private targetY = 0;
  private currentX = 0;
  private currentY = 0;
  private frame = 0;

  private readonly ease = 0.08; // lower = smoother / slower

  ngOnInit(): void {

    // no cursor effect for people who asked for reduced motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    // run outside Angular so mouse moves do not trigger change detection
    this.zone.runOutsideAngular(() => {
      this.host.addEventListener('pointermove', this.onMove, { passive: true });
      this.host.addEventListener('pointerleave', this.onLeave, { passive: true });
    });
  }

  ngOnDestroy(): void {
    this.host.removeEventListener('pointermove', this.onMove);
    this.host.removeEventListener('pointerleave', this.onLeave);
    cancelAnimationFrame(this.frame);
  }

  private onMove = (event: PointerEvent): void => {
    const rect = this.host.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    this.targetX = (x / rect.width - 0.5) * 2;   // -1 .. 1
    this.targetY = (y / rect.height - 0.5) * 2;

    this.host.style.setProperty('--px', x + 'px');
    this.host.style.setProperty('--py', y + 'px');

    this.start();
  };

  private onLeave = (): void => {
    this.targetX = 0;
    this.targetY = 0;
    this.start();
  };

  private start(): void {
    if (!this.frame) {
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    this.currentX += (this.targetX - this.currentX) * this.ease;
    this.currentY += (this.targetY - this.currentY) * this.ease;

    this.host.style.setProperty('--mx', this.currentX.toFixed(4));
    this.host.style.setProperty('--my', this.currentY.toFixed(4));

    const settled =
      Math.abs(this.targetX - this.currentX) < 0.001 &&
      Math.abs(this.targetY - this.currentY) < 0.001;

    // stop the loop once the movement has settled (saves battery)
    this.frame = settled ? 0 : requestAnimationFrame(this.tick);
  };
}