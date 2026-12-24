/**
 * The physics behind the interactive pages, kept apart from the drawing so it
 * can be tested on its own. Every function is pure: parameters in, numbers out.
 */
import { add, c, polar, rad, scale, A_OP, mul, abs, type C } from './complex';

/* ===================================================== P–V (nose) curve */

/**
 * Receiving-end voltage of a lossless line feeding P + jQ from a stiff source E
 * through reactance X: V⁴ + (2QX − E²)V² + X²(P² + Q²) = 0.
 * Returns the upper and lower roots, or null past the nose.
 */
export function pvRoots(E: number, X: number, P: number, Q: number): [number, number] | null {
  const b = 2 * Q * X - E * E;
  const disc = b * b - 4 * X * X * (P * P + Q * Q);
  if (disc < 0) return null;
  const hi = (-b + Math.sqrt(disc)) / 2;
  const lo = (-b - Math.sqrt(disc)) / 2;
  return [Math.sqrt(hi), lo > 0 ? Math.sqrt(lo) : 0];
}

/**
 * A shunt capacitor Xc at the receiving end, folded into a Thevenin source:
 * it raises the open-circuit voltage (Ferranti) and the source reactance.
 */
export function theveninWithShunt(E: number, X: number, Xc: number | null): { E: number; X: number } {
  if (!Xc || !Number.isFinite(Xc) || Xc <= X) return { E, X };
  return { E: (E * Xc) / (Xc - X), X: (X * Xc) / (Xc - X) };
}

/** Maximum transferable power at power factor angle φ (lagging positive). */
export function pvNose(E: number, X: number, phi: number): { pmax: number; vcrit: number } {
  // Bisection on P for the discriminant reaching zero.
  const t = Math.tan(phi);
  let lo = 0;
  let hi = (E * E) / X; // safely above any nose
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (pvRoots(E, X, mid, mid * t)) lo = mid;
    else hi = mid;
  }
  const r = pvRoots(E, X, lo, lo * t);
  return { pmax: lo, vcrit: r ? r[0] : 0 };
}

/* ========================================================= IDMT relays */

/** IEC 60255 / IEC 61850 standard curve constants: t = TMS·k / ((I/Is)^α − 1). */
export const IEC_CURVES = {
  si: { k: 0.14, a: 0.02, label: 'IEC standard inverse' },
  vi: { k: 13.5, a: 1, label: 'IEC very inverse' },
  ei: { k: 80, a: 2, label: 'IEC extremely inverse' },
  lti: { k: 120, a: 1, label: 'IEC long-time inverse' },
} as const;
export type CurveId = keyof typeof IEC_CURVES;

export function idmtTime(curve: CurveId, tms: number, pickup: number, current: number): number {
  const m = current / pickup;
  if (m <= 1) return Infinity;
  const { k, a } = IEC_CURVES[curve];
  return (tms * k) / (m ** a - 1);
}

/* ============================================================ ZIP load */

/** P/P0 = a0 + a1·(V/V0) + a2·(V/V0)², with a0 constant power, a1 constant current, a2 constant impedance. */
export const zipPower = (a0: number, a1: number, a2: number, v: number) => a0 + a1 * v + a2 * v * v;

/* =============================================== Fourier phasor estimation */

export interface FourierSignal {
  f: number;
  /** Fundamental rms before and after the event (V). */
  vrmsPre: number;
  vrmsPost: number;
  /** Phase jump at the event (rad). */
  jump: number;
  /** Event time (s). */
  tEvent: number;
  /** Harmonic orders and their fraction of the fundamental. */
  harmonics: Array<[number, number]>;
  /** Decaying DC at the event, as a fraction of the post-event peak, and its time constant (s). */
  dc: number;
  tau: number;
}

export function fourierSample(s: FourierSignal, t: number): number {
  const w = 2 * Math.PI * s.f;
  const post = t >= s.tEvent;
  const vm = Math.SQRT2 * (post ? s.vrmsPost : s.vrmsPre);
  const ph = post ? s.jump : 0;
  let x = vm * Math.cos(w * t + ph);
  for (const [h, frac] of s.harmonics) x += frac * vm * Math.cos(h * (w * t + ph));
  if (post && s.dc > 0) x += s.dc * vm * Math.exp(-(t - s.tEvent) / s.tau);
  return x;
}

/**
 * Sliding-window DFT estimate of the fundamental rms at each sample, using the
 * last `win` samples (win = N for full-cycle, N/2 for half-cycle).
 */
export function dftEstimate(x: number[], N: number, win: number): number[] {
  const out = new Array(x.length).fill(NaN);
  const g = 2 / win;
  for (let n = win - 1; n < x.length; n++) {
    let re = 0;
    let im = 0;
    for (let k = 0; k < win; k++) {
      const idx = n - win + 1 + k;
      const th = (2 * Math.PI * idx) / N;
      re += x[idx] * Math.cos(th);
      im += x[idx] * Math.sin(th);
    }
    out[n] = (g * Math.hypot(re, im)) / Math.SQRT2;
  }
  return out;
}

/* ================================================= Economic dispatch */

export interface Unit {
  name: string;
  pmin: number;
  pmax: number;
  alpha: number;
  beta: number;
  gamma: number;
}

export const unitCost = (u: Unit, p: number) => u.alpha + u.beta * p + u.gamma * p * p;
export const unitIC = (u: Unit, p: number) => u.beta + 2 * u.gamma * p;

/**
 * Equal incremental cost dispatch with limits, by bisection on λ.
 * Returns null when the demand is outside the committed units' range.
 */
export function dispatch(units: Unit[], demand: number): { lambda: number; p: number[]; cost: number } | null {
  if (!units.length) return null;
  const minSum = units.reduce((s, u) => s + u.pmin, 0);
  const maxSum = units.reduce((s, u) => s + u.pmax, 0);
  if (demand < minSum - 1e-9 || demand > maxSum + 1e-9) return null;
  const at = (lam: number) => units.map((u) => Math.min(u.pmax, Math.max(u.pmin, (lam - u.beta) / (2 * u.gamma))));
  let lo = Math.min(...units.map((u) => unitIC(u, u.pmin)));
  let hi = Math.max(...units.map((u) => unitIC(u, u.pmax)));
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const total = at(mid).reduce((s, x) => s + x, 0);
    if (total < demand) lo = mid;
    else hi = mid;
  }
  const lambda = (lo + hi) / 2;
  const p = at(lambda);
  return { lambda, p, cost: units.reduce((s, u, i) => s + unitCost(u, p[i]), 0) };
}

/** Cheapest set of units for one demand, by checking every combination. */
export function bestCommitment(units: Unit[], demand: number) {
  let best: { mask: number; cost: number; lambda: number; p: number[] } | null = null;
  for (let mask = 1; mask < 1 << units.length; mask++) {
    const on = units.filter((_, i) => mask & (1 << i));
    const r = dispatch(on, demand);
    if (r && (!best || r.cost < best.cost - 1e-9)) best = { mask, ...r };
  }
  return best;
}

/** The four units of the EE6P056 software experiment 5 sheet (α = 0 for all). */
export const SW5_UNITS: Unit[] = [
  { name: 'Unit 1', pmin: 1, pmax: 12, alpha: 0, beta: 23.5, gamma: 0.385 },
  { name: 'Unit 2', pmin: 1, pmax: 12, alpha: 0, beta: 26.5, gamma: 0.8 },
  { name: 'Unit 3', pmin: 1, pmax: 12, alpha: 0, beta: 30, gamma: 1 },
  { name: 'Unit 4', pmin: 1, pmax: 12, alpha: 0, beta: 32, gamma: 1.25 },
];

/* =========================================== Transient stability (SMIB) */

export interface SwingParams {
  H: number;
  f: number;
  pm: number;
  /** Pmax before, during and after the fault (pu). */
  p1: number;
  p2: number;
  p3: number;
  tc: number;
  tEnd: number;
  dt?: number;
}

/** Rotor angle trajectory from (H/πf)·δ̈ = Pm − Pmax·sin δ, RK4, no damping. */
export function swing(s: SwingParams): { t: number[]; delta: number[]; unstable: boolean; d0: number } {
  const dt = s.dt ?? 0.0005;
  const d0 = Math.asin(Math.min(1, s.pm / s.p1));
  const k = (Math.PI * s.f) / s.H;
  const acc = (t: number, d: number) => k * (s.pm - (t < s.tc ? s.p2 : s.p3) * Math.sin(d));
  let d = d0;
  let w = 0;
  const ts = [0];
  const ds = [d0];
  let unstable = false;
  const steps = Math.round(s.tEnd / dt);
  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const k1d = w;
    const k1w = acc(t, d);
    const k2d = w + (dt / 2) * k1w;
    const k2w = acc(t + dt / 2, d + (dt / 2) * k1d);
    const k3d = w + (dt / 2) * k2w;
    const k3w = acc(t + dt / 2, d + (dt / 2) * k2d);
    const k4d = w + dt * k3w;
    const k4w = acc(t + dt, d + dt * k3d);
    d += (dt / 6) * (k1d + 2 * k2d + 2 * k3d + k4d);
    w += (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
    if (i % 10 === 9) {
      ts.push(t + dt);
      ds.push(d);
    }
    if (d > Math.PI * 1.5) {
      unstable = true;
      ts.push(t + dt);
      ds.push(d);
      break;
    }
  }
  // Always end on the final state, even between recording steps.
  if (!unstable && ts[ts.length - 1] < steps * dt - 1e-12) {
    ts.push(steps * dt);
    ds.push(d);
  }
  return { t: ts, delta: ds, unstable, d0 };
}

/** Equal-area quantities; angles in radians. */
export function equalArea(pm: number, p1: number, p2: number, p3: number, dc: number) {
  const d0 = Math.asin(Math.min(1, pm / p1));
  const dmax = pm < p3 ? Math.PI - Math.asin(pm / p3) : NaN;
  const a1 = pm * (dc - d0) + p2 * (Math.cos(dc) - Math.cos(d0));
  const a2max = Number.isFinite(dmax) && dc < dmax ? p3 * (Math.cos(dc) - Math.cos(dmax)) - pm * (dmax - dc) : 0;
  const cosCr = Number.isFinite(dmax) && p3 !== p2 ? (pm * (dmax - d0) + p3 * Math.cos(dmax) - p2 * Math.cos(d0)) / (p3 - p2) : NaN;
  const dcr = Math.abs(cosCr) <= 1 ? Math.acos(cosCr) : NaN;
  return { d0, dmax, a1, a2max, dcr };
}

/** Critical clearing time by bisection on the simulation. */
export function criticalClearingTime(s: Omit<SwingParams, 'tc'>): number {
  const stable = (tc: number) => !swing({ ...s, tc, tEnd: Math.max(2, s.tEnd), dt: 0.001 }).unstable;
  if (!stable(0)) return 0;
  if (stable(2)) return Infinity;
  let lo = 0;
  let hi = 2;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (stable(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/* ===================================================== Ramp-rate control */

/** Deterministic PRNG so the synthetic profile is the same on every visit. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A synthetic PV profile, generated here and not measured: a clear-sky bell
 * around noon with cloud shadows whose edges take 20–60 s, the fast ramps a
 * battery has to cover. Returns MW at `dt`-second steps.
 */
export function syntheticPV(opts: { rated: number; hours: number; dt: number; clouds: number; depth: number; seed: number }) {
  const n = Math.round((opts.hours * 3600) / opts.dt);
  const rnd = mulberry32(opts.seed);
  const events = Array.from({ length: opts.clouds }, () => ({
    start: rnd() * opts.hours * 3600,
    len: 60 + rnd() * 540,
    depth: opts.depth * (0.35 + 0.65 * rnd()),
    edge: 20 + rnd() * 40,
  }));
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * opts.dt;
    const x = (t / (opts.hours * 3600)) * 2 - 1; // −1 … 1 across the window
    let p = opts.rated * 0.92 * Math.cos(x * 0.9) ** 1.5;
    let shade = 0;
    for (const e of events) {
      const into = t - e.start;
      if (into < 0 || into > e.len + e.edge) continue;
      const ramp = Math.min(1, into / e.edge, (e.len + e.edge - into) / e.edge);
      shade = Math.max(shade, e.depth * Math.max(0, ramp));
    }
    p *= 1 - shade;
    out[i] = p;
  }
  return out as number[];
}

export interface RampParams {
  rated: number; // MW
  dt: number; // s
  rampPctPerMin: number;
  kOverCb: number; // h⁻¹
  pbMax: number; // MW
  cb: number; // MWh
  socTarget: number; // 0–1
  socMin: number;
  socMax: number;
  eta: number;
}

/**
 * Classical ramp-rate control, the structure of my RDES seminar model:
 * Pg* = Ppv − K·(SOC* − SOC); a limiter holds each step's change within
 * R = r·Δt; the battery supplies Pb = Pg − Ppv (Pb > 0 discharging), within
 * its power and SOC limits.
 */
export function rampControl(ppv: number[], p: RampParams) {
  const R = (p.rampPctPerMin / 100) * p.rated * (p.dt / 60);
  const dtH = p.dt / 3600;
  const pg = new Array(ppv.length);
  const pb = new Array(ppv.length);
  const soc = new Array(ppv.length);
  let s = p.socTarget;
  pg[0] = ppv[0];
  pb[0] = 0;
  soc[0] = s;
  let violations = 0;
  let throughput = 0;
  let maxGridRamp = 0;
  let maxPvRamp = 0;
  let peakPb = 0;
  for (let k = 1; k < ppv.length; k++) {
    const delta = p.kOverCb * p.cb * (p.socTarget - s);
    const want = ppv[k] - delta;
    let g = Math.min(Math.max(want, pg[k - 1] - R), pg[k - 1] + R);
    let b = g - ppv[k];
    b = Math.max(-p.pbMax, Math.min(p.pbMax, b));
    if (b > 0 && s <= p.socMin) b = 0;
    if (b < 0 && s >= p.socMax) b = 0;
    g = ppv[k] + b;
    s -= b > 0 ? (b * dtH) / (p.eta * p.cb) : (b * dtH * p.eta) / p.cb;
    pg[k] = g;
    pb[k] = b;
    soc[k] = s;
    const step = Math.abs(g - pg[k - 1]);
    if (step > R * (1 + 1e-6)) violations++;
    maxGridRamp = Math.max(maxGridRamp, step);
    maxPvRamp = Math.max(maxPvRamp, Math.abs(ppv[k] - ppv[k - 1]));
    throughput += Math.abs(b) * dtH;
    peakPb = Math.max(peakPb, Math.abs(b));
  }
  const toPctMin = (mwPerStep: number) => ((mwPerStep / p.dt) * 60 * 100) / p.rated;
  return {
    pg,
    pb,
    soc,
    violations,
    throughput,
    peakPb,
    maxGridRampPct: toPctMin(maxGridRamp),
    maxPvRampPct: toPctMin(maxPvRamp),
    finalSoc: s,
  };
}

/* ========================================== Symmetrical components */

export function sequence(va: C, vb: C, vc: C) {
  const a = A_OP;
  const a2 = mul(a, a);
  const v0 = scale(add(add(va, vb), vc), 1 / 3);
  const v1 = scale(add(add(va, mul(a, vb)), mul(a2, vc)), 1 / 3);
  const v2 = scale(add(add(va, mul(a2, vb)), mul(a, vc)), 1 / 3);
  return { v0, v1, v2 };
}

/* ================================================= Distance (mho) relay */

/** Is impedance z inside a mho circle through the origin with reach zr? */
export function insideMho(z: C, zr: C): boolean {
  const centre = scale(zr, 0.5);
  return Math.hypot(z.re - centre.re, z.im - centre.im) <= abs(zr) / 2 + 1e-12;
}

/** Apparent impedance seen for a fault at fraction m of the line, through Rf, with remote infeed. */
export function apparentImpedance(zl: C, m: number, rf: number, infeed: number): C {
  return add(scale(zl, m), c(rf * infeed, 0));
}

export const lineImpedance = (mag: number, angDeg: number) => polar(mag, rad(angDeg));
