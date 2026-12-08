# Turbine Blade Inspection Robot

**Microwave non-destructive testing (NDT) for wind turbine blades: a feasibility study towards a deployable inspection robot.**
MEng group project, University of Manchester, 2026–27. This repository is a development log of work in progress.

![Vacuum crawler concept climbing a curved blade section](media/gifs/hero.gif)

| | |
|---|---|
| **Status** | In progress. The B1 probe test buggy is printed and assembled; the R11 vacuum crawler is designed; WP6 adhesion testing is planned for spring 2027. |
| **My role** | WP3 Traversal and Motor Control, and WP6 Adhesion and Retention Feasibility. Mechanical design of the B1 buggy and the R-series crawlers (R3 to R11). |
| **Interactive explainer** | [WP6 in the browser](https://reek3r.github.io/Turbine-Blade-Inspection-Robot/): a three.js walkthrough of the adhesion problem and design |
| **Team** | Six MEng students, one work package each. Industrial sponsor: Microwave Inspection Technologies Ltd. |

---

## The problem

Wind turbine blades are made of glass-fibre reinforced polymer (GFRP). The damage that ends a blade's life, such as delamination, voids and water ingress, forms **under the surface**. Today blades are inspected by technicians on ropes or by drones carrying cameras or thermal imagers. Both are slow and weather-limited, and the cameras only see the surface.

Microwaves pass through GFRP and reflect off changes inside it. This works without contact or couplant and at low power. The technique works in a laboratory. This project asks whether it can be **taken onto a blade**.

## The approach

A small robot holds itself onto the blade with suction. It carries a microwave probe at a fixed stand-off from the surface and scans it across the blade. It records the reflected signal (S11) from a vector network analyser (VNA) at every known position, so the readings can be built into a C-scan map of what is under the surface.

```mermaid
flowchart LR
    Pi["Raspberry Pi 5<br/>plans the scan, logs data"] -- SCPI --> VNA["Vector network analyser<br/>S11 magnitude and phase"]
    Pi -- UART --> Ard["Arduino<br/>step pulses, encoder counts"]
    Ard --> Drv["A4988 drivers"] --> Mot["Gantry motor<br/>2 × drive motors (NEMA 23)"]
    Enc["AMT102-V encoders"] --> Ard
    Ard -- "trigger every 1 mm" --> VNA
    VNA --> Log["Position-tagged readings"] --> Map["C-scan map"]
```

---

## My work

### WP6: staying on a vertical blade

A parked blade is often vertical, so the robot has to hold its own weight on a wet, smooth, non-magnetic surface. I sized the load case at 90° with a safety factor of 2:

| | |
|---|---|
| Platform weight (7 kg design mass) | 7 × 9.81 = **68.67 N** |
| With safety factor 2 | **137.34 N** of friction needed |
| Friction coefficient 0.5 | **274.68 N** of suction force required |
| Shared between two suction shields | **≈137 N per shield** |

<p>
<img src="media/gifs/wp6-force.gif" width="49%" alt="Load case at 90 degrees">
<img src="media/gifs/wp6-half.gif" width="49%" alt="Shield size against pressure drop">
</p>

- **Why suction:** GFRP is not magnetic, so magnets are out. Adhesives leave residue on the blade and fail on wet or dusty surfaces.
- **Shield size:** at the blower's maximum pressure drop (6.5 kPa, the manufacturer's figure for the WS7040), each shield needs at least 211 cm². I designed for about half that pressure, which gives about 408 cm² per shield. That leaves margin for leaks and a real blower that underperforms its datasheet.
- **Active airflow:** the shields don't rely on a perfect seal. A blower keeps pulling air through a controlled leak under a brush-strip skirt, so the pressure holds on an uneven or curved surface.

<p>
<img src="media/gifs/wp6-air.gif" width="49%" alt="Airflow through the suction shield">
<img src="media/gifs/wp6-lid.gif" width="49%" alt="Suction shield lid and walls">
</p>

The test plan is one shield with hanging weights on a vertical surface, dry and then wet, with a go/no-go point in March 2027.

### WP3: moving and measuring precisely

| Target | Value |
|---|---|
| Gantry (probe) step | 1 mm ± 10% |
| Forward (drive) step | 2 mm ± 10% |
| Scan rate | 50 readings/s ± 10% |

- **Control chain:** the Raspberry Pi plans the scan and sends commands to an Arduino over UART. The Arduino drives the stepper motors through A4988 drivers.
- **Closed loop on position:** AMT102-V encoders count the real motion, and the robot homes before every scan. The VNA is triggered every 1 mm of *measured* travel, not every commanded step, so each reading is tied to where the probe actually was.
- **Scan pattern:** serpentine. The probe crosses a 200 mm strip at 50 mm/s (4 s per line), then the platform steps forward (0.5 s). One metre of blade takes about 15 minutes.

<p>
<img src="media/gifs/w3-chain.gif" width="49%" alt="Motor control chain">
<img src="media/gifs/w3-home.gif" width="49%" alt="Homing and encoder check">
</p>
<p>
<img src="media/gifs/w3-trig.gif" width="49%" alt="Encoder-triggered readings">
<img src="media/gifs/w3-serp.gif" width="49%" alt="Serpentine scan pattern">
</p>

### Mechanical design

<p>
<img src="media/renders/b1.jpg" width="49%" alt="B1 probe test buggy">
<img src="media/renders/r11.jpg" width="49%" alt="R11 vacuum crawler">
</p>

**B1, probe test buggy (printed and assembled).** A four-wheel, belt-driven buggy that carries the probe on a gantry, used to prove the scanning chain before adding suction.
- 300 mm 2040 extrusion gantry, MGN12 rail and TR8 lead screw, giving 223 mm of probe travel.
- Every printed part prints flat without supports on a 300 × 300 mm bed.
- A swappable stand-off module holds the probe on a spring Z-float with a roll pivot. Two rolling balls keep the probe face 2 mm off the surface.

**R11, vacuum crawler (designed).** The full robot: about 428 × 412 mm and about 7 kg, with short tracks and two wide suction pads.
- The probe sits between the pads on a spring Z-float with a three-ball rolling foot.
- Two optical-flow sensors beside the probe measure position and heading.
- Hand checks of the physics: about 2.4 safety factor in a straight climb and about 2 while turning on a vertical wall. On a blade of radius 1.5 m, the pad skirts and probe float absorb the surface curvature.

**Stand-in antenna.** The real 16–26 GHz probe isn't available yet, and the lab VNA in hand (a Keysight FieldFox) stops at 6 GHz. So I designed a 5 GHz patch antenna to test the whole RF chain on the robot. It tells metal from non-metal under the probe by looking for a second resonance in the S11 sweep. A single-frequency threshold fails when the surface is wet; the second resonance still works. Simulated in 3D (FDTD) across dry and wet glass fibre and metal at 2–4 mm stand-off.

### Design evolution: R3 to R11

![Design evolution from R3 to R11](media/renders/evolution.jpg)

The biggest lesson came from R10. It was about 570 mm long, and a turning check on a vertical wall gave a safety factor of **0.64**: the tracks would scrub and the robot would slide down whenever it changed heading. R11 went back to a compact square footprint with short tracks and wider pads. That raised the turning safety factor to about **2**, and the robot fits on a curved blade and prints on a desktop printer.

The full design log is in [design-notes/](design-notes/).

---

## Team milestones

The team's first prototype, an XY scanner with a substitute sensor, produced the project's first C-scan: **90 × 65 = 5,760 readings in 145 s**, resolving the shapes cut into the test sheet.

<p>
<img src="media/photos/proto_side.jpg" width="32%" alt="First prototype">
<img src="media/photos/proto_sheet.jpg" width="20%" alt="Test sheet">
<img src="media/photos/proto_cscan.jpg" width="32%" alt="First C-scan">
</p>

| Work package | Focus |
|---|---|
| WP1 | Microwave sensing and experimental procedure |
| WP2 | Platform, probe mounting and stand-off |
| **WP3** | **Traversal and motor control** (mine) |
| WP4 | Positioning and mapping |
| WP5 | Acquisition, data handling and coordination |
| **WP6** | **Adhesion and retention feasibility** (mine) |

![Comparing encoder and optical-flow positions (WP4)](media/gifs/wp4-check.gif)

## Next steps

- Scan with the real probe and VNA, and log readings with their positions.
- Generate C-scans from the position-tagged data.
- Baseline test of the scanning platform.
- WP6: single-shield suction test, dry then wet, then integrate suction onto the crawler if the test passes.

---

## Repository contents

| Folder | What's in it |
|---|---|
| [`media/gifs`](media/gifs) | Short animations used in this README |
| [`media/clips`](media/clips) | Full animation clips (MP4) for WP3, WP4 and WP6 |
| [`media/renders`](media/renders) | Renders of B1, R11 and the R3–R11 iterations |
| [`media/photos`](media/photos) | First prototype and first C-scan |
| [`cad`](cad) | 3D models: STL (opens in GitHub's 3D viewer) and glTF |
| [`design-notes`](design-notes) | Design log: decisions, physics checks, what failed and why |
| [`docs`](docs) | The interactive WP6 explainer (served with GitHub Pages) |

CAD source files are not published while the project is ongoing.

## Tools

Blender (CAD and renders), three.js (interactive explainer), Python (analysis and simulation), Raspberry Pi and Arduino (control), Bambu Lab H2D and Sidewinder X2 printers.
AI tools (Claude) helped produce the animations and visuals, and some analysis scripts, working from my own CAD, calculations and design decisions.

## Background reading

1. Global Wind Energy Council, *Global Wind Report 2026*.
2. L. Mishnaevsky Jr. and K. Thomsen, "Costs of repair of wind turbine blades: Influence of technology aspects", *Wind Energy* 23(12), 2247–2255, 2020.
3. L. Mishnaevsky Jr., "Sustainable end-of-life management of wind turbine blades: Overview of current and coming solutions", *Materials* 14(5), 1124, 2021.
4. P. Liu and C. Y. Barlow, "Wind turbine blade waste in 2050", *Waste Management* 62, 229–240, 2017.
