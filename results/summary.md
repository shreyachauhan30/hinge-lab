# Hinge Lab results

Generated 2026-11-23T16:11:57.640Z from 3 file(s).

## Environment

| Platform | OS version | isAvailable() | getHinge() at launch |
| --- | --- | --- | --- |
| ios | 27.1 | true | 180.0° fullyOpen |
| ios | 27.1 | true | 0.0° closed |
| ios | 27.0 | false | null |

Hinge commands retried after a CLI settle timeout: 5 of 4292 (calib-portrait-3 → 117°, calib-portrait-3 → 111°, calib-landscape-1 → 31°, calib-landscape-1 → 103°, steps-A-none-3 → 60°). Excluded from command-timing figures.

## Angle accuracy (calibration, settled values)

| Requested (°) | Reported, mean (°) | Max deviation (°) |
| --- | --- | --- |
| 0 | 0.0 | 0.0 |
| 15 | 19.2 | 4.2 |
| 30 | 33.3 | 3.3 |
| 45 | 47.5 | 2.5 |
| 60 | 61.7 | 1.7 |
| 75 | 75.8 | 0.8 |
| 90 | 90.0 | 0.0 |
| 105 | 104.2 | 0.8 |
| 120 | 118.3 | 1.7 |
| 135 | 132.5 | 2.5 |
| 150 | 146.7 | 3.3 |
| 165 | 160.8 | 4.2 |
| 180 | 180.0 | 0.0 |

Across all 2166 steps: mean absolute deviation 2.46°, max 5.44°.
Hinge CLI call duration: mean 1111 ms, p95 1681 ms.
Time from command start to the last hinge event of the step (settling): mean 1044 ms, p95 1599 ms.

## Status transition points

| Orientation | Change | Direction | Mean angle (°) | Range (°) | n |
| --- | --- | --- | --- | --- | --- |
| landscape | closed → partiallyOpen | opening | 174.1 | 174.1–174.1 | 3 |
| landscape | fullyOpen → partiallyOpen | closing | 174.1 | 174.1–174.1 | 3 |
| landscape | partiallyOpen → closed | closing | 12.8 | 0.0–19.2 | 3 |
| landscape | partiallyOpen → fullyOpen | opening | 180.0 | 180.0–180.0 | 3 |
| portrait | closed → partiallyOpen | opening | 174.1 | 174.1–174.1 | 3 |
| portrait | fullyOpen → partiallyOpen | closing | 174.1 | 174.1–174.1 | 3 |
| portrait | partiallyOpen → closed | closing | 19.2 | 19.2–19.2 | 3 |
| portrait | partiallyOpen → fullyOpen | opening | 180.0 | 180.0–180.0 | 3 |

Tabletop boundary used for the flap phase: 177.0°.

## Latency (15° steps), mean / p95 in ms

| Implementation | JS load | Command → native event | UI → JS delivery | Native event → lid update | Hinge updates applied | Status change → tabletop UI | Renders per run |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A: useHinge() | heavy | 734 / 804 | 20.3 / 47.0 | 20.1 / 46.0 | 100% | 24.9 / 48.0 | 34 |
| A: useHinge() | moderate | 837 / 950 | 1.1 / 6.0 | 1.2 / 6.0 | 100% | 1.6 / 6.0 | 34 |
| A: useHinge() | none | 1244 / 2185 | 0.2 / 1.0 | 0.9 / 2.0 | 100% | 1.0 / 2.0 | 34 |
| B: addHingeListener() | heavy | 737 / 810 | 20.6 / 48.0 | 20.5 / 48.0 | 100% | 23.1 / 49.0 | 13 |
| B: addHingeListener() | moderate | 810 / 897 | 1.1 / 6.0 | 1.1 / 6.0 | 100% | 1.7 / 6.0 | 13 |
| B: addHingeListener() | none | 826 / 899 | 0.1 / 1.0 | 0.1 / 1.0 | 100% | 0.8 / 2.0 | 13 |
| C: useAnimatedHinge() | heavy | 740 / 809 | 19.9 / 48.0 | 9.9 / 15.0 | 100% | 34.6 / 65.0 | 13 |
| C: useAnimatedHinge() | moderate | 820 / 882 | 1.0 / 6.0 | 9.3 / 16.0 | 100% | 13.6 / 21.0 | 13 |
| C: useAnimatedHinge() | none | 825 / 909 | 0.2 / 1.0 | 9.4 / 16.0 | 100% | 9.0 / 15.0 | 13 |

"Command → native event" includes the `hinge` CLI process start, so it is end-to-end, not transport latency.
"Native event → lid update" is when each implementation applied the angle: React commit (A), JS listener (B), UI-thread reaction (C).
"Hinge updates applied" below 100% means some intermediate angles were never shown (e.g. React batched them).

## Smoothness during sweeps

| Speed | Implementation | JS load | Frames with lid >1° behind | Mean lag (°) | Max lag (°) | Long UI frames (total) | Renders per run | Hinge events / s |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fast | A: useHinge() | heavy | 18.4% | 1.03 | 16.3 | 0 | 67 | 15 |
| fast | A: useHinge() | moderate | 0.0% | 0.00 | 0.0 | 0 | 73 | 14 |
| fast | A: useHinge() | none | 0.1% | 0.00 | 7.8 | 0 | 75 | 15 |
| fast | B: addHingeListener() | heavy | 14.9% | 0.82 | 13.5 | 0 | 12 | 15 |
| fast | B: addHingeListener() | moderate | 0.0% | 0.00 | 0.0 | 0 | 12 | 14 |
| fast | B: addHingeListener() | none | 0.0% | 0.00 | 0.0 | 0 | 12 | 15 |
| fast | C: useAnimatedHinge() | heavy | 19.4% | 1.03 | 13.5 | 0 | 9 | 15 |
| fast | C: useAnimatedHinge() | moderate | 18.5% | 1.00 | 13.5 | 0 | 9 | 14 |
| fast | C: useAnimatedHinge() | none | 20.0% | 1.03 | 13.5 | 0 | 9 | 15 |
| slow | A: useHinge() | heavy | 26.5% | 0.45 | 7.1 | 0 | 246 | 20 |
| slow | A: useHinge() | moderate | 0.0% | 0.00 | 0.0 | 0 | 263 | 19 |
| slow | A: useHinge() | none | 0.0% | 0.00 | 0.0 | 0 | 275 | 21 |
| slow | B: addHingeListener() | heavy | 19.4% | 0.32 | 7.1 | 0 | 12 | 20 |
| slow | B: addHingeListener() | moderate | 0.0% | 0.00 | 0.0 | 0 | 12 | 19 |
| slow | B: addHingeListener() | none | 0.0% | 0.00 | 5.7 | 0 | 12 | 21 |
| slow | C: useAnimatedHinge() | heavy | 26.5% | 0.43 | 7.1 | 0 | 9 | 20 |
| slow | C: useAnimatedHinge() | moderate | 25.5% | 0.41 | 7.1 | 0 | 9 | 19 |
| slow | C: useAnimatedHinge() | none | 25.5% | 0.43 | 6.4 | 0 | 9 | 21 |

Lag compares, on every UI frame, the latest native hinge angle with the angle the lid is showing.

## Boundary flapping (40 commands across the tabletop boundary)

| Implementation | Debounce | Status changes | Tabletop UI shown (times) | Clean transition → tabletop UI (ms) |
| --- | --- | --- | --- | --- |
| A: useHinge() | 0 ms | 40.0 | 20.0 | 0 |
| A: useHinge() | 150 ms | 40.0 | 20.0 | 157 |
| C: useAnimatedHinge() | 0 ms | 40.0 | 20.0 | 7 |
| C: useAnimatedHinge() | 150 ms | 40.0 | 20.0 | 179 |

## Fallback (non-foldable simulator)

| Run | Started | Hinge events | Renders |
| --- | --- | --- | --- |
| fallback-A | true | 1 | 1 |
| fallback-B | true | 1 | 1 |
| fallback-C | true | 1 | 0 |

## Notes on reading these results

**Runs.** Each latency, sweep and flap group ran 5 times; calibration ran 3 times per orientation; fallback ran
once per implementation. Every group has its expected number of runs. Implementation B is not part of the flap
phase by design.

**Setup.**
- Device: iPhone Duo simulator, iOS 27.1, Release build. Xcode 27.1 was selected with `DEVELOPER_DIR` because
  `xcode-select` on this Mac points to Xcode 26.6. The simulator was viewed in Xcode 27.1's DeviceHub.
- Fallback: the iOS 27.1 runtime supports only the iPhone Duo, so the fallback ran on an iPhone 17 with iOS 27.0.
- Landscape calibration was rotated by hand and confirmed by the operator; it could not be checked
  automatically.
- An unrelated iPhone 17 Pro Max simulator was booted throughout. The app was installed only on the Duo
  (and the fallback iPhone 17), and calibration angles follow the commanded angles, so no measurement came
  from it.

**Simulator behaviour.**
- The angle at which the status changes depends on the direction and on how the hinge moves, not only on the
  angle. The calibration table above (1° `hinge set` steps) is one case. Computed from all runs in `results/raw/`:

  | How the hinge moved | Closing: `partiallyOpen` → `closed` | Opening: `closed` → `partiallyOpen` | Runs |
  | --- | --- | --- | --- |
  | 1° `set` steps (calibration) | 19.2° (one landscape run: 0.0°) | 174.1° | 6 |
  | 15° `set` steps (latency phase) | 33.3° (sometimes 19.2°) | 33.3°–160.8°, median 160.8° | 45 |
  | Continuous `hinge sweep`, 4 s | 84.3° | 20.6° | 45 |
  | Continuous `hinge sweep`, 1 s | 84.3° | 22.0° | 45 |

  In the latency phase the tabletop UI was toggled in both directions, so "Status change → tabletop UI" covers
  opening and closing. The demo clips use `hinge sweep`, so they show `closed` below 84.3° while closing.
- The angle the app receives is 90 + (requested − 90) × 17/18, with 0° and 180° exact (e.g. 15° → 19.2°,
  120° → 118.3°). This linear compression accounts for all of the angle deviation above. `hinge get` reads back the
  requested angle, not the one the app receives.

**Latency table.**
- *Command → native event* follows how long the `hinge` CLI call takes on the Mac, which changed over the session.
  A with no load ran first, when CLI calls were slower (per-run mean 1256–1418 ms in `results/raw/`), hence
  1244 / 2185 ms. Don't use this column to compare implementations; UI → JS delivery and Native event → lid update
  isolate the app.
- *Native event → lid update* is not measured at the same point for every implementation. C records the angle in
  `useAnimatedReaction`, which runs on the next UI frame, so its 9.3–9.9 ms mean (p95 15–16 ms) is the wait for that
  frame, at every load level. A and B record it when JS hands the angle off, before their next frame, so with an
  idle JS thread they are credited up to one frame early.
- *Hinge updates applied* counts only events where the angle changed. Status-only events (same angle, new status)
  give the lid nothing to apply. All three implementations applied 100% of angle changes, so the footnote about
  values below 100% doesn't apply to this run.
- 5 of 4292 hinge commands timed out once and were retried (listed above). Their command timing is excluded;
  their angles and status changes are included.

**Smoothness table.** *Frames with lid >1° behind* has the same one-frame offset as above. C's 18.5–26.5% at every
load level reflects when its probe records the angle, not visible lag. A and B at none / moderate load are credited
before their own next frame. Use the change with load within each implementation (A and B rise to 14.9–26.5% under
heavy load, C stays the same), not the absolute difference between implementations at low load.

**Flap table.** Each `hinge set` call takes 1111 ms on average, so during "rapid" flapping the status held for
the length of one CLI call between flips. A 150 ms debounce only filters flips shorter than 150 ms, so it filtered none (tabletop UI
shown 20 times with and without it); its only effect was the added delay on a clean transition (0 → 157 ms for A,
7 → 179 ms for C). The flaps alternated between requested 174° (169.3° reported, `partiallyOpen`) and 180°.

**Fallback table.** The single "hinge event" per run is the probe's initial subscription callback with a null
angle, not a hinge change. fallback-C shows 0 renders because its only render happened before the run's counter
reset (render counts can be off by one mount render).

Harness and analysis changes made during the run, with reasons, are in `results/NOTES.md`.

## Versions

| Package | Version |
| --- | --- |
| expo | 58.0.26 |
| expo-hinge | 58.0.2 |
| react | 19.3.0 |
| react-native | 0.88.1 |
| react-native-reanimated | 4.7.1 |
| react-native-worklets | 0.13.0 |
| Xcode | 27.1 (27A9275), selected with `DEVELOPER_DIR`; device viewed in Xcode 27.1 DeviceHub |
| Simulator runtime | iOS 27.1 (24A94232), iPhone Duo |
| Fallback runtime | iOS 27.0, iPhone 17 (the iOS 27.1 runtime supports only the iPhone Duo) |
| `hinge` CLI | 0.3.1 |
| Node | v22.23.3 |
| Mac model | Mac15,3 |
