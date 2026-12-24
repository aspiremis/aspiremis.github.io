---
semester: 1
title: 'Autumn 2026 — Foundations'
period: 'July – November 2026'
session: 'Autumn 2026-27'
status: completed
summary: >-
  Six courses: two core theory courses, the analysis laboratory, and three electives
  covering power quality, high voltage engineering and renewable energy sources. Most
  of the written work was in MATLAB: load-flow solvers, scheduling and dispatch, and a
  battery ramp-rate study for the renewables seminar.
courses:
  - code: EE6L061
    name: Power System Analysis and Operation
    ltp: '3-1-0'
    credits: 4
    type: Core
    instructor: Prof. S. R. Samantaray
    note: >-
      Four modules. Load flow (18 h): Y-bus formulation, Gauss-Seidel,
      Newton-Raphson, decoupled methods, line flows and losses, AC-DC systems. State
      estimation (14 h): least squares, static and dynamic, tracking. Optimal
      system operation (18 h): economic dispatch, unit commitment, hydrothermal
      scheduling, security and contingency analysis. Load forecasting (6 h): time
      series, Kalman filters, restructured markets.
  - code: EE6L062
    name: Distribution Systems Engineering
    ltp: '3-1-0'
    credits: 4
    type: Core
    instructor: Dr. Pankaj Dilip Achlerkar
    note: >-
      Five modules. Load modelling (8 h): static ZIP, exponential and polynomial
      models, dynamic composite models. Distribution system features (2 h):
      substation layouts, grounding, feeder structures. Load flow and short-circuit
      analysis (25 h): backward-forward sweep, Gauss implicit Z-bus, Monte Carlo
      probabilistic load flow, phase-variable fault analysis. Approximate analytical
      methods (15 h): voltage drop and loss estimation, optimal DG and capacitor
      placement, hosting capacity, reconfiguration. Advanced topics (6 h).
  - code: EE6P056
    name: Power System Analysis and Operation Laboratory
    ltp: '0-0-3'
    credits: 2
    type: Core Lab
    instructor: Dr. Pankaj Dilip Achlerkar
    note: >-
      Run as five hardware experiments before the mid-semester exam and five MATLAB
      experiments after it. The ones I performed are written up in the
      Laboratory Academy.
  - code: EE6L002
    name: Electric Power Quality
    ltp: '3-0-0'
    credits: 3
    type: Elective
    instructor: Dr. Narsa Reddy Tummuru
    note: >-
      Power quality events and their sources, international standards, monitoring
      and the signal processing behind it, passive tuned and detuned L-C filters,
      and active filters (STATCOM, DVR and UPQC), including their control design.
  - code: EE6L009
    name: High Voltage Engineering
    ltp: '3-0-0'
    credits: 3
    type: Elective
    instructor: Dr. Bidhan Biswas
    note: >-
      Generation of high DC, AC and impulse voltages and currents; impulse generator
      design and control; measurement of high and peak voltages; breakdown in
      gaseous, liquid and solid dielectrics; electric stress in different geometries
      and insulation design; testing of high-voltage apparatus. Assignments were done
      in groups of three.
  - code: EE6L006
    name: Renewable and Distributed Energy Sources
    ltp: '3-0-0'
    credits: 3
    type: Elective
    instructor: Dr. Abhineet Prakash
    note: >-
      Grid integration challenges for renewables and storage; controller design for
      grid-connected and islanded microgrid operation; limits of linear controllers
      and nonlinear alternatives; voltage and frequency regulation and power dispatch
      in distributed generators; optimal capacity sizing; large-scale integration.
      Assessed through a seminar on a published paper.
labs:
  - 'Hardware 1: voltage regulation of a transmission line model under R, L and C loads, and its P–V curve'
  - 'Hardware 2: overcurrent protection of a three-phase induction motor'
  - 'Hardware 4: numerical over/under-voltage and over/under-frequency relays'
  - 'Hardware 5: ZIP load model, fitted to readings from a programmable electronic load'
  - 'Software 1: full-cycle Fourier phasor estimation'
  - 'Software 2: Newton-Raphson load flow on 3-, 9-, 39- and 68-bus systems'
  - 'Software 4: weighted least-squares state estimation'
  - 'Software 5: unit commitment by dynamic programming, with economic dispatch'
highlights:
  - 'Wrote Gauss-Seidel, Newton-Raphson, decoupled and fast decoupled load flows in MATLAB for one 3-bus system, compared their convergence, and checked against a hand calculation'
  - 'Extended the solvers to a DC load flow (4-bus) and to Newton-Raphson with a tap-changing transformer (5-bus)'
  - 'Hydrothermal scheduling by the first-order gradient method, and unit commitment by dynamic programming'
  - 'Analysed hourly demand for India and five regions over 2019–2023, and sized a capacitor bank against a time-of-day tariff'
  - 'Renewables seminar: a MATLAB study of battery cycling under PV ramp-rate control, built on a 2023 IEEE Transactions on Industry Applications paper'
  - 'Built Simulink models of a cascade transformer and of half-wave and full-bridge HV DC supplies for my parts of the HVE group assignments'
  - 'Group project with two classmates: multi-DG placement on the IEEE 33-bus feeder using backward-forward sweep and particle swarm optimisation'
books:
  - title: Power System Analysis
    author: Hadi Saadat
  - title: Distribution System Modeling and Analysis
    author: William H. Kersting
  - title: Electric Power Distribution System Engineering
    author: Turan Gönen
  - title: High Voltage Engineering
    author: C. L. Wadhwa
  - title: Renewable and Efficient Electric Power Systems
    author: Gilbert M. Masters
conferences: []
achievements:
  - 'Admitted to M.Tech Power Systems Engineering, IIT Bhubaneswar'
---

## What the semester covered

Two core courses carried the semester. **Power System Analysis and Operation
(EE6L061)** treats the transmission system: load flow, state estimation, dispatch and
scheduling. **Distribution Systems Engineering (EE6L062)** covers the networks where
those methods need adapting: radial feeders, resistive lines, unbalanced loads. The
laboratory (**EE6P056**) ran alongside both.

The three electives went in different directions. Power quality looks at the waveform
itself, high voltage engineering at insulation and testing, and renewable and
distributed energy sources at integrating inverter-based generation.

## The coursework

**EE6L061** came with six assignments, all of them in MATLAB:

1. A Y-bus builder for an *n*-bus network, then Gauss-Seidel load flow on a 3-bus
   system.
2. Newton-Raphson, decoupled Newton-Raphson and fast decoupled load flow on the same
   3-bus system, with a convergence comparison and a hand calculation to check against.
3. DC load flow on a 4-bus system.
4. Newton-Raphson on a 5-bus system with a tap-changing transformer.
5. Hydrothermal scheduling by the first-order gradient method.
6. Unit commitment for two units by dynamic programming.

**EE6L062** had two assignments. The first was a demand analysis of hourly load for
India and five regions over 2019–2023: load curves, load and diversity factors, and a
least-squares trend. The second sized a capacitor bank to minimise a monthly bill
under a time-of-day tariff, including the payback.

The **High Voltage Engineering** assignments were group work. My parts included the
Simulink models for a cascade transformer and for half-wave and full-bridge rectifier
DC supplies, and the measurement questions in the third assignment.

## The laboratory

This was my first time working in an electrical engineering laboratory. Of the ten
experiments I performed eight:

- **Hardware:** 1, 2, 4 and 5.
- **Software:** 1, 2, 4 and 5.

The ones with a full write-up are in the
[Laboratory Academy](/lab/psao), with the readings I actually took.

## Projects

- **Renewables seminar.** A MATLAB study of how ramp-rate control of a PV plant cycles
  its battery, built on González-Moreno et al., *IEEE Transactions on Industry
  Applications*, 2023. It is written up on the [projects page](/projects).
- **Distribution group project.** With two classmates: optimal placement and sizing of
  multiple distributed generators on the IEEE 33-bus feeder, using a backward-forward
  sweep load flow and particle swarm optimisation.

## What carries into Semester 2

- The load-flow assignments are the starting point for the Computer Methods
  laboratory (EE6P057), which asks for the same methods done properly: sparse, in
  both coordinate systems, and validated on larger systems.
- The fault and phasor-estimation work feeds Power System Protection (EE6L004).
- Thesis Part-1 begins. That means fixing a guide and a direction, and starting the
  literature survey.
