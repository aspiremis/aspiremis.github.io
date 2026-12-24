---
title: Load-Flow Solvers in MATLAB
summary: >-
  The load-flow assignments from Power System Analysis and Operation (EE6L061): a
  Y-bus builder, then Gauss-Seidel, Newton-Raphson, decoupled and fast decoupled load
  flow on a 3-bus system, DC load flow on 4 buses and Newton-Raphson with an
  off-nominal tap transformer on 5 buses, with the 3-bus case also worked by hand.
date: 2026-08-29
status: completed
tech: ['MATLAB']
tags: ['load-flow', 'newton-raphson', 'gauss-seidel', 'fast-decoupled', 'dc-load-flow', 'coursework']
featured: true
order: 1
interactive: ['load-flow']
---

> **Status: complete (coursework).** These are the first four assignments of EE6L061
> Power System Analysis and Operation, Autumn 2026, all in MATLAB. The report files
> are dated 5 to 29 August 2026. Every result here is copied from the MATLAB output
> printed in my submitted reports, or from my hand-calculation sheets.

## Overview

| Assignment | What I wrote | Test system |
|---|---|---|
| 1 | Y-bus builder for an *n*-bus network, then Gauss-Seidel load flow | 3-bus |
| 2 | Newton-Raphson, decoupled NR and fast decoupled load flow, a convergence comparison, and a hand calculation | same 3-bus |
| 3 | DC load flow | 4-bus |
| 4 | Newton-Raphson with a tap-changing transformer | 5-bus |

Each method is a separate script with the system data written in at the top. That made
each one easy to check, and it is the main thing I would change
([next steps](#what-i-would-do-next)).

## The test systems

**3-bus (assignments 1–2).** Base 100 MVA. Bus 1 is the slack bus at
$1.02\angle 0^\circ$ pu. Bus 2 is a PV bus at 1.02 pu generating 50 MW. Bus 3 is a load bus
taking 100 MW + 60 MVAr. Lines 1–2 and 1–3 are $0.02 + j0.04$ and $0.02 + j0.06$ pu,
and 2–3 is two parallel circuits of $0.02 + j0.04$ pu each. There is no line charging.
My Y-bus builder printed:

$$
Y_{bus} =
\begin{bmatrix}
15 - j35 & -10 + j20 & -5 + j15 \\
-10 + j20 & 30 - j60 & -20 + j40 \\
-5 + j15 & -20 + j40 & 25 - j55
\end{bmatrix}
$$

**4-bus (assignment 3).** The same network with the load moved to a new bus 4, fed
from bus 3 through $X = 0.1$ pu. Bus 2 still injects 50 MW, bus 3 has no load, and
bus 4 takes 100 MW + 60 MVAr. Only reactances are used.

**5-bus (assignment 4).** Base 100 MVA. Lines 1–2, 2–4 and 4–3 are each
$0.001 + j0.05$ pu, with $j0.05$ pu shunt admittance at each end. A transformer of
$j0.1$ pu with an off-nominal tap $t = 0.915$ joins bus 4 to bus 5. Bus 1 is the slack
bus at 1.0 pu. Bus 2 is a PV bus at 1.0 pu generating 150 MW. Bus 3 takes
50 MW + 10 MVAr, bus 4 has no load, and bus 5 takes 100 MW + 50 MVAr.

## The methods

All of them solve the same power balance at each bus $i$:

$$
\begin{aligned}
P_i &= \lvert V_i\rvert \sum_{k} \lvert V_k\rvert \left( G_{ik}\cos\delta_{ik} + B_{ik}\sin\delta_{ik} \right), \\
Q_i &= \lvert V_i\rvert \sum_{k} \lvert V_k\rvert \left( G_{ik}\sin\delta_{ik} - B_{ik}\cos\delta_{ik} \right)
\end{aligned}
$$

**Y-bus.** Each line admittance is added to the two diagonal terms and subtracted from
the two off-diagonal ones. A parallel circuit is simply entered as a second line. The
core of `nbus_y.m`:

```matlab
for k = 1:lines
    i = from_bus(k);
    j = to_bus(k);
    y = 1 / (R(k) + 1i * X(k));
    Ybus(i,i) = Ybus(i,i) + y;
    Ybus(j,j) = Ybus(j,j) + y;
    Ybus(i,j) = Ybus(i,j) - y;
    Ybus(j,i) = Ybus(j,i) - y;
end
```

**Gauss-Seidel.** Each voltage is updated in turn from the latest values of the others:

$$
V_i^{(r+1)} = \frac{1}{Y_{ii}} \left[ \frac{P_i - jQ_i}{V_i^{*(r)}} - \sum_{k \ne i} Y_{ik} V_k \right]
$$

For the PV bus, $Q_2$ is computed first from the current voltages. The new $V_2$ then
keeps only its angle, and its magnitude is reset to 1.02 pu. The loop stops when the
changes in $V_2$, $V_3$ and $Q_2$ are all below $10^{-3}$.

**Newton-Raphson.** The unknowns $\delta_2$, $\delta_3$ and $\lvert V_3\rvert$ are
corrected together, with the voltage correction taken as
$\Delta\lvert V\rvert/\lvert V\rvert$:

$$
\begin{bmatrix} \Delta P_2 \\ \Delta P_3 \\ \Delta Q_3 \end{bmatrix} =
\begin{bmatrix} H & N \\ M & L \end{bmatrix}
\begin{bmatrix} \Delta\delta_2 \\ \Delta\delta_3 \\ \Delta\lvert V_3\rvert / \lvert V_3\rvert \end{bmatrix}
$$

The Jacobian is rebuilt every iteration. In the 3-bus script I wrote each element out
($H_{22}$, $H_{23}$, $N_{23}$, …). In the 5-bus script it is built in loops over the
buses with unknown angle and unknown magnitude. The Newton-type scripts start flat and
stop when the largest mismatch is below $10^{-3}$ pu ($10^{-6}$ for the 5-bus case).

**Decoupled NR** drops the $N$ and $M$ blocks and solves
$H\,\Delta\delta = \Delta P$ and $L\,(\Delta\lvert V\rvert/\lvert V\rvert) = \Delta Q$,
still recomputing $H$ and $L$ each iteration. **Fast decoupled** replaces them with
constant matrices from the Y-bus susceptances, built once: $B' = -B_{(2:3,\,2:3)}$ and
$B'' = -B_{33}$. The script printed $B' = \begin{bmatrix} 60 & -40 \\ -40 & 55 \end{bmatrix}$
and $B'' = 55$.

**DC load flow.** With flat voltage magnitudes, small angle differences and no
resistance, real power becomes linear, $P = B\,\delta$, with $B$ built from $1/X$.
Removing the slack row and column gives the angles in one solve. My script also uses
the same $B$ in a linear $Q$–$\lvert V\rvert$ relation to estimate the load-bus
voltages and the generator reactive powers.

**Off-nominal tap.** With tap $t$ on the bus-4 side, the transformer adds

$$
\begin{bmatrix} I_4 \\ I_5 \end{bmatrix} =
\begin{bmatrix} y/t^2 & -y/t \\ -y/t & y \end{bmatrix}
\begin{bmatrix} V_4 \\ V_5 \end{bmatrix}
$$

to the Y-bus. The script writes $y/t^2$ as $y/t + y(1-t)/t^2$, which is the series
branch plus the bus-4 shunt of the π-equivalent.

## Results

### 3-bus system: four methods

| Method | Iterations | $\delta_2$ (°) | $\lvert V_3\rvert$ (pu) | $\delta_3$ (°) | $Q_2$ (MVAr) | $P_1$ (MW) | $Q_1$ (MVAr) |
|---|---|---|---|---|---|---|---|
| Gauss-Seidel | 11 | −0.4685 | 1.0043 | −0.9593 | 55.01 | 50.83 | 7.16 |
| Newton-Raphson | 2 | −0.4710 | 1.0043 | −0.9612 | 55.13 | 50.98 | 7.10 |
| Decoupled NR | 9 | −0.4709 | 1.0044 | −0.9619 | 55.06 | 50.99 | 7.08 |
| Fast decoupled | 9 | −0.4709 | 1.0044 | −0.9620 | 55.06 | 50.99 | 7.08 |

$\lvert V_1\rvert = \lvert V_2\rvert = 1.0200$ pu throughout. For the Newton-type
methods, "iterations" counts the updates made before the mismatch test passed.

- **Newton-Raphson** was already close after one update ($\delta_2 = -0.4557^\circ$,
  $\lvert V_3\rvert = 1.0046$ pu, $\delta_3 = -0.9406^\circ$) and converged after the second.
- **The decoupled methods** approached the answer with a damped swing. For decoupled
  NR, $\delta_3$ went −1.2958°, −1.0682°, −0.8921°, −0.9390°, −0.9757° before settling
  near −0.96°. Fast decoupled took almost the same path (−1.3481°, −1.0624°, −0.8836°,
  …), and both stopped at iteration 9.
- **Gauss-Seidel** stopped on its own criterion while $\delta_2$ was still moving by
  about 0.002° per iteration (−0.4667° to −0.4685° between iterations 10 and 11). That
  is why its values fall slightly short of Newton-Raphson's.

The comparison script plots the largest mismatch per iteration on a log scale. Read off
that plot, the NR mismatch falls from about $10^{-2}$ after one update to below
$10^{-5}$ after two. The DNR and FDLF curves lie almost on top of each other, roughly
halving the mismatch each iteration, and cross the $10^{-3}$ tolerance at iteration 9.

### 4-bus DC load flow

| Bus | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| $\delta$ (°) | 0.0000 | −0.3820 | −1.1459 | −6.8755 |
| $\lvert V\rvert$ (pu) | 1.0200 | 1.0200 | 1.0110 | 0.9510 |

The slack supplies $P_1 = 50.00$ MW. With bus 2's 50 MW that exactly meets the 100 MW
load, as it must in a lossless model. The linear $Q$ estimate gives $Q_1 = 15.00$ MVAr
and $Q_2 = 45.00$ MVAr, which also sum to the load. Most of the angle spread is across
the 3–4 line, which carries the whole 100 MW.

### 5-bus system with tap changer

The largest mismatch went $1.50$, $1.28\times10^{-1}$, $1.51\times10^{-3}$,
$8.55\times10^{-7}$: converged in 3 iterations. The error is roughly squared at each
step, which is the quadratic convergence Newton-Raphson should show.

| Bus | $\delta$ (°) | $\lvert V\rvert$ (pu) | $P$ (pu) | $Q$ (pu) |
|---|---|---|---|---|
| 1 | 0.0000 | 1.0000 | 0.0031 | −0.0501 |
| 2 | −0.0088 | 1.0000 | 1.5000 | 0.6402 |
| 3 | −5.9773 | 0.9607 | −0.5000 | −0.1000 |
| 4 | −4.4344 | 0.9644 | 0.0000 | 0.0000 |
| 5 | −9.8835 | 0.9991 | −1.0000 | −0.5000 |

Bus 2 generates 150 MW against 150 MW of load, so the slack bus supplies only the
losses: 0.0031 pu, or 0.31 MW. With the tap at 0.915, bus 5 sits at 0.9991 pu. That
is above bus 4 at 0.9644 pu, even though bus 5's load is fed through the transformer.

## How I checked the 3-bus results

For assignment 2 I also solved the 3-bus system by hand, on ten handwritten pages kept
as a separate PDF. They cover:

- the NR iterations to convergence ("all mismatches $< 10^{-4}$" at iteration 3, which
  is two updates);
- the first decoupled NR and fast decoupled iterations;
- the line flows, losses and a power balance.

| Quantity | By hand | NR program |
|---|---|---|
| $V_2$ | $1.02\angle -0.4711^\circ$ pu | $1.0200\angle -0.4710^\circ$ pu |
| $V_3$ | $1.0043\angle -0.9611^\circ$ pu | $1.0043\angle -0.9612^\circ$ pu |
| $P_1$, $Q_1$ | 50.98 MW, 7.11 MVAr | 50.98 MW, 7.10 MVAr |
| $Q_2$ | 55.15 MVAr | 55.13 MVAr |

The hand NR path differed from the program's: after one update the sheets have
$\lvert V_3\rvert = 1.0033$ pu, while the program has 1.0046 pu. Both still reached the
same converged point. The first fast decoupled iteration by hand ($-0.4213^\circ$,
$-1.3481^\circ$, 1.0091 pu) matches the program's to four decimals.

The sheets then close the power balance. Line losses are 0.03, 0.32 and 0.62 MW and
0.07, 0.96 and 1.24 MVAr (lines 1–2, 1–3 and 2–3). Total generation is 100.98 MW and
62.26 MVAr, against 100 MW and 60 MVAr of load plus those losses. That agrees to within
0.01 MW and 0.01 MVAr, which is rounding. Line flows and losses exist only in the hand calculation; the
programs stop at the bus injections.

## What I would do next

These are plans. Most of them are what next semester's Computer Methods in Power System
laboratory (EE6P057) asks for anyway.

- **One package, not one script per method.** The goal is a function per method that
  takes bus and line data and returns voltages, flows and losses. The 5-bus script's
  loop-built Jacobian is the form to start from.
- **Line flows and losses in code,** so the hand check becomes an automatic one.
- **A sparse Y-bus,** assembled directly in sparse form.
- **The standard fast decoupled form.** My FDLF uses the raw $\Delta P$ and $\Delta Q$
  rather than $\Delta P/\lvert V\rvert$ and $\Delta Q/\lvert V\rvert$. It converged here,
  with every voltage close to 1 pu, but I want the textbook form before a larger
  system.
- **Generator $Q$ limits,** with PV-to-PQ switching. None of these systems needed it.
- **Validation on the IEEE 14- and 30-bus systems** against their published solutions.
- A small fix: the comparison plot labels its tolerance line "1e-6", but the tolerance
  in that script is $10^{-3}$.

## Code

Not yet public. The scripts will be linked here once they are consolidated and checked
against the IEEE test cases.
