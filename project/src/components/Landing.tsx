import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight } from 'lucide-react';
import { Logo } from './ui/Logo';
import { Wordmark } from './ui/Wordmark';

gsap.registerPlugin(ScrollTrigger);

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const tiles = [
  { name: 'Idle compute', note: 'Instances sitting near 0% CPU', from: '#FF5B1F', to: '#FFB454' },
  { name: 'Orphaned disks', note: 'Volumes with no instance attached', from: '#F3EBB5', to: '#FF8A57' },
  { name: 'Oversized databases', note: 'Capacity far above real use', from: '#FF7468', to: '#FF5B1F' },
  { name: 'Old snapshots', note: 'Backups nobody restores from', from: '#6FE3B0', to: '#F3EBB5' },
  { name: 'Unused IPs', note: 'Reserved addresses billed for nothing', from: '#FFB454', to: '#FF7468' },
  { name: 'Commitment gaps', note: 'Steady workloads on on-demand rates', from: '#FF8A57', to: '#6FE3B0' },
  { name: 'Dev left running', note: 'Non-prod active outside work hours', from: '#F3EBB5', to: '#FF5B1F' },
];

const steps = [
  { n: '01', t: 'Connect', d: 'Add AWS, Azure or Google Cloud. One inventory instead of three consoles.' },
  { n: '02', t: 'Find', d: 'Resources are checked for idle, oversized and orphaned spend, then ranked by impact.' },
  { n: '03', t: 'Review', d: 'Each recommendation shows its reasoning, risks and confidence before you touch anything.' },
  { n: '04', t: 'Apply', d: 'Generate an Ansible playbook for the change and apply it. Role permissions decide who can.' },
];

function Tile({ t }: { t: (typeof tiles)[number] }) {
  return (
    <li
      className="relative flex h-72 w-56 shrink-0 flex-col justify-between overflow-hidden rounded-[28px] p-5 text-void sm:w-64"
      style={{ background: `linear-gradient(155deg, ${t.from}, ${t.to})` }}
    >
      <Logo className="h-12 w-12 opacity-80" />
      <div>
        <p className="font-display text-2xl font-semibold leading-none tracking-tight">{t.name}</p>
        <p className="mt-2 text-sm leading-snug opacity-75">{t.note}</p>
      </div>
    </li>
  );
}

export function Landing({ onEnter }: { onEnter: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (reduced()) return;
    let tick: (() => void) | null = null;
    const ctx = gsap.context(() => {
      // Hero: one orchestrated entrance
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
      tl.from('[data-line] > span', { yPercent: 110, duration: 1.1, stagger: 0.12 })
        .from('[data-hero-fade]', { opacity: 0, y: 16, duration: 0.8, stagger: 0.08 }, '-=0.6')
        .from('[data-nav]', { opacity: 0, y: -16, duration: 0.8 }, 0.1)
        .fromTo('[data-draw]', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2, ease: 'power3.inOut' }, 0.2)
        .from('[data-dot]', { opacity: 0, scale: 0.4, transformOrigin: '50% 50%', duration: 0.9, stagger: 0.25, ease: 'back.out(2)' }, 1.4);

      // Marquee rows run in opposite directions; scroll speed pushes them
      const rows = gsap.utils.toArray<HTMLElement>('[data-row]');
      const anims = rows.map((el, i) =>
        gsap.fromTo(el, { xPercent: i % 2 ? -50 : 0 }, { xPercent: i % 2 ? 0 : -50, duration: 45, ease: 'none', repeat: -1 })
      );
      let target = 1;
      ScrollTrigger.create({ onUpdate: (self) => { target = 1 + Math.min(Math.abs(self.getVelocity()) / 400, 6); } });
      tick = () => {
        target += (1 - target) * 0.05;
        anims.forEach((an) => an.timeScale(an.timeScale() + (target - an.timeScale()) * 0.08));
      };
      gsap.ticker.add(tick);

      // Keyword stack: the centred word is crisp, the rest blur
      const words = gsap.utils.toArray<HTMLElement>('[data-word]');
      const focus = (idx: number) =>
        words.forEach((w, i) =>
          gsap.to(w, { filter: `blur(${i === idx ? 0 : 10}px)`, opacity: i === idx ? 1 : 0.55, duration: 0.5, ease: 'power3.out', overwrite: true })
        );
      focus(0);
      ScrollTrigger.create({
        trigger: '[data-stack]', start: 'top top', end: 'bottom bottom',
        onUpdate: (self) => focus(Math.min(words.length - 1, Math.floor(self.progress * words.length))),
      });

      // Steps: the line fills as you read
      gsap.fromTo('[data-fill]', { scaleY: 0 }, {
        scaleY: 1, ease: 'none', transformOrigin: 'top',
        scrollTrigger: { trigger: '[data-steps]', start: 'top 70%', end: 'bottom 70%', scrub: true },
      });
      gsap.utils.toArray<HTMLElement>('[data-step]').forEach((el) =>
        gsap.from(el, { opacity: 0, x: 24, duration: 0.8, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 80%' } })
      );

      // Cards
      gsap.from('[data-card]', {
        opacity: 0, y: 40, duration: 0.9, ease: 'expo.out', stagger: 0.12,
        scrollTrigger: { trigger: '[data-cards]', start: 'top 80%' },
      });

      // Magnetic CTA (fine pointers only)
      const mm = gsap.matchMedia();
      mm.add('(hover: hover) and (pointer: fine)', () => {
        const wrap = root.current!.querySelector<HTMLElement>('[data-magnet]');
        if (!wrap) return;
        const btn = wrap.firstElementChild as HTMLElement;
        const xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3' });
        const yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3' });
        const move = (e: PointerEvent) => {
          const r = wrap.getBoundingClientRect();
          xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
          yTo((e.clientY - (r.top + r.height / 2)) * 0.25);
        };
        const leave = () => { xTo(0); yTo(0); };
        wrap.addEventListener('pointermove', move);
        wrap.addEventListener('pointerleave', leave);
        return () => { wrap.removeEventListener('pointermove', move); wrap.removeEventListener('pointerleave', leave); };
      });
    }, root);
    return () => { if (tick) gsap.ticker.remove(tick); ctx.revert(); };
  }, []);

  // Cursor spotlight on cards (CSS vars, no layout)
  const spot = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`);
  };

  const cardClass =
    'group relative overflow-hidden rounded-3xl border border-line bg-surface p-6 [background-image:radial-gradient(320px_circle_at_var(--x,50%)_var(--y,-20%),rgba(255,91,31,0.16),transparent_60%)]';

  return (
    <div ref={root} className="relative overflow-x-clip bg-void text-fg">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ember focus:px-4 focus:py-2 focus:text-void">
        Skip to content
      </a>

      <header data-nav className="fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        <nav aria-label="Primary" className="flex items-center gap-1 rounded-full border border-line bg-void/70 p-1.5 pl-4 backdrop-blur-xl">
          <span className="mr-3 flex items-center text-ember"><Wordmark className="h-4" /></span>
          <a href="#how" className="hidden rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg sm:block">How it works</a>
          <a href="#found" className="hidden rounded-full px-3 py-1.5 text-sm text-muted transition-colors hover:text-fg sm:block">What it finds</a>
          <button onClick={onEnter} className="btn btn-primary ml-1 px-4 py-1.5">Sign in</button>
        </nav>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="grain relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden px-5 pb-14 pt-32 sm:px-10">
          <div aria-hidden="true" className="absolute inset-0 -z-10">
            <div className="drift-a absolute -left-1/4 top-1/4 h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(circle,#FF5B1F_0%,rgba(255,91,31,0)_62%)] opacity-70" />
            <div className="drift-b absolute -right-1/4 -top-1/4 h-[60vmax] w-[60vmax] rounded-full bg-[radial-gradient(circle,#FFB454_0%,rgba(255,180,84,0)_60%)] opacity-40" />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-void to-transparent" />
          </div>

          <svg aria-hidden="true" viewBox="0 0 32 32" className="pointer-events-none absolute -right-[4vw] top-24 -z-0 hidden aspect-square h-[58vh] sm:block" fill="none">
            <path data-draw pathLength={1} strokeDasharray={1} d="M26.76 13.71A11 11 0 1 1 18.29 5.24" stroke="#F2EFE9" strokeOpacity="0.6" strokeWidth="1.2" strokeLinecap="round" />
            <circle data-dot cx="16" cy="16" r="3.6" fill="#FF5B1F" />
            <circle data-dot cx="23.78" cy="8.22" r="2.4" fill="#FF5B1F" />
          </svg>

          <h1 className="font-display text-[clamp(3rem,11vw,10.5rem)] font-semibold leading-[0.9] tracking-[-0.04em]">
            <span data-line className="block overflow-hidden pb-[0.08em]"><span className="block">Cut the</span></span>
            <span data-line className="block overflow-hidden pb-[0.08em]"><span className="block">cloud <span className="serif-i text-butter">bill.</span></span></span>
            <span data-line className="block overflow-hidden pb-[0.08em]"><span className="block text-fg/45">Keep the speed.</span></span>
          </h1>

          <div className="mt-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <p data-hero-fade className="max-w-md text-lg text-fg/75">
              Optelos reads your AWS, Azure and Google Cloud inventory, ranks what to change by savings, and writes the playbook for each change.
            </p>
            <div data-hero-fade className="flex flex-wrap items-center gap-3">
              <button onClick={onEnter} className="btn btn-primary gap-3 whitespace-nowrap py-2.5 pl-6 pr-2 text-base">
                Open the demo
                <span className="grid h-9 w-9 place-items-center rounded-full bg-void text-ember"><ArrowUpRight className="h-4 w-4" aria-hidden="true" /></span>
              </button>
              <a href="#how" className="btn btn-quiet whitespace-nowrap py-3 text-base">See how it works</a>
            </div>
          </div>
        </section>

        {/* What it finds */}
        <section id="found" aria-labelledby="found-h" className="py-24">
          <h2 id="found-h" className="mx-auto max-w-4xl px-5 text-center font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Seven places the bill <span className="serif-i text-ember">quietly</span> grows
          </h2>
          <div className="mt-16 space-y-4 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
            {[0, 1].map((r) => {
              const list = r ? [...tiles.slice(3), ...tiles.slice(0, 3)] : tiles;
              return (
                <ul key={r} data-row className="flex w-max gap-4" aria-hidden={r === 1}>
                  {[...list, ...list].map((t, i) => <Tile key={`${r}-${i}`} t={t} />)}
                </ul>
              );
            })}
          </div>
        </section>

        {/* Keyword stack */}
        <section data-stack aria-label="Supported clouds" className="relative h-[260vh]">
          <div className="sticky top-0 flex h-screen flex-col items-center justify-center gap-2 px-5 text-center">
            <p className="mb-4 text-sm text-muted">One inventory across</p>
            {['AWS', 'Azure', 'Google Cloud'].map((w) => (
              <p key={w} data-word className="font-display text-[clamp(3.5rem,13vw,11rem)] font-semibold leading-[0.95] tracking-[-0.04em]">{w}</p>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" aria-labelledby="how-h" className="mx-auto max-w-5xl px-5 py-24 sm:px-10">
          <h2 id="how-h" className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            From inventory to <span className="serif-i text-butter">applied</span> change
          </h2>
          <ol data-steps className="relative mt-16 space-y-14 pl-10 sm:pl-20">
            <span aria-hidden="true" className="absolute bottom-2 left-3 top-2 w-px bg-line sm:left-6" />
            <span aria-hidden="true" data-fill className="absolute bottom-2 left-3 top-2 w-px bg-ember sm:left-6" />
            {steps.map((s) => (
              <li key={s.n} data-step className="relative">
                <span className="mb-2 block font-mono text-sm text-ember">#{s.n}</span>
                <h3 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">{s.t}</h3>
                <p className="mt-3 max-w-xl text-lg text-fg/70">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Product fragments */}
        <section aria-label="Inside the product" className="mx-auto max-w-6xl px-5 pb-24 sm:px-10">
          <div data-cards className="grid gap-4 md:grid-cols-3">
            <article data-card onPointerMove={spot} className={cardClass}>
              <h3 className="font-display text-xl font-semibold">Ranked savings</h3>
              <p className="mt-1 text-sm text-muted">Every recommendation, biggest first.</p>
              <ul className="mt-6 space-y-3" aria-label="Sample recommendations">
                {[['Rightsize idle compute', 86], ['Delete orphaned volumes', 54], ['Move to reserved capacity', 38]].map(([n, w]) => (
                  <li key={n as string}>
                    <p className="text-sm">{n}</p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-ember" style={{ width: `${w}%` }} /></div>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs text-muted">Sample data</p>
            </article>

            <article data-card onPointerMove={spot} className={cardClass}>
              <h3 className="font-display text-xl font-semibold">Playbook per change</h3>
              <p className="mt-1 text-sm text-muted">Ansible, ready to review.</p>
              <pre className="mt-6 overflow-x-auto rounded-xl bg-void p-4 font-mono text-xs leading-relaxed text-fg/80"><code>{`# azure-reserved-instances.yml
- hosts: azure
  tasks:
    - name: Purchase reservation
      azure_rm_reservation:
        term: 1y`}</code></pre>
            </article>

            <article data-card onPointerMove={spot} className={cardClass}>
              <h3 className="font-display text-xl font-semibold">Roles that hold</h3>
              <p className="mt-1 text-sm text-muted">Enforced on the server, not the screen.</p>
              <dl className="mt-6 divide-y divide-line text-sm">
                {[['Viewer', 'Read only'], ['Analyst', 'Approve, sync, generate'], ['Manager', 'Also apply changes'], ['Admin', 'Everything']].map(([a, b]) => (
                  <div key={a} className="flex justify-between gap-4 py-2.5"><dt className="font-medium">{a}</dt><dd className="text-right text-muted">{b}</dd></div>
                ))}
              </dl>
            </article>
          </div>
        </section>

        {/* CTA */}
        <section className="grain relative isolate overflow-hidden px-5 py-28 text-center sm:px-10">
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-full bg-[radial-gradient(60%_80%_at_50%_100%,rgba(255,91,31,0.55),transparent)]" />
          <div aria-hidden="true" className="spin-slow mx-auto mb-8 h-32 w-32 text-fg/80">
            <svg viewBox="0 0 120 120" className="h-full w-full">
              <defs><path id="circ" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" /></defs>
              <text fontSize="11" letterSpacing="3.2" fill="currentColor" className="font-mono">
                <textPath href="#circ">SAMPLE DATA • NO CLOUD ACCOUNT NEEDED •</textPath>
              </text>
              <g transform="translate(36 36) scale(1.5)" stroke="none">
                <path d="M26.76 13.71A11 11 0 1 1 18.29 5.24" stroke="#FF5B1F" strokeWidth="6" strokeLinecap="round" fill="none" />
                <circle cx="16" cy="16" r="3.6" fill="#FF5B1F" />
                <circle cx="23.78" cy="8.22" r="2.4" fill="#FF5B1F" />
              </g>
            </svg>
          </div>
          <h2 className="mx-auto max-w-3xl font-display text-5xl font-semibold leading-[1] tracking-tight sm:text-7xl">
            Try it on sample data, <span className="serif-i text-butter">right now.</span>
          </h2>
          <div data-magnet className="mt-10 inline-block p-6">
            <button onClick={onEnter} className="btn btn-primary gap-3 py-3 pl-7 pr-2.5 text-lg">
              Sign in to the demo
              <span className="grid h-10 w-10 place-items-center rounded-full bg-void text-ember"><ArrowUpRight className="h-5 w-5" aria-hidden="true" /></span>
            </button>
          </div>
        </section>
      </main>

      <footer className="flex flex-col gap-2 border-t border-line px-5 py-8 text-sm text-muted sm:flex-row sm:justify-between sm:px-10">
        <p>Optelos is a demo build. Figures shown are sample data.</p>
        <a href="https://github.com/Vineetsahoo/Optelos" className="underline-offset-4 hover:text-fg hover:underline">Source on GitHub</a>
      </footer>
    </div>
  );
}
