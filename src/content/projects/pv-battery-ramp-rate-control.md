---
title: Battery Cycling in PV Ramp-Rate Control
summary: >-
  My seminar for Renewable and Distributed Energy Sources (EE6L006): a MATLAB rebuild
  of the classical ramp-rate controller studied by González-Moreno et al. (IEEE TIA,
  2023), testing how its SOC gain trades battery use against SOC recovery.
date: 2026-10-31
status: completed
tech: ['MATLAB']
tags: ['solar-pv', 'battery-storage', 'ramp-rate-control', 'pv-smoothing', 'seminar']
paper: https://doi.org/10.1109/TIA.2023.3260810
featured: true
order: 2
interactive: ['ramp-rate']
---

> **Status: complete (course seminar, presented 31 October 2026).** This page covers
> the model I built and the results I presented. All PV data here are **synthetic**,
> so nothing is validated against a real plant.

## The paper and its question

A. González-Moreno, J. Marcos, I. de la Parra and L. Marroyo, "Influence of Control
in Cycling Degradation When Batteries Perform PV Ramp-Rate Control," *IEEE
Transactions on Industry Applications*, vol. 59, no. 4, pp. 4464–4472, July/August
2023, [doi:10.1109/TIA.2023.3260810](https://doi.org/10.1109/TIA.2023.3260810).

Passing clouds can change PV output by as much as 90 %/min. Grid operators limit the
ramp of injected power, typically to 1–10 %/min, so a battery has to make up the
difference, and every extra cycle wears it.

The paper studies classical ramp-rate control (CRRC). Its only tunable parameter is a
proportional gain $K$ on the battery's state of charge (SOC). The question is how $K$
affects cycling degradation, peak battery power, SOC range and energy throughput. The
authors simulate two years of 5-second data from the 38.5 MW Amareleja plant in
Portugal at ramp limits of 2, 5, 8 and 10 %/min. They estimate degradation by
rainflow-counting the SOC and applying Miner's rule.

What they found:

- Degradation is lowest at a moderate gain. Above roughly $K/C_b = 2$ h⁻¹ it rises by
  more than 30 %, and by as much as 87 %.
- Peak power and throughput rise steadily with $K$.
- For large plants they recommend $0.5 \le K/C_b \le 2$ h⁻¹, with $K/C_b = 1$ h⁻¹ as an
  easy rule. They check this on two further plants of 1.1 MW and 75.6 MW.

## Classical ramp-rate control

An SOC loop sets the grid-power reference:

$$
\varepsilon = SOC^{*} - SOC, \qquad P_{\Delta} = K\,\varepsilon, \qquad
P_g^{*} = P_{PV} - P_{\Delta}
$$

A ramp limiter (the paper's Algorithm 1) then keeps each step's change in grid power
within $R = r_{max}\,\Delta t$. At 5 %/min on 100 MW with $\Delta t = 5$ s, that is
$R = 0.417$ MW. The battery supplies whatever is left between grid power and PV power.
In my code the limiter is one line:

```matlab
P_grid_ramped = min(max(P_grid_desired, P_grid(k-1) - maxGridChange), ...
                                        P_grid(k-1) + maxGridChange);
```

When the limiter is inactive ("normal mode"), the SOC loop is first order (the paper's
eq. 2):

$$
\frac{SOC}{SOC^{*}} = \frac{\eta^{\pm} K/C_b}{s + \eta^{\pm} K/C_b}
$$

The SOC error therefore decays with a time constant of about $C_b/K$, which is one hour
for $K/C_b = 1$ h⁻¹. That is the trade-off. A higher gain restores SOC faster, but it
also works the battery outside the ramp events. My code takes $P_b > 0$ as discharge,
with $P_g = P_{PV} + P_b$. The paper's Fig. 1 uses the opposite sign for $P_b$, which is
equivalent.

## What I presented

My objectives were:

1. Rebuild the paper's CRRC in MATLAB and check it against eq. (2) and my earlier
   prototype.
2. Measure how $K/C_b$ affects ramp violations, throughput and SOC.
3. Compare fixed gains with an SOC-deadband adaptive gain.

The setup was a 100 MW PV plant on synthetic profiles and a 20 MWh, ±15 MW battery.
Time steps were 5 s. The SOC target and starting value were 50 %, with limits of
20–90 %, and charge and discharge efficiency was 0.95. I tested fixed gains of 0, 1
and 3 h⁻¹. My model adds the power and SOC limits to the paper's controller, and it
counts violations on the actual grid power after those limits. The gain study used a
30-minute profile at 5 %/min. The adaptive study used a six-hour profile with twelve
cloud dips, at 2, 5, 8 and 10 %/min.

### Model checks

| Check | Expected | My model |
|---|---|---|
| Eq. (2), SOC starting below target: time constant | 1.053 h | 1.052 h |
| Eq. (2), SOC starting above target: time constant | 0.950 h | 0.949 h |
| Earlier prototype, $K/C_b = 3$: peak power / final SOC | 11.286 MW / 49.51 % | 11.286 MW / 49.51 % |
| Baseline with a 10 MW battery: ramp violations | 6 | 6 |
| Largest grid ramp, all gains | ≤ 5 MW/min | 5.000 MW/min |

The eq. (2) test uses constant PV, a starting SOC of 45 % or 55 %, $K/C_b = 1$ and
$\eta = 0.95$. The baseline is why I moved to 15 MW: my first script, with a 10 MW
battery, broke the ramp limit six times, while at 15 MW there were none.

### 30-minute fixed-gain case

With $K/C_b = 1$ h⁻¹ the grid output follows the PV smoothly and cuts out the fast
dips. The battery peaks at 10.4 MW, and the SOC stays between 48.1 % and 50 %. The
grid ramp touches ±5 MW/min without crossing it: 0 violations in 360 steps.

| $K/C_b$ (h⁻¹) | 0 | 1 | 3 |
|---|---|---|---|
| Ramp violations (of 360) | 0 | 0 | 0 |
| Peak battery power (MW) | 10.42 | 10.39 | 10.36 |
| Throughput (MWh) | 0.220 | 0.245 | 0.284 |
| Minimum / final SOC (%) | 48.10 / 48.13 | 48.13 / 48.38 | 48.19 / 48.77 |

Compared with $K = 0$, throughput rises by 11 % at $K/C_b = 1$ and by 29 % at
$K/C_b = 3$. In return, the higher gains end closer to the 50 % target. This is the
paper's trade-off on a much smaller scale.

### Six-hour adaptive case

The adaptive gain leaves the battery alone for very small SOC errors:

- up to 0.25 percentage points: $K/C_b = 0$;
- from 0.25 to 2 points: $K/C_b$ rises linearly from 0.25 to 1 h⁻¹;
- above 2 points: $K/C_b = 1$ h⁻¹.

These values are my own study settings, not the paper's. Similar SOC-deadband ideas
already exist, so I did not present this as new.

| Ramp limit | Controller | Violations | One-way throughput (MWh) | Final SOC (%) |
|---|---|---|---|---|
| 5 %/min | Fixed $K/C_b$ = 0 / 1 / 3 | 0 / 0 / 0 | 0.365 / 0.421 / 0.467 | 50.56 / 50.13 / 50.02 |
| 5 %/min | Adaptive | 0 | 0.384 | 50.36 |
| 2 %/min | Fixed $K/C_b$ = 0 / 1 / 3 | 0 / 0 / 0 | 5.273 / 5.659 / 6.168 | 43.00 / 49.54 / 50.38 |
| 2 %/min | Adaptive | 0 | 5.650 | 49.34 |

At 5 %/min the adaptive gain used 9 % less throughput than $K/C_b = 1$. At 2 %/min it
used about the same. At 8 and 10 %/min the SOC error never left the deadband, so the
adaptive controller behaved exactly like $K = 0$.

**What I concluded in the seminar:**

- The model matches eq. (2) and my prototype.
- A higher gain brings the SOC closer to target at the cost of more throughput, which
  agrees with the paper.
- 15 MW met the ramp limit in all my runs, where 10 MW did not.
- The adaptive gain saved 9 % of throughput at 5 %/min and made little difference at
  2 %/min.

## What I would do next

These come from the seminar's future-scope slide and are plans, not results:

- Test on measured 5-second PV data and deeper cloud events.
- Add the rainflow and Miner's-rule step to my own model, with a life curve that covers
  shallow cycles.
- Tune the gain and the adaptive schedule with an optimiser such as PSO.
- Try forecast-based control that prepares the battery before a cloud arrives.

## Code

Not public. No figures from the paper are reproduced here; the DOI above links to it.
