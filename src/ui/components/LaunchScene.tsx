import { useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react';
import { createRng } from '../../core/drill/rng';

/**
 * "Launch morning" scenery: a stylized low-poly launch site at dawn (or the night before, in the dark theme).
 * Dependency-free: layered inline SVG placed at different depths with CSS 3D transforms (translateZ + compensating scale
 * inside one perspective). Moving the pointer moves the perspective origin, so far layers shift more than near ones:
 * real parallax, composited on the GPU, no layout work. Every colour comes from --sc-* tokens (both themes).
 *
 * Decorative only (aria-hidden). Reduced motion: static, no parallax, final animation state. Paused while the tab is
 * hidden or the scene is off screen. Ambient cloud drift ticks 4 times a second (sub-pixel steps), not every frame. Simplified at <= 600px (no rays, fewer clouds).
 *
 * Readiness story: the four lamps on the tower mirror the four judge lamps; a "ready" verdict ignites the engine and the
 * rocket lifts off the pad once; otherwise it holds on the pad with amber or red beacons.
 */
export type SceneLamp = 'off' | 'pass' | 'warn' | 'fail';
export type SceneState = 'idle' | 'ready' | 'hold-warn' | 'hold-fail';
export interface LaunchSceneProps {
  variant: 'hero' | 'compact';
  lamps?: readonly SceneLamp[];
  state?: SceneState;
}

/* ----------------------------- geometry (computed once) ----------------------------- */

interface Facet { d: string; tone: 'l' | 's'; o: number }
interface Ridge { base: string; facets: Facet[] }

const W = 1600;
const f = (n: number): string => n.toFixed(1);
const tri = (a: [number, number], b: [number, number], c: [number, number]): string => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}L${f(c[0])} ${f(c[1])}Z`;

/** A low-poly mountain range: alternating peaks and valleys, each peak split into lit (sun side) and shaded facets. */
function ridge(seed: number, H: number, peaks: number, minPeak: number, maxPeak: number, valley: number): Ridge {
  const rnd = createRng(seed);
  const n = peaks * 2;
  const step = (W + 200) / n;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const x = -100 + i * step + (i > 0 && i < n ? (rnd() - 0.5) * step * 0.5 : 0);
    const isPeak = i % 2 === 1;
    const h = isPeak ? minPeak + rnd() * (maxPeak - minPeak) : valley * (0.4 + rnd() * 0.6);
    pts.push([x, H - h]);
  }
  const base = `M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}L${W + 100} ${H}L-100 ${H}Z`;
  const facets: Facet[] = [];
  const spines: Array<[number, number]> = [];
  for (let i = 1; i < n; i += 2) {
    const L = pts[i - 1] as [number, number];
    const P = pts[i] as [number, number];
    const R = pts[i + 1] as [number, number];
    const s: [number, number] = [P[0] + (rnd() - 0.5) * step * 0.35, P[1] + (H - P[1]) * (0.5 + rnd() * 0.2)];
    const m: [number, number] = [P[0] + (s[0] - P[0]) * 0.45 + (rnd() - 0.5) * 14, P[1] + (s[1] - P[1]) * 0.45];
    spines.push(s);
    // sun side is to the right: right faces are lit, left faces in shade
    facets.push({ d: tri(L, P, m), tone: 's', o: 0.55 + rnd() * 0.4 });
    facets.push({ d: tri(L, m, s), tone: 's', o: 0.25 + rnd() * 0.35 });
    facets.push({ d: tri(P, R, m), tone: 'l', o: 0.6 + rnd() * 0.4 });
    facets.push({ d: tri(m, R, s), tone: 'l', o: 0.3 + rnd() * 0.35 });
  }
  for (let k = 0; k + 1 < spines.length; k++) {
    const a = spines[k] as [number, number];
    const b = spines[k + 1] as [number, number];
    const v = pts[2 * k + 2] as [number, number];
    facets.push({ d: tri(a, v, b), tone: rnd() > 0.5 ? 'l' : 's', o: 0.12 + rnd() * 0.22 });
  }
  return { base, facets };
}

const RANGES: ReadonlyArray<{ key: string; H: number; ridge: Ridge }> = [
  { key: 'm1', H: 300, ridge: ridge(11, 300, 5, 190, 290, 140) },
  { key: 'm2', H: 240, ridge: ridge(23, 240, 7, 120, 210, 90) },
  { key: 'm3', H: 170, ridge: ridge(37, 170, 9, 70, 140, 50) },
  { key: 'm4', H: 110, ridge: ridge(41, 110, 6, 40, 90, 24) },
];

const STARS: ReadonlyArray<[number, number, number]> = (() => {
  const rnd = createRng(7);
  return Array.from({ length: 90 }, () => [rnd() * W, rnd() * 360, 0.5 + rnd() * 1.0] as [number, number, number]);
})();

/** A flat-bottomed stylized cloud built from overlapping circles. */
function Cloud({ x, y, s, flip = false }: { x: number; y: number; s: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} className="jr-scene__cloud">
      <ellipse cx="0" cy="0" rx="92" ry="22" className="jr-scene__cloud-shade" />
      <circle cx="-48" cy="-14" r="26" />
      <circle cx="-12" cy="-30" r="36" />
      <circle cx="30" cy="-20" r="28" />
      <circle cx="62" cy="-8" r="18" />
      <rect x="-80" y="-14" width="160" height="16" rx="8" />
    </g>
  );
}

/* ----------------------------- the launch site (tower, rocket, pad) ----------------------------- */

function Site({ uid, lamps, state }: { uid: string; lamps: readonly SceneLamp[]; state: SceneState }) {
  const lampY = [96, 134, 172, 210];
  const beacon: SceneLamp = state === 'ready' ? 'pass' : state === 'hold-warn' ? 'warn' : state === 'hold-fail' ? 'fail' : 'off';
  return (
    <svg className="jr-scene__site-svg" viewBox="0 0 220 380" preserveAspectRatio="xMidYMax meet" focusable="false">
      <defs>
        <linearGradient id={`body-${uid}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--sc-rocket-shade)' }} />
          <stop offset="0.38" style={{ stopColor: 'var(--sc-rocket)' }} />
          <stop offset="0.78" style={{ stopColor: 'var(--sc-rocket)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-sky-3)' }} />
        </linearGradient>
        <linearGradient id={`nose-${uid}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--jr-brass-600)' }} />
          <stop offset="0.45" style={{ stopColor: 'var(--jr-brass-300)' }} />
          <stop offset="0.8" style={{ stopColor: 'var(--jr-brass-200)' }} />
          <stop offset="1" style={{ stopColor: 'var(--jr-brass-400)' }} />
        </linearGradient>
        <linearGradient id={`steel-${uid}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--sc-steel-dark)' }} />
          <stop offset="0.6" style={{ stopColor: 'var(--sc-steel)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-steel-lit)' }} />
        </linearGradient>
        <linearGradient id={`flame-${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sc-flame-0)' }} />
          <stop offset="0.35" style={{ stopColor: 'var(--sc-flame-1)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-flame-2)', stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={`trail-${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sc-steam)', stopOpacity: 0.9 }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-steam)', stopOpacity: 0 }} />
        </linearGradient>
        <radialGradient id={`glow-${uid}`}>
          <stop offset="0" style={{ stopColor: 'var(--sc-flame-1)', stopOpacity: 0.75 }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-flame-1)', stopOpacity: 0 }} />
        </radialGradient>
      </defs>

      {/* contact shadow on the ground */}
      <ellipse cx="112" cy="362" rx="104" ry="9" className="jr-scene__contact" />

      {/* pad: a concrete platform with a flame trench */}
      <path d="M14 346 L206 346 L214 362 L6 362 Z" className="jr-scene__pad-side" />
      <path d="M20 336 L200 336 L206 346 L14 346 Z" className="jr-scene__pad" />
      <rect x="118" y="336" width="34" height="10" rx="2" className="jr-scene__trench" />

      {/* tower: two steel rails with cross bracing, a mast and a beacon */}
      <g className="jr-scene__tower">
        <rect x="34" y="52" width="6" height="284" fill={`url(#steel-${uid})`} />
        <rect x="64" y="52" width="6" height="284" fill={`url(#steel-${uid})`} />
        <g className="jr-scene__brace">
          {Array.from({ length: 10 }, (_, i) => {
            const y0 = 56 + i * 28;
            return <path key={i} d={`M40 ${y0}L64 ${y0 + 28}M64 ${y0}L40 ${y0 + 28}M38 ${y0}H66`} />;
          })}
        </g>
        <rect x="30" y="46" width="44" height="8" rx="2" className="jr-scene__cap" />
        <rect x="50" y="14" width="4" height="34" className="jr-scene__mast" />
        <g className="jr-scene__beacon" data-lamp={beacon}>
          <circle cx="52" cy="12" r="15" className="jr-scene__lamp-glow" /><circle cx="52" cy="12" r="9" className="jr-scene__lamp-glow" />
          <circle cx="52" cy="12" r="5" className="jr-scene__lamp-core" />
        </g>
        {/* the four judge lamps on a status board */}
        <rect x="74" y="84" width="22" height="140" rx="5" className="jr-scene__board" />
        {lampY.map((y, i) => (
          <g key={y} className="jr-scene__lamp" data-lamp={lamps[i] ?? 'off'} style={{ animationDelay: `${0.35 + i * 0.18}s` }}>
            <circle cx="85" cy={y} r="15" className="jr-scene__lamp-glow" /><circle cx="85" cy={y} r="10" className="jr-scene__lamp-glow" />
            <circle cx="85" cy={y} r="6" className="jr-scene__lamp-core" />
          </g>
        ))}
      </g>

      {/* service arms (swing away before lift-off) */}
      <g className="jr-scene__arm jr-scene__arm--hi"><rect x="96" y="128" width="38" height="5" rx="1.5" /></g>
      <g className="jr-scene__arm jr-scene__arm--lo"><rect x="96" y="248" width="38" height="5" rx="1.5" /></g>

      {/* launch mount */}
      <path d="M128 336 L134 318 L178 318 L184 336 Z" className="jr-scene__mount" />

      {/* steam (billows on ignition) */}
      <g className="jr-scene__steam">
        <circle cx="120" cy="340" r="16" /><circle cx="146" cy="334" r="20" /><circle cx="176" cy="340" r="15" />
        <circle cx="100" cy="346" r="11" /><circle cx="196" cy="346" r="11" />
      </g>

      {/* rocket: an original design, no markings */}
      <g className="jr-scene__rocket">
        <rect x="149" y="300" width="14" height="136" fill={`url(#trail-${uid})`} className="jr-scene__trail" />
        <ellipse cx="156" cy="320" rx="58" ry="70" fill={`url(#glow-${uid})`} className="jr-scene__glow" />
        <g className="jr-scene__flame"><path d="M144 304 Q156 410 168 304 Z" fill={`url(#flame-${uid})`} /><path d="M150 304 Q156 352 162 304 Z" className="jr-scene__flame-core" /></g>
        <path d="M147 290 L165 290 L169 306 L143 306 Z" fill={`url(#steel-${uid})`} />
        <path d="M134 258 L118 300 L118 308 L136 296 Z" className="jr-scene__fin" />
        <path d="M178 258 L194 300 L194 308 L176 296 Z" className="jr-scene__fin jr-scene__fin--lit" />
        <rect x="134" y="112" width="44" height="182" rx="3" fill={`url(#body-${uid})`} />
        <path d="M134 116 C134 82 146 58 156 40 C166 58 178 82 178 116 Z" fill={`url(#nose-${uid})`} />
        <rect x="134" y="116" width="44" height="5" className="jr-scene__band" />
        <rect x="134" y="226" width="44" height="3" className="jr-scene__seam" />
        <circle cx="156" cy="150" r="8" className="jr-scene__port-rim" />
        <circle cx="156" cy="150" r="5.5" className="jr-scene__port" />
        <path d="M152.5 146.5 a5 5 0 0 1 5 -1.6" className="jr-scene__port-glint" />
        <path d="M150 300 L150 318 M162 300 L162 318" className="jr-scene__clamp" />
      </g>
    </svg>
  );
}

/* ----------------------------- the scene ----------------------------- */

const DEPTH = { sun: 520, stars: 520, cloudsFar: 420, m1: 360, m2: 260, m3: 170, cloudsNear: 120, m4: 80, ground: 0, site: 0, wisps: -60 } as const;

export function LaunchScene({ variant, lamps = ['off', 'off', 'off', 'off'], state = 'idle' }: LaunchSceneProps) {
  const ref = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  useParallax(ref);
  const layer = (z: number) => ({ '--z': String(z) }) as CSSProperties;
  return (
    <div ref={ref} className={`jr-scene jr-scene--${variant}`} data-state={state} aria-hidden="true">
      <div className="jr-scene__sky" />
      <div className="jr-scene__layer jr-scene__stars" style={layer(DEPTH.stars)}>
        <svg viewBox={`0 0 ${W} 360`} preserveAspectRatio="xMidYMin slice" focusable="false">
          {STARS.map(([x, y, r], i) => <circle key={i} cx={f(x)} cy={f(y)} r={f(r)} />)}
        </svg>
      </div>
      <div className="jr-scene__layer jr-scene__sunlayer" style={layer(DEPTH.sun)}>
        <div className="jr-scene__rays" />
        <div className="jr-scene__sun" />
      </div>
      <div className="jr-scene__layer jr-scene__clouds jr-scene__clouds--far" style={layer(DEPTH.cloudsFar)}>
        <div className="jr-scene__drift">
          <svg viewBox={`0 0 ${W} 300`} preserveAspectRatio="xMidYMin slice" focusable="false">
            <Cloud x={220} y={120} s={0.55} /><Cloud x={720} y={70} s={0.42} flip /><Cloud x={1250} y={140} s={0.6} /><Cloud x={1520} y={60} s={0.38} flip />
          </svg>
        </div>
      </div>
      {RANGES.slice(0, 3).map((r) => (
        <div key={r.key} className={`jr-scene__layer jr-scene__range jr-scene__range--${r.key}`} style={layer(DEPTH[r.key as 'm1' | 'm2' | 'm3'])}>
          <RangeSvg uid={uid} r={r} />
        </div>
      ))}
      <div className="jr-scene__layer jr-scene__clouds jr-scene__clouds--near" style={layer(DEPTH.cloudsNear)}>
        <div className="jr-scene__drift jr-scene__drift--near">
          <svg viewBox={`0 0 ${W} 300`} preserveAspectRatio="xMidYMax slice" focusable="false">
            <Cloud x={380} y={250} s={0.9} flip /><Cloud x={1080} y={230} s={1.05} />
          </svg>
        </div>
      </div>
      <div className="jr-scene__layer jr-scene__range jr-scene__range--m4" style={layer(DEPTH.m4)}>
        <RangeSvg uid={uid} r={RANGES[3] as (typeof RANGES)[number]} />
      </div>
      <div className="jr-scene__layer jr-scene__ground" style={layer(DEPTH.ground)}>
        <Ground uid={uid} />
      </div>
      <div className="jr-scene__layer jr-scene__site-layer" style={layer(DEPTH.site)}>
        <div className="jr-scene__site">
          <Site uid={uid} lamps={lamps} state={state} />
        </div>
      </div>
      <div className="jr-scene__layer jr-scene__wisps" style={layer(DEPTH.wisps)}>
        <div className="jr-scene__drift jr-scene__drift--wisp">
          <svg viewBox={`0 0 ${W} 200`} preserveAspectRatio="xMidYMax slice" focusable="false">
            <Cloud x={150} y={190} s={1.3} /><Cloud x={1450} y={196} s={1.1} flip />
          </svg>
        </div>
      </div>
      <div className="jr-scene__fade" />
    </div>
  );
}

function RangeSvg({ uid, r }: { uid: string; r: (typeof RANGES)[number] }) {
  return (
    <svg viewBox={`0 0 ${W} ${r.H}`} preserveAspectRatio="xMidYMax slice" focusable="false">
      <defs>
        <linearGradient id={`haze-${r.key}-${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0.35" style={{ stopColor: 'var(--sc-haze)', stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-haze)' }} />
        </linearGradient>
      </defs>
      <path d={r.ridge.base} className="jr-scene__rbase" />
      {r.ridge.facets.map((fc, i) => <path key={i} d={fc.d} className={fc.tone === 'l' ? 'jr-scene__lit' : 'jr-scene__shade'} fillOpacity={fc.o.toFixed(2)} />)}
      <rect x="-100" y="0" width={W + 200} height={r.H} fill={`url(#haze-${r.key}-${uid})`} />
    </svg>
  );
}

function Ground({ uid }: { uid: string }) {
  // a ground plane in one-point perspective: rows get closer together toward the horizon; lines converge on the pad
  const H = 200;
  const vp = 560;
  const rows = Array.from({ length: 9 }, (_, k) => H * Math.pow((k + 1) / 9, 2.2));
  const cols = Array.from({ length: 15 }, (_, k) => -1400 + k * 300);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" focusable="false">
      <defs>
        <linearGradient id={`ground-${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sc-ground-0)' }} />
          <stop offset="1" style={{ stopColor: 'var(--sc-ground-1)' }} />
        </linearGradient>
        <linearGradient id={`gh-${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--sc-haze)' }} />
          <stop offset="0.5" style={{ stopColor: 'var(--sc-haze)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`M-100 8 Q${W / 2} -6 ${W + 100} 8 L${W + 100} ${H} L-100 ${H} Z`} fill={`url(#ground-${uid})`} />
      <g className="jr-scene__grid">
        {rows.map((y) => <path key={y} d={`M-100 ${f(y + 6)}H${W + 100}`} />)}
        {cols.map((x) => <path key={x} d={`M${vp} 4L${x} ${H}`} />)}
      </g>
      <path d={`M-100 8 Q${W / 2} -6 ${W + 100} 8 L${W + 100} ${H} L-100 ${H} Z`} fill={`url(#gh-${uid})`} />
    </svg>
  );
}

/* ----------------------------- motion: parallax + pause ----------------------------- */

function useParallax(ref: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    const mq = (q: string): boolean => typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
    let visible = true;
    const setPaused = (): void => { el.classList.toggle('is-paused', document.hidden || !visible); };
    const onVis = (): void => setPaused();
    document.addEventListener('visibilitychange', onVis);
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        setPaused();
      });
      io.observe(el);
    }
    const parallax = !mq('(prefers-reduced-motion: reduce)') && mq('(hover: hover) and (pointer: fine)') && !mq('(max-width: 600px)');
    let raf = 0;
    let tx = 0, ty = 0, x = 0, y = 0;
    const tick = (): void => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.perspectiveOrigin = `calc(50% + ${x.toFixed(1)}px) calc(40% + ${y.toFixed(1)}px)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 && !document.hidden && visible ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent): void => {
      tx = (e.clientX / window.innerWidth - 0.5) * 160;
      ty = (e.clientY / window.innerHeight - 0.5) * 50;
      if (!raf && !document.hidden && visible) raf = requestAnimationFrame(tick);
    };
    if (parallax) window.addEventListener('pointermove', onMove, { passive: true });

    // Slow ambient cloud drift: a few sub-pixel steps per second instead of a per-frame animation (see scene.css).
    const drifts = [...el.querySelectorAll<HTMLElement>('.jr-scene__drift')];
    const periods = [160, 112, 80];
    const t0 = performance.now();
    const drift = (): void => {
      if (document.hidden || !visible) return;
      const t = (performance.now() - t0) / 1000;
      drifts.forEach((d, i) => {
        const p = periods[i % periods.length] as number;
        d.style.transform = `translateX(${(Math.sin((t / p) * 2 * Math.PI + i * 1.7) * 3).toFixed(3)}%)`;
      });
    };
    const timer = mq('(prefers-reduced-motion: reduce)') ? 0 : window.setInterval(drift, 250);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      io?.disconnect();
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, [ref]);
}
