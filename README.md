# Hinge Lab: React hook vs UI thread for hinge-driven interactions

A reproducible benchmark for [`expo-hinge`](https://docs.expo.dev/versions/latest/sdk/hinge/) on the iPhone Duo simulator. It answers one question:

> When you build a hinge-driven interaction in React Native, when is a React hook good enough, and when does a UI-thread implementation give a measurable benefit in responsiveness, rendering cost, and reliability?

Companion code for the GeekyAnts blog post.

## The problem

`expo-hinge` offers three ways to consume hinge updates:

| Implementation | Thread | File |
| --- | --- | --- |
| A: `useHinge()` | JS, re-renders on every change | [`src/impls/LidReact.tsx`](src/impls/LidReact.tsx) |
| B: `addHingeListener()` | JS, no re-render for angle changes | [`src/impls/LidListener.tsx`](src/impls/LidListener.tsx) |
| C: `useAnimatedHinge()` | UI, no JS round trip | [`src/impls/LidAnimated.tsx`](src/impls/LidAnimated.tsx) |

The Expo docs explain what each one does, but not what the difference costs or buys in practice. This repo measures it.

## Approach

All three implementations render the **same interaction**: a laptop-style lid that rotates with the hinge angle (continuous), and tabletop controls that appear when the hinge is `partiallyOpen` (discrete).

A Node harness drives the simulator's hinge through scripted scenarios with the [`hinge` CLI](https://github.com/artemnovichkov/hinge), selects the implementation and JS-thread load with deep links, and collects timestamped events from the app over HTTP.

```
 harness/run.mjs ──hinge set/sweep──▶ iPhone Duo simulator ──UIHingeInteraction──▶ expo-hinge
        ▲                                                                              │
        │                                                           ┌──────────────────┴──────────────┐
        │                                                           ▼                                 ▼
        │                                              UI thread: worklet probe,             JS thread: listener probe,
        │                                              frame probe, impl C                   impls A and B
        │                                                           │                                 │
        └────────────── POST /events (NDJSON) ◀─────────────────────┴─────────────────────────────────┘
```

### What gets measured

| Metric | How |
| --- | --- |
| Angle deviation (°) | Requested angle vs the settled angle reported on the UI thread |
| Status transition points (°) | Angle at each status change, per direction and orientation (1° steps) |
| Command → native event (ms) | Harness timestamp before the CLI call → first UI-thread hinge event. End-to-end: includes CLI process start |
| UI → JS delivery (ms) | `addHingeWorkletListener` timestamp → `addHingeListener` timestamp for the same change |
| Native event → lid update (ms) | When each implementation applied the angle |
| Hinge updates applied (%) | Share of hinge events whose angle the lid actually showed |
| Lag per frame (°) | On every UI frame, latest native angle vs the angle the lid shows |
| Long UI frames | Frames longer than 1.5× the 60 Hz budget |
| Renders per run | Counted inside the implementation components |
| Tabletop toggles | Times the tabletop UI mounted during rapid boundary crossings, with and without a 150 ms debounce |

Timestamps use `Date.now()` on both the UI and JS runtimes and in the harness. The simulator runs on the host, so all three share the host clock (1 ms resolution).

### Scenarios

| Phase | What it does |
| --- | --- |
| `calibrate` | 1° steps 0→180→0, 250 ms hold, portrait and landscape |
| `latency` | 15° steps 180→0→180, 600 ms hold, each implementation × JS load |
| `sweep` | Continuous sweeps 180→0→180 over 4 s (slow) and 1 s (fast), each implementation × JS load |
| `flap` | 40 rapid commands ±3° around the tabletop boundary, debounce 0 and 150 ms |
| `fallback` | Runs every implementation on a non-foldable simulator |

JS load levels block the JS thread with a busy loop: `moderate` = 8 ms every 32 ms, `heavy` = 50 ms every 66 ms ([`src/lab/config.ts`](src/lab/config.ts)).

## Setup

Requirements:

- macOS with Xcode 27.1+ and the iOS 27.1 simulator runtime, with an iPhone Duo simulator
- Node 20+
- The `hinge` CLI: `brew install artemnovichkov/tap/hinge`

```bash
npm install

# Boot the foldable simulator
xcrun simctl boot "iPhone Duo"
open -a Simulator
hinge get   # should print the current angle

# Build and install a Release build (Debug builds distort timing)
npx expo run:ios --configuration Release --device "iPhone Duo"
```

## How to run

```bash
# Everything on the iPhone Duo (calibrate → analyze → latency → sweep → flap), ~1–1.5 h with defaults
npm run bench -- --phase all

# Or one phase at a time, e.g. with more runs
npm run bench -- --phase latency --runs 10

# Fallback: install the Release build on a non-foldable simulator first
npm run bench -- --phase fallback --device "iPhone 17"

# Tables for the article
npm run analyze        # → results/summary.md, results/summary.json

# Demo clips for the video
npm run demo           # → results/video/*.mp4
```

Raw events are in `results/raw/*.ndjson`, one JSON object per line.

## Findings

Measured on the iPhone Duo simulator (iOS 27.1, Xcode 27.1, Mac15,3). Each latency, sweep and flap scenario ran
5 times per implementation and load level; calibration ran 3 times per orientation. All numbers are from
[`results/summary.md`](results/summary.md); what changed during the run is in [`results/NOTES.md`](results/NOTES.md).

- **JS load, not the hook, decides JS-side latency.** UI → JS delivery is 0.1–0.2 ms mean (p95 1.0 ms) for all
  three implementations without load, and 19.9–20.6 ms mean (p95 47–48 ms) under heavy load (*Latency* table).
- **The UI-thread hook is the only one whose lid update doesn't depend on JS load.** Native event → lid update for
  C is 9.4 / 16.0 ms (mean / p95) with no load and 9.9 / 15.0 ms under heavy load. A goes from 0.9 / 2.0 ms to
  20.1 / 46.0 ms, and B from 0.1 / 1.0 ms to 20.5 / 48.0 ms (*Latency* table). C's figure is the wait for the next UI
  frame; A and B are measured when JS hands the angle off, before their next frame (see NOTES).
- **`useHinge()` re-renders on every angle; the other two don't.** In a 4 s sweep with no load, A rendered 275 times
  per run, B 12 and C 9 (*Smoothness during sweeps* table).
- **Tabletop UI still depends on JS, even with C.** Status change → tabletop UI under heavy load: A 24.9 / 48.0 ms,
  B 23.1 / 49.0 ms, C 34.6 / 65.0 ms (*Latency* table), because mounting the controls needs a React render.
- **The simulator's status thresholds depend on direction and on how the hinge moves.** With 1° steps, the status
  changes from `closed` to `partiallyOpen` at 174.1° when opening and back to `closed` at 19.2° when closing
  (*Status transition points* table). With a continuous `hinge sweep`, it changes to `closed` at 84.3° when closing
  and to `partiallyOpen` at 20.6–22.0° when opening (90 sweep runs, *Notes* in `results/summary.md`). Reported
  angles are compressed toward 90°: mean absolute deviation 2.46°, max 5.44° (*Angle accuracy* table).
- **At CLI speed, a 150 ms debounce changes nothing but delay.** Flapping showed the tabletop UI 20 times with and
  without debounce. The debounce delayed a clean transition from 0 to 157 ms (A) and from 7 to 179 ms (C)
  (*Boundary flapping* table). A `hinge set` call takes 1111 ms on average (calibration), so the flaps were never faster than the debounce.

## Limitations

- All numbers come from the **simulator**. They describe how the simulator reports the hinge, not the accuracy or update rate of a real hinge sensor.
- "Command → native event" includes starting the `hinge` CLI process (`xcrun simctl spawn`), so it is end-to-end latency, not transport latency. The UI → JS figure isolates the transport.
- The `hinge` CLI uses a private, undocumented simulator protocol verified with Xcode 27.1 and the iOS 27.1 runtime.
- Expo notes that hinge update rate and granularity are system policy. Treat observed rates as properties of this setup.
- Render counts are taken at run boundaries, so a run's count can be off by one mount render.
- Landscape runs rotate the simulator with an AppleScript keystroke (needs Accessibility permission for your terminal). If it fails, rotate by hand when prompted.

## Project layout

```
App.tsx                 Deep-link router: picks implementation, JS load, debounce
src/impls/              The three implementations (A, B, C)
src/lab/                Probes, collector client, JS load, shared stage visuals
harness/run.mjs         Scenario runner (starts the collector)
harness/analyze.mjs     Raw events → summary tables
harness/demo.mjs        Records demo clips per implementation
```

## License

MIT
