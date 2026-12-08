# Design log

Decisions, hand calculations and the problems that changed the design. Most recent first. All dimensions in mm unless stated.

## Design rules I work to

- The probe's measurement is the goal. The mechanics exist to make the sensor's job easy: a constant stand-off and a known position for every reading.
- Simplicity wins: the fewest parts and moving parts that do the job.
- A noticeable safety margin on every physical limit, never a design that sits on the boundary. Target safety factor 2 for a wet vertical climb.
- Anything that can only be settled physically, such as coax cable flex, is settled by a real test, not on paper.
- Modular subsystems (traversal, suction pads, probe gantry). Each can be tested alone, then dropped into the robot unchanged.
- Printed parts print flat without supports. Bought parts are standard stock sizes, such as 300 mm extrusion.

---

## B1S stand-off module: Z float and roll pivot (Dec 2026)

A swappable probe carrier for B1, bolted to the same four M3 inserts on the carriage plate as the fixed carrier it replaces.

- Base → 2 × Ø6 rods → spring-loaded slider on 2 × LM6UU → yoke → roll pivot (Ø4 dowels along the drive direction) → holder with 2 × Ø8 POM balls.
- Z float −6 to +23 mm; roll ±8° with hard stops; X, Y and pitch locked.
- Preload about 3.6 N nominal, about 7 N at +12 mm.
- Stand-off fixed at 2.0 mm by ball protrusion.
- Checked against real geometry, not bounding boxes: carriage sweep −110 to +112 mm clear at float 0 and +3 mm. The closest gap is 2.9 mm, base to belt.

## Stand-in antenna: 5 GHz patch (Nov 2026)

**Why:** the real 16–26 GHz probe isn't available, and the VNA in the lab (Keysight FieldFox N9912A) stops at 6 GHz. The stand-in lets the whole RF chain be tested on the robot now: calibration at the connector, coax routing and flex, and position-tagged logging. Its one job is to decide metal or non-metal under the probe.

- **Antenna:** inset-fed rectangular patch, 18.5 × 14.0 mm, on a 50 × 50 mm FR4 board (1.6 mm) with a full ground plane behind it. Resonant at 5.03 GHz in air, −33 dB.
- **Why a patch and not a bow tie:** no balun is needed, the ground plane shields the robot behind it, and its sharp resonance is the sensor.
- **Simulation:** a 3D FDTD model of the board, run over dry and wet glass fibre and a metal plate at 2–4 mm stand-off.
  - The air resonance agrees with the cavity-model hand calculation within 1%.
  - Mesh refinement moves it by 0.4%.

**What the simulation showed:**
- Metal close to the patch creates a second, low-loss resonance 0.3–0.5 GHz above the patch's own.
- Glass fibre only damps and broadens the patch's own resonance.
- A water film flattens the response.

So a single-frequency threshold fails: wet metal and wet GFRP read the same at 5.03 GHz. The decision has to use the shape of the sweep.

**Decision rule:** a dip at least 0.20 GHz above the antenna's own air resonance, deeper than −5 dB and at least 1.5 dB below its shoulders, means metal. Using the air resonance as the reference cancels the FR4 permittivity tolerance.

**A hand-built variant (HB1)** feeds the patch directly with the connector pin, so it can be made in an afternoon without ordering a PCB. In simulation it classified all ten test cases correctly, including the two the PCB version handled worst (1 mm of water, foot lifted).

**Limits to test, not assume:** the foot must stay in contact (at 4 mm stand-off the PCB version misses metal); 1 mm of water on metal is marginal; small metal objects give a partial shift.

## B1: probe test buggy (Nov 2026)

A four-wheel, belt-driven buggy to prove the scanning chain before adding suction. It is printed and assembled.

- **Gantry:**
  - 300 mm 2040 extrusion, MGN12 rail, TR8 lead screw with an anti-backlash nut.
  - 223 mm of probe travel, checked against the real meshes.
  - The far end of the screw floats in a bearing, so the screw is not over-constrained.
- **Drive:**
  - Geared steppers on the rear axle.
  - HTD 5M belts link the rear wheels to the front.
  - Wheels: TPU tyres (OD 80) on printed PETG hubs, with the belt teeth modelled from standard data.
  - Front axle slotted for belt tension.
- **Print fit:**
  - Side plates print on the H2D.
  - Cross members trimmed to 295 mm to fit a 300 × 300 bed, with printed 2.5 mm spacers. Squeezing the frame instead would have bent the plates and misaligned bearings and belts.
- **Electronics:**
  - Plain M3 hole grids rather than board-specific standoffs, so boards can move.
  - Wires are routed clear of the probe's path.
- **Revisions:**
  - rev1 couldn't turn and used a non-standard extrusion length.
  - rev2 moved to the 300 mm extrusion and belt 4WD.
  - rev3 designed motor mounting and cable routes.
  - rev4 removed over-constraint on the rear axle and lead screw.
  - rev5 redesigned the carriage plate and motor mount, because parts carried over from R11 weren't buildable.

## R11: vacuum crawler (Oct 2026)

Follows the R10 review below: a square footprint, short tracks, and wide pads that overhang the tracks.

- **Size and mass:** about 428 × 412 mm and about 6.9 kg; the physics is checked at 7.5 kg.
- **Pads:** 270 × 150 vacuum area each, operating at 6.2 kPa for 500 N total.
  - 4-convolution bellows give about 14 mm of float, plus foam.
  - Mounted at three points so the vacuum load goes into the plates in compression.
- **Probe:** spring Z-float on an MGN9 rail (about 18 mm lift) with a three-ball rolling foot 2 mm off the blade. Two optical-flow sensors on the foot measure heading.
- **Physics** (wet μ 0.4):
  - **Straight climb:** safety factor 2.45.
  - **Yaw on a vertical wall:** track contact length 180, gauge 368, L/2B = 0.245, so the safety factor is 1.95. It rises to about 2.5 with suction boosted to 8 kPa.
  - **Curvature:** the centre sagitta is 8.5 / 11.3 / 14.1 mm at blade radius 2 / 1.5 / 1.2 m. The skirt float (about 17 mm) covers it with margins of 2.0 / 1.5 / 1.2.
  - **Drive:** 0.96 N·m at the sprocket when yawing. The motor has a safety factor of about 3.5 against usable torque, and the stepper current is limited as a torque fuse.
- **Open:** minimum blade radius unknown. The design covers R 1.2 m at the limit and R 1.5 m with margin.

## R10 design review: why it was rejected (Oct 2026)

The pad module was sound; the vehicle built around it was not.

1. **It couldn't change lanes on a wall.** In a skid-steer model, both tracks scrub sideways while the robot yaws:
   SF = μ·N·(1 − L/2B)/(m·g).
   - R10: contact length L 470, gauge B 305, L/2B 0.77, so SF = **0.64**. It slides down during any heading change.
   - R9: SF 1.7.
   - A slower turn doesn't help: the scrub friction is there at any yaw rate.
2. **Curvature.** On a 2 m radius blade, a rigid 470 mm bogie line limits heading to about ±19° of spanwise (R9 managed ±42°). The probe was clamped, so the face would run 1–4 mm into the blade. That broke the earlier decision for a passive spring float.
3. **Not printable.** The inner and outer plates were about 560 mm long, more than the 420 mm diagonal of the largest bed.

Also: mass about 7.6 kg against the 7 kg baseline, 61 printed parts in the tracks alone, pads that couldn't be removed without removing a deck, and the centre of mass about 44 mm forward.

**Kept for R11:** the pad module, the probe between the pads, the coupler-protected gearbox, the common plate interface for interchangeable traversal, and the R9 gantry.

## Earlier iterations (R3 to R9)

R3 to R8 explored the layout: probe between two suction pads, tracks against wheels, and where the VNA and electronics sit. They led to these decisions:

- Drive motors stay inside the chassis.
- The VNA stays accessible and is never enclosed.
- One centrifugal blower per pad with pressure feedback, using active airflow through a controlled leak rather than a perfect seal.
- Pads stay flat, because the robot drives across the blade in more than one direction.
- Traversal must be interchangeable: tracks and a wheel option on the same chassis interface.

R9 was the first full robot with real components: blowers mounted directly on the pads, and modules that print on desktop printers.
