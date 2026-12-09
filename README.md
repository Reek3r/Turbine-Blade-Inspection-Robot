# Turbine Blade Inspection Robot

**A climbing robot that scans wind turbine blades with microwaves to find damage under the surface.**
Engineering development log of my MEng project work at the University of Manchester, 2026–27. Work in progress.

![Crawler concept climbing a curved blade section](media/gifs/hero.gif)

| | |
|---|---|
| **Built** | B1 probe test buggy (printed and assembled); a hand-built 5 GHz patch antenna standing in for the microwave probe; first VNA scans processed from A-scans into a B-scan |
| **Designed** | R11 vacuum crawler: tracks, two suction pads, probe gantry with a floating stand-off foot |
| **Next** | Suction pad test on a vertical surface, dry and wet; scanning runs on B1 with the antenna |
| **Interactive** | [Adhesion explainer in the browser](https://reek3r.github.io/Turbine-Blade-Inspection-Robot/) (three.js) |

This is part of a six-person MEng team project with an industrial sponsor, Microwave Inspection Technologies Ltd. This repository documents my own engineering: the robot's mechanical design from first concept to the current prototypes, its adhesion and drive physics, the probe stand-off, the stand-in antenna and the build.

---

## The challenge

Wind turbine blades are glass-fibre composite. The damage that ends a blade's life, such as delamination, voids and water ingress, forms under the surface. Today blades are inspected from ropes or by drones carrying cameras, which only see the surface. Microwaves pass through glass fibre and reflect off what is inside it, with no contact or couplant. The technique works in a lab; the robot is what takes it onto a blade.

The robot has to:
- **Hold onto the blade** when it's wet, smooth, curved, not magnetic and often vertical.
- **Carry the probe** (5 × 5 × 17 cm, held by its body; nothing may touch the conical tip) at a **constant stand-off** while the surface curves under it.
- **Know where every reading was taken**, so the readings can be stitched into an image.
- **Run on a tether** (a battery is unrealistic at this weight) and stay light enough for a drone to place it later.
- **Be buildable now:** desktop-printed, modular parts, with bought parts from approved suppliers only.

## The robot

<p>
<img src="media/renders/r11.jpg" width="49%" alt="R11 vacuum crawler">
<img src="media/renders/b1.jpg" width="49%" alt="B1 probe test buggy">
</p>

**R11 vacuum crawler** (left, designed) and **B1 test buggy** (right, built).

The robot is built as separate modules: **traversal** (tracks or wheels), **adhesion** (suction pads with their own blowers), the **probe gantry** with its stand-off mechanism, and **electronics**. Each module can be tested on its own and then bolts into the robot unchanged. B1 is that idea in practice: it takes the drive and gantry from the crawler design, without suction, so the scanning chain can be proven first.

### Design evolution

![R9, R10, R11 and B1](media/renders/evolution.jpg)

---

## Adhesion: staying on a vertical blade

<p>
<img src="media/gifs/adhesion-load-case.gif" width="49%" alt="Load case on a vertical surface">
<img src="media/gifs/adhesion-airflow.gif" width="49%" alt="Airflow through a suction pad">
</p>

- **Physics first.** On a vertical surface, the friction under the pads must hold the robot's whole weight. With a 7 kg robot, a safety factor of 2 and a friction coefficient of 0.5, the pads have to clamp with about **275 N**.
- **Why suction:** glass fibre isn't magnetic, and adhesives leave residue and fail on wet or dusty surfaces.
- **The first pump was rejected on physics.** A small diaphragm pump (−80 kPa, 12 L/min) has plenty of pressure but far too little flow. With any leak under the pad, the pressure collapses.
- **Active airflow instead of a perfect seal:** one centrifugal blower per pad keeps pulling air through a controlled leak under a soft skirt, with pressure feedback.
  - The first blower chosen (WS9290) turned out to be a blow-type fan.
  - It was replaced by a suction blower (WS10690), mounted directly on the pad with no hose.
- **Sizing is an optimisation, not a single answer.** The pressure needed falls as pad area grows (ΔP = F/A). A bigger pad needs less pressure but has a longer edge that leaks, sits worse on a curved blade and adds mass.
- **Pads stay flat** (the robot drives across the blade in more than one direction). They float on a printed TPU bellows to follow the curvature.

<p>
<img src="media/gifs/adhesion-pad-sizing.gif" width="49%" alt="Pad area against pressure drop">
<img src="media/gifs/adhesion-pad-assembly.gif" width="49%" alt="Suction pad assembly">
</p>

## Traversal: why R10 was scrapped

On a wall, every heading change makes the tracks scrub sideways, and that scrub uses up the friction holding the robot up. A skid-steer model gives the turning safety factor:

SF = μ·N·(1 − L/2B) / (m·g), where L is the track contact length and B the track gauge.

| | Contact length / gauge | Turning SF |
|---|---|---|
| R9 | 230 / 300 | 1.7 |
| **R10** | 470 / 305 | **0.64**: it slides down whenever it turns |
| **R11** | 180 / 368 | **1.95** (about 2.5 with suction boosted during the turn) |

R10 was also too long to follow blade curvature, and its plates were longer than any printer bed. R11 went back to a compact, square footprint (about 428 × 412 mm) with short tracks and wide pads overhanging them.

On the drive side, I sized torque at the sprocket for climbing and turning (about 1 N·m) and kept the gearbox's radial load within half its rating. The stepper current is limited so the motor slips before the gearbox is overloaded. Tracks and pneumatic tyres share one chassis interface, so the two can be compared on the same robot.

## Probe stand-off: a constant gap on a curved surface

- **Passive, not motorised.** The probe rides on a spring-loaded Z-float and touches the blade through rolling balls, which hold the face 2 mm off the surface. A single roll pivot, along the drive direction, lets it follow the chordwise curve.
- **Measured, not just compliant.** The Z position is recorded with each reading, which also maps the blade's curvature.
- **On B1** this is a swappable module on the same four screws as the fixed carrier: Z float −6 to +23 mm, roll ±8°. Clearances were checked against the real geometry across the whole gantry sweep.

## Scanning and control

```mermaid
flowchart LR
    Pi["Raspberry Pi<br/>plans the scan, logs data"] -- SCPI --> VNA["Vector network analyser<br/>S11"]
    Pi -- UART --> Ard["Arduino<br/>step pulses, encoder counts"]
    Ard --> Drv["Stepper drivers"] --> Mot["Gantry motor<br/>drive motors"]
    Enc["Encoders"] --> Ard
    Ard -- "trigger every 1 mm of measured travel" --> VNA
    VNA --> Log["Position-tagged readings"] --> Img["A-scan → B-scan → C-scan"]
```

- The robot **homes before every scan**, and encoders check each commanded step.
- A reading is triggered every 1 mm of **measured** travel, so every reading is tied to where the probe actually was.
- **Serpentine pattern:** the probe sweeps across a strip, then the platform steps forward.

<p>
<img src="media/gifs/control-chain.gif" width="49%" alt="Control chain">
<img src="media/gifs/control-homing.gif" width="49%" alt="Homing and encoder check">
</p>
<p>
<img src="media/gifs/control-triggered-readings.gif" width="49%" alt="Encoder-triggered readings">
<img src="media/gifs/control-serpentine-scan.gif" width="49%" alt="Serpentine scan">
</p>

## Stand-in antenna and first scans

The real 16–26 GHz probe isn't available yet, and the VNA in the lab (a Keysight FieldFox) only reaches 6 GHz. To keep moving, we built a 5 GHz antenna to stand in for the probe. Its job is to tell metal from non-metal under the robot and to exercise the whole RF chain: calibration, cable routing and flex, and position-tagged logging.

- **Patch, not bow tie.** A bow tie looks simpler, but it needs a balun, radiates backwards into the robot, and moves with every flex of the coax. A patch feeds straight from the connector, its ground plane shields the robot behind it, and its sharp resonance is the sensor.
- **Simulated before building:** a 3D electromagnetic (FDTD) model of the board, run over dry and wet glass fibre and metal at 2–4 mm stand-off.
  - A single-frequency threshold fails, because wet metal and wet glass fibre read the same at one frequency.
  - Metal creates a second resonance 0.3–0.5 GHz above the antenna's own, and the classifier looks for that.
- **Hand-built:** the antenna is fed directly by the connector pin and made from copper-clad FR4, so it could be built in the lab without waiting for a PCB order. The hardest part of the build was removing the unwanted copper cleanly.
- **First scans:** VNA sweeps (A-scans) taken along a line were processed into a B-scan. Results to follow as the test set grows.

## Build log: B1

B1 is printed and assembled. Problems solved on the way:

- **Printer bed limits:** the cross members were trimmed to 295 mm so they fit a 300 × 300 mm bed, with printed 2.5 mm spacers to close the gap. Squeezing the frame instead would have bent the side plates and misaligned the bearings and belts.
- **Flat printing:** a hub's D-flat stuck 0.1 mm below the bed face, and some platform features stood 0.5 mm proud. All were fixed so every part prints flat without supports.
- **Belt wheels:**
  - The flanges were changed to solid 30° cones, with no holes and nothing printed in mid-air, to stop the belt riding up.
  - The pulley teeth were modelled from the standard HTD 5M profile.
- **Motors:** the integrated lead-screw motor couldn't be sourced from an approved supplier, so the gantry is driven by a short NEMA 17 through a coupler. Motors are the most expensive parts, so every motor is checked against the design before ordering.
- **Wiring:** an open electronics deck over the drive motors with plain M3 hole grids, so boards can move. Cables are routed so nothing crosses the probe's path.

Real photos of the build and test rig will be added here.

## Next steps

- Single suction pad test with hanging weights on a vertical surface, dry then wet.
- Scanning runs on B1 with the antenna, then calibrate the metal/non-metal classifier on real samples.
- Coax flex test with the cable routed as it will run on the robot.
- Integrate suction onto the crawler if the pad test passes.

---

## Repository contents

| Folder | What's in it |
|---|---|
| [`media/gifs`](media/gifs) | Short animations used in this README |
| [`media/clips`](media/clips) | Full animation clips (MP4) |
| [`media/renders`](media/renders) | Renders of R9, R10, R11 and B1 |
| [`cad`](cad) | 3D models: STL (opens in GitHub's 3D viewer) and glTF |
| [`design-notes`](design-notes) | Detailed design log: decisions, physics checks, what failed and why |
| [`docs`](docs) | The interactive adhesion explainer (served with GitHub Pages) |

CAD source files are not published while the project is ongoing.

## Tools

Blender (CAD and renders), Python (analysis and simulation), three.js (interactive explainer), KiCad, Raspberry Pi and Arduino (control), Bambu Lab H2D and Sidewinder X2 printers.
AI tools (Claude) assisted with CAD scripting, simulation code, animations and visuals. The requirements, design decisions, reviews and the build are mine.

## Background reading

1. Global Wind Energy Council, *Global Wind Report 2026*.
2. L. Mishnaevsky Jr. and K. Thomsen, "Costs of repair of wind turbine blades: Influence of technology aspects", *Wind Energy* 23(12), 2247–2255, 2020.
3. L. Mishnaevsky Jr., "Sustainable end-of-life management of wind turbine blades: Overview of current and coming solutions", *Materials* 14(5), 1124, 2021.
4. P. Liu and C. Y. Barlow, "Wind turbine blade waste in 2050", *Waste Management* 62, 229–240, 2017.
