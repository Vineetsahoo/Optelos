import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

/**
 * Inertial scrolling (Lenis) driven by the GSAP ticker so ScrollTrigger and velocity effects stay in step.
 * `onVelocity` (keep it stable, e.g. useCallback) receives the scroll velocity on every scroll event. Off for reduced motion.
 */
export function useSmoothScroll(onVelocity?: (v: number) => void) {
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ lerp: 0.09, anchors: true });
    lenis.on('scroll', (l: Lenis) => {
      ScrollTrigger.update();
      onVelocity?.(l.velocity);
    });
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, [onVelocity]);
}
