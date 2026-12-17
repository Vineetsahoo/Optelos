import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LandingMarkup } from './landing/LandingMarkup';
import { startPrism } from './landing/prism';
import './landing/landing.css';
import { useSmoothScroll } from '../hooks/useSmoothScroll';
import { useBackendStatus, statusText } from '../hooks/useBackendStatus';

gsap.registerPlugin(ScrollTrigger);

const POSTER_MS = 2800;

/** Splits text nodes into word spans so the heading can blur in word by word (CSS does the animation). */
function splitWords(h: Element) {
  let d = 0;
  const walk = (n: Node) => {
    [...n.childNodes].forEach((x) => {
      if (x.nodeType === 3) {
        const frag = document.createDocumentFragment();
        (x.textContent ?? '').split(/(\s+)/).forEach((w) => {
          if (!w.trim()) return frag.appendChild(document.createTextNode(w));
          const e = document.createElement('span');
          e.className = 'w';
          e.textContent = w;
          e.style.transitionDelay = `${d++ * 0.08}s`;
          frag.appendChild(e);
        });
        n.replaceChild(frag, x);
      } else walk(x);
    });
  };
  walk(h);
}

export function Landing({ onEnter }: { onEnter: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const backend = useBackendStatus(); // also wakes a sleeping free-tier server before sign-in

  // Scroll velocity speeds up the marquee rows, then eases back
  const rate = useRef({ v: 1 });
  const setRate = useCallback(() => {
    root.current?.querySelectorAll('.c-marq').forEach((m) => m.getAnimations().forEach((a) => (a.playbackRate = rate.current.v)));
  }, []);
  const onVelocity = useCallback(
    (v: number) => {
      gsap.to(rate.current, {
        v: 1 + Math.min(Math.abs(v) * 0.35, 5),
        duration: 0.25,
        overwrite: true,
        onUpdate: setRate,
        onComplete: () => void gsap.to(rate.current, { v: 1, duration: 1.2, onUpdate: setRate }),
      });
    },
    [setRate],
  );
  useSmoothScroll(onVelocity);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cleanups: Array<() => void> = [];

    // Hero background
    const canvas = el.querySelector<HTMLCanvasElement>('.x-prism');
    if (canvas) cleanups.push(startPrism(canvas, still));

    // Bench: seven checks, one visible pane (hover, focus or click picks)
    const bench = el.querySelector('#finds');
    const tabs = [...(bench?.querySelectorAll<HTMLElement>('.x-tab') ?? [])];
    const panes = [...(bench?.querySelectorAll('.x-pane') ?? [])];
    const pick = (i: number) => {
      tabs.forEach((t, n) => {
        t.classList.toggle('on', n === i);
        t.setAttribute('aria-pressed', String(n === i));
      });
      panes.forEach((p, n) => p.classList.toggle('on', n === i));
    };
    pick(0);
    tabs.forEach((t, i) => {
      const go = () => pick(i);
      (['click', 'pointerenter', 'focus'] as const).forEach((ev) => t.addEventListener(ev, go));
      cleanups.push(() => (['click', 'pointerenter', 'focus'] as const).forEach((ev) => t.removeEventListener(ev, go)));
    });

    // Posters: five stages, the open one rotates while the row is on screen
    const row = el.querySelector('.y-row');
    const cards = [...(row?.querySelectorAll<HTMLElement>('.y-card') ?? [])];
    if (row && cards.length) {
      let k = 0;
      let held = false;
      const open = (n: number) => {
        k = n;
        cards.forEach((c, i) => {
          c.classList.toggle('on', i === n);
          c.setAttribute('aria-expanded', String(i === n));
        });
      };
      open(0);
      cards.forEach((c, i) => {
        const hold = () => {
          held = true;
          open(i);
        };
        (['click', 'pointerenter', 'focus'] as const).forEach((ev) => c.addEventListener(ev, hold));
        cleanups.push(() => (['click', 'pointerenter', 'focus'] as const).forEach((ev) => c.removeEventListener(ev, hold)));
      });
      const leave = () => (held = false);
      row.addEventListener('pointerleave', leave);
      cleanups.push(() => row.removeEventListener('pointerleave', leave));
      if (!still) {
        const id = window.setInterval(() => {
          const b = row.getBoundingClientRect();
          if (!held && b.top < innerHeight && b.bottom > 0) open((k + 1) % cards.length);
        }, POSTER_MS);
        cleanups.push(() => window.clearInterval(id));
      }
    }

    // Headings: blur in word by word once, when 40% visible
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('seen');
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.4 },
    );
    el.querySelectorAll('.x-blur').forEach((h) => {
      splitWords(h);
      io.observe(h);
    });
    cleanups.push(() => io.disconnect());

    // GSAP: hero copy drifts up and fades as it leaves; guardrail tiles rise in one by one
    const ctx = gsap.context(() => {
      if (still) return;
      gsap.to('#top', {
        yPercent: -12,
        opacity: 0.2,
        ease: 'none',
        scrollTrigger: { trigger: '#top', start: 'top top+=80', end: 'bottom top', scrub: true },
      });
      gsap.from('#guards .c-tile', {
        y: 60,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.12,
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '#guards .c-big', start: 'top 80%', once: true },
      });
    }, el);
    cleanups.push(() => ctx.revert());

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return (
    <div ref={root}>
      <LandingMarkup onEnter={onEnter} status={statusText(backend)} />
    </div>
  );
}
