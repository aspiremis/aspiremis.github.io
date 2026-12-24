/**
 * Load flow for small systems: Y-bus, Gauss-Seidel, Newton-Raphson (polar)
 * and fast decoupled. Written for the interactive pages, so every method
 * records its largest power mismatch at each iteration — that history is what
 * the convergence plot draws.
 *
 * Units are per unit throughout; angles in radians internally.
 */
import { add, c, conj, div, mul, sub, abs, arg, polar, type C, solveReal } from './complex';

export type BusType = 'slack' | 'pv' | 'pq';

export interface Bus {
  type: BusType;
  /** Voltage magnitude: specified for slack and PV, initial guess for PQ. */
  v: number;
  /** Generation and demand, pu on the system base. */
  pg: number;
  qg: number;
  pd: number;
  qd: number;
}

export interface Line {
  from: number;
  to: number;
  r: number;
  x: number;
  /** Total line-charging susceptance (half at each end). */
  b?: number;
}

export interface LfResult {
  method: string;
  converged: boolean;
  iterations: number;
  /** Largest |ΔP| or |ΔQ| before each update; history[0] is the flat start. */
  history: number[];
  v: number[];
  delta: number[];
  /** Calculated injections at the solution. */
  p: number[];
  q: number[];
}

export function buildYbus(n: number, lines: Line[]): C[][] {
  const Y: C[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => c(0)));
  for (const l of lines) {
    const y = div(c(1), c(l.r, l.x));
    const sh = c(0, (l.b ?? 0) / 2);
    Y[l.from][l.from] = add(add(Y[l.from][l.from], y), sh);
    Y[l.to][l.to] = add(add(Y[l.to][l.to], y), sh);
    Y[l.from][l.to] = sub(Y[l.from][l.to], y);
    Y[l.to][l.from] = sub(Y[l.to][l.from], y);
  }
  return Y;
}

function injections(Y: C[][], v: number[], d: number[]) {
  const n = v.length;
  const p = new Array(n).fill(0);
  const q = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      const G = Y[i][k].re;
      const B = Y[i][k].im;
      const dik = d[i] - d[k];
      p[i] += v[i] * v[k] * (G * Math.cos(dik) + B * Math.sin(dik));
      q[i] += v[i] * v[k] * (G * Math.sin(dik) - B * Math.cos(dik));
    }
  }
  return { p, q };
}

function mismatch(buses: Bus[], p: number[], q: number[]) {
  let worst = 0;
  const dP: number[] = [];
  const dQ: number[] = [];
  buses.forEach((b, i) => {
    if (b.type === 'slack') return;
    const mp = b.pg - b.pd - p[i];
    dP.push(mp);
    worst = Math.max(worst, Math.abs(mp));
    if (b.type === 'pq') {
      const mq = b.qg - b.qd - q[i];
      dQ.push(mq);
      worst = Math.max(worst, Math.abs(mq));
    }
  });
  return { worst, dP, dQ };
}

function diverged(v: number[], worst: number) {
  return !Number.isFinite(worst) || worst > 1e6 || v.some((x) => !Number.isFinite(x) || x < 0.2 || x > 3);
}

function finish(method: string, Y: C[][], v: number[], d: number[], history: number[], converged: boolean): LfResult {
  const { p, q } = injections(Y, v, d);
  return { method, converged, iterations: history.length - 1, history, v: [...v], delta: [...d], p, q };
}

export interface LfOptions {
  tol?: number;
  maxIter?: number;
  /** Warm start (voltage magnitudes and angles) instead of a flat start. */
  start?: { v: number[]; delta: number[] };
}

/** Newton-Raphson in polar form with the full Jacobian. */
export function newtonRaphson(buses: Bus[], Y: C[][], opts: LfOptions = {}): LfResult {
  const tol = opts.tol ?? 1e-6;
  const maxIter = opts.maxIter ?? 30;
  const n = buses.length;
  const v = opts.start ? [...opts.start.v] : buses.map((b) => (b.type === 'pq' ? 1 : b.v));
  const d = opts.start ? [...opts.start.delta] : new Array(n).fill(0);
  buses.forEach((b, i) => {
    if (b.type !== 'pq') v[i] = b.v;
  });
  const angIdx = buses.map((b, i) => (b.type === 'slack' ? -1 : i)).filter((i) => i >= 0);
  const magIdx = buses.map((b, i) => (b.type === 'pq' ? i : -1)).filter((i) => i >= 0);
  const history: number[] = [];

  for (let it = 0; it <= maxIter; it++) {
    const { p, q } = injections(Y, v, d);
    const m = mismatch(buses, p, q);
    history.push(m.worst);
    if (m.worst < tol) return finish('Newton-Raphson', Y, v, d, history, true);
    if (it === maxIter || diverged(v, m.worst)) break;

    const rows = [...angIdx.map((i) => ({ kind: 'P', i })), ...magIdx.map((i) => ({ kind: 'Q', i }))];
    const cols = [...angIdx.map((k) => ({ kind: 'd', k })), ...magIdx.map((k) => ({ kind: 'v', k }))];
    const J = rows.map(({ kind, i }) =>
      cols.map(({ kind: ck, k }) => {
        const G = Y[i][k].re;
        const B = Y[i][k].im;
        if (i !== k) {
          const dik = d[i] - d[k];
          const s = Math.sin(dik);
          const co = Math.cos(dik);
          if (kind === 'P') return ck === 'd' ? v[i] * v[k] * (G * s - B * co) : v[i] * (G * co + B * s);
          return ck === 'd' ? -v[i] * v[k] * (G * co + B * s) : v[i] * (G * s - B * co);
        }
        if (kind === 'P') return ck === 'd' ? -q[i] - B * v[i] * v[i] : p[i] / v[i] + G * v[i];
        return ck === 'd' ? p[i] - G * v[i] * v[i] : q[i] / v[i] - B * v[i];
      }),
    );
    let dx: number[];
    try {
      dx = solveReal(J, [...m.dP, ...m.dQ]);
    } catch {
      break; // singular Jacobian: the nose of the P-V curve
    }
    angIdx.forEach((i, j) => (d[i] += dx[j]));
    magIdx.forEach((i, j) => (v[i] += dx[angIdx.length + j]));
  }
  return finish('Newton-Raphson', Y, v, d, history, false);
}

/** Gauss-Seidel with PV-bus magnitude reset. One iteration = one sweep. */
export function gaussSeidel(buses: Bus[], Y: C[][], opts: LfOptions = {}): LfResult {
  const tol = opts.tol ?? 1e-6;
  const maxIter = opts.maxIter ?? 200;
  const n = buses.length;
  const V: C[] = buses.map((b) => c(b.type === 'pq' ? 1 : b.v, 0));
  const history: number[] = [];
  const mags = () => V.map(abs);
  const angs = () => V.map(arg);

  for (let it = 0; it <= maxIter; it++) {
    const { p, q } = injections(Y, mags(), angs());
    const m = mismatch(buses, p, q);
    history.push(m.worst);
    if (m.worst < tol) return finish('Gauss-Seidel', Y, mags(), angs(), history, true);
    if (it === maxIter || diverged(mags(), m.worst)) break;

    for (let i = 0; i < n; i++) {
      const b = buses[i];
      if (b.type === 'slack') continue;
      let sum = c(0);
      for (let k = 0; k < n; k++) if (k !== i) sum = add(sum, mul(Y[i][k], V[k]));
      let qi = b.qg - b.qd;
      if (b.type === 'pv') {
        // Q from the latest voltages: Q = -Im(V* · Σ Y V).
        qi = -mul(conj(V[i]), add(sum, mul(Y[i][i], V[i]))).im;
      }
      const s = c(b.pg - b.pd, -qi);
      let vi = div(sub(div(s, conj(V[i])), sum), Y[i][i]);
      if (b.type === 'pv') vi = polar(b.v, arg(vi));
      V[i] = vi;
    }
  }
  return finish('Gauss-Seidel', Y, mags(), angs(), history, false);
}

/** Fast decoupled (XB form): constant B′ and B″ from the Y-bus susceptances. */
export function fastDecoupled(buses: Bus[], Y: C[][], opts: LfOptions = {}): LfResult {
  const tol = opts.tol ?? 1e-6;
  const maxIter = opts.maxIter ?? 100;
  const n = buses.length;
  const v = buses.map((b) => (b.type === 'pq' ? 1 : b.v));
  const d = new Array(n).fill(0);
  const angIdx = buses.map((b, i) => (b.type === 'slack' ? -1 : i)).filter((i) => i >= 0);
  const magIdx = buses.map((b, i) => (b.type === 'pq' ? i : -1)).filter((i) => i >= 0);
  const Bp = angIdx.map((i) => angIdx.map((k) => -Y[i][k].im));
  const Bpp = magIdx.map((i) => magIdx.map((k) => -Y[i][k].im));
  const history: number[] = [];

  for (let it = 0; it <= maxIter; it++) {
    let inj = injections(Y, v, d);
    const m = mismatch(buses, inj.p, inj.q);
    history.push(m.worst);
    if (m.worst < tol) return finish('Fast decoupled', Y, v, d, history, true);
    if (it === maxIter || diverged(v, m.worst)) break;
    try {
      const dd = solveReal(Bp, angIdx.map((i, j) => m.dP[j] / v[i]));
      angIdx.forEach((i, j) => (d[i] += dd[j]));
      if (magIdx.length) {
        inj = injections(Y, v, d);
        const m2 = mismatch(buses, inj.p, inj.q);
        const dv = solveReal(Bpp, magIdx.map((i, j) => m2.dQ[j] / v[i]));
        magIdx.forEach((i, j) => (v[i] += dv[j]));
      }
    } catch {
      break;
    }
  }
  return finish('Fast decoupled', Y, v, d, history, false);
}

/**
 * The 3-bus system from my EE6L061 load-flow assignments (base 100 MVA):
 * bus 1 slack at 1.02∠0°, bus 2 PV at 1.02 pu generating 50 MW, bus 3 a
 * 100 MW + 60 MVAr load. Lines 1–2 and 1–3 are 0.02+j0.04 and 0.02+j0.06 pu;
 * 2–3 is two parallel circuits of 0.02+j0.04 pu. No line charging.
 */
export const THREE_BUS = {
  buses: [
    { type: 'slack', v: 1.02, pg: 0, qg: 0, pd: 0, qd: 0 },
    { type: 'pv', v: 1.02, pg: 0.5, qg: 0, pd: 0, qd: 0 },
    { type: 'pq', v: 1, pg: 0, qg: 0, pd: 1.0, qd: 0.6 },
  ] as Bus[],
  lines: [
    { from: 0, to: 1, r: 0.02, x: 0.04 },
    { from: 0, to: 2, r: 0.02, x: 0.06 },
    { from: 1, to: 2, r: 0.02, x: 0.04 },
    { from: 1, to: 2, r: 0.02, x: 0.04 },
  ] as Line[],
};
