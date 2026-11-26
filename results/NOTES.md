# Run notes

## Environment

- `xcode-select` on this Mac points to Xcode 26.6. Every command for this benchmark ran with
  `DEVELOPER_DIR="/Applications/Xcode 27.1.app/Contents/Developer"` (Xcode 27.1, build 27A9275),
  the version the `hinge` CLI protocol is verified against. Xcode 27.2 is also installed but was not used.
- Xcode 27.1 ships DeviceHub instead of Simulator.app. Opening the Duo in Xcode 26.6's Simulator.app
  showed a black cover display and blocked the "Open in Hinge Lab?" deep-link prompt. The device was
  viewed in Xcode 27.1's DeviceHub instead, where the prompt was accepted once and not shown again.
- `npx expo install --check` reported two dev-only mismatches, fixed with `npx expo install --fix`:
  `@types/react` 19.2.18 → ~19.3.0, `typescript` 5.9.3 → ~6.0.3. Neither is in the app bundle.

## Changes to measurement code

### `harness/analyze.mjs`: latency pairing (2026-11-23)

The smoke test showed UI → JS delivery mean 1453.5 ms with p95 1.0 ms, and lid update mean 129.0 ms with
p95 3.0 ms. Two pairing bugs caused this. Raw data was not affected.

1. The worklet probe reports the current angle when it subscribes at mount. That is not a hinge change,
   and the JS listener has no initial event, so the mount reading (180°) was paired with the JS event for
   the hinge returning to 180° about 39 s later. Fix: only count UI events from the run's first command on.
2. A UI event whose angle an implementation never applied (e.g. A skipping 19.17°) was paired with the
   effect for the same angle on the way back, 3.3 s later. Fix: a JS or effect match must arrive before
   the UI thread reports that same angle again. Unmatched events now count as not applied.

After the fix, the same smoke-test file gives UI → JS 0.0 / 0.0 ms and lid update 0.5 / 1.0 ms.

### `harness/run.mjs`: `--manual-rotate` (2026-11-23)

Landscape calibration rotates with an AppleScript keystroke sent to "Simulator". On this Mac that would
relaunch Xcode 26.6's Simulator.app, keystrokes are not permitted for the Claude Code process, and on
failure the harness waited only 2 s before continuing, so "landscape" runs could be recorded in portrait.
The app cannot detect this either: the unfolded Duo reports `landscape` from `Dimensions` even in
portrait. New option `--manual-rotate` pauses before the landscape runs and before returning to portrait
until `results/.rotated-<orientation>` exists; the rotation is done by hand in DeviceHub. Without the
flag, behaviour is unchanged. No scenario, load level or metric changed.

### `harness/sim.mjs`, `run.mjs`, `analyze.mjs`: retry on hinge settle timeout (2026-11-23)

The first full run stopped in `calib-portrait-3` after about 730 successful commands:
`hinge -d booted set 1` → `hinge_helper: the hinge angle did not reach 1.0 within 2.0 s`.
`hinge get` read 1.0 right afterwards, so the angle settled, just late. The harness had no retry, so the
whole run stopped. Change: when `hinge set` fails with "did not reach", the harness waits 1 s, retries once,
and logs the command with `retried: true` (a second failure still stops the run). Analysis leaves retried
commands out of the timing figures (CLI duration, settling time, command → native event), because their
timing includes the failed attempt. Their settled angles and status transitions still count. The summary
reports how many commands were retried and which ones.

The aborted session (`calib-portrait-1` and `-2` complete, `-3` partial) is kept in
`results/raw-aborted/` and is not analysed. The full run was restarted from scratch.

### Landscape calibration orientation (2026-11-23)

The rotation to landscape was done by hand in DeviceHub and confirmed by the user. It could not be
checked automatically: no DeviceHub window was available to capture, and the app's `Dimensions`-based
orientation already reports `landscape` for the unfolded Duo in portrait.

### Resumed after a deep-link failure (2026-11-23)

The restarted full run stopped before `calib-landscape-2`: `xcrun simctl openurl booted hingelab://run?...`
failed with `LSApplicationWorkspaceErrorDomain error 115`, and a test link to `hingelab://idle` failed the
same way. A few minutes later the same test link opened normally. With the user's approval the run was resumed
instead of restarted:

- New `run.mjs` options `--calib-orientations` (default `portrait,landscape`) and `--calib-from` (default `1`).
  The resumed session ran `--phase all --manual-rotate --calib-orientations landscape --calib-from 2`, i.e.
  `calib-landscape-2` and `-3`, then analyze, latency, sweep and flap. Defaults keep the original behaviour.
- `sim.mjs` `openUrl` now retries once after 2 s if `simctl openurl` fails.
- Session `session-2026-11-23T06-01-36-051Z` holds `calib-portrait-1..3` and `calib-landscape-1` (complete;
  `calib-landscape-1` has no `end` event because the next link failed; calibration does not use it). It had no
  events for `calib-landscape-2`, so no run is split across sessions. Analysis reads every file in `results/raw/`.
- `calib-portrait-3` contains about 19,900 extra `frames` reports: the app stayed on that run for about 5.5 hours
  (06:25 to 11:56 UTC) while the harness waited for the manual rotation. Calibration does not use frame reports,
  and sweep analysis only counts frames inside each sweep's command window.

## Observations from calibration (checked against raw events, not analysis artefacts)

- **Status hysteresis.** In every calibration run the reported status is `closed` from 0° up to 173.11° while
  opening, `partiallyOpen` at 174.06° and `fullyOpen` at 180°. While closing it is `partiallyOpen` from 174.06°
  down to 19.17°, then `closed` (one landscape run stayed `partiallyOpen` down to 0°). The "closed → partiallyOpen
  at 174.1°" row in the transition table is real.
  *Correction (2026-11-26):* this holds for 1° steps only. The thresholds depend on how the hinge moves: 15° steps
  change to `closed` at 33.3° (sometimes 19.2°) and to `partiallyOpen` at 33.3°–160.8° while opening; continuous
  sweeps change to `closed` at 84.3° and to `partiallyOpen` at 20.6°–22.0° (all from `results/raw/`; table in the
  Notes of `results/summary.md`). An earlier version of this note said tabletop-latency figures come almost entirely
  from the closing direction. That was wrong: the latency phase toggled the tabletop UI in both directions.
- **Angle scaling.** The angle the app receives is 90 + (requested − 90) × 17/18, with 0° and 180° exact
  (e.g. 15 → 19.17, 120 → 118.33, 1 → 5.94). No angle is reported between 0° and 5.94° or between 174.06° and 180°.
  The "angle deviation" figures are this linear compression. `hinge get` read back `120.0` after `hinge set 120`
  while the app received 118.33°, so the CLI's readback does not show the scaling.
- **Flap boundary.** `results/calibration.json` gives 177.0°, the mean of 174.1° (closing) and 180.0° (opening).
  The flap phase therefore alternates requested 174° (≈169.3° reported) and 180°.

## Sanity-check findings

- **Lid lag for C is a probe-placement artefact.** Decision (user, 2026-11-23): keep the data and state the caveat in `results/summary.md`; no probe change or rerun. Slow sweeps: frames with lid > 1° behind are
  25.5% / 25.5% / 26.5% for C at none / moderate / heavy load, vs 0.0% for A and B without load. C's displayed
  angle is recorded in `useAnimatedReaction`, which runs on the next UI frame after `useAnimatedHinge()` updates
  its shared value (expo-hinge `build/reanimated.js`: the hook sets the shared value from a worklet hinge
  listener). A and B record the angle when JS hands it off (`useLayoutEffect` / listener), before the next
  frame, although their lids also only reach the screen on a later frame. Latency phase, event → lid update
  (median / p95 ms, read-only check of raw data): C 9/16 none, 11/15 heavy; A 1/2 none, 21/46 heavy;
  B 0/1 none, 22/48 heavy. C is bounded by one frame regardless of load; A/B are credited up to a frame early.
- **The flap debounce cannot take effect.** Each `hinge set` call takes about 1 s, so during the "rapid" flapping
  the status holds for about 1 s between flips. A 150 ms debounce only filters flips shorter than 150 ms, so
  `flap-A-s150-1` shows the tabletop UI 20 times, the same as without debounce. The scenario runs as designed,
  but at CLI speed it does not exercise the debounce.

### `harness/analyze.mjs`: "Hinge updates applied" counts angle changes only (2026-11-23)

The first full analysis showed 92% applied for A and C and 100% for B. All 30 unmatched events for A and all
30 for C were status-only events with an unchanged angle (19.17° or 33.33°, `partiallyOpen` → `closed`). A
(`useLayoutEffect` on `angle`) and C (`useAnimatedReaction`, skips equal angles) correctly do nothing for these;
B logs an effect for every listener call. Fix: "Hinge updates applied" and "Native event → lid update" skip UI
events whose angle equals the previous UI event's angle. "UI → JS delivery" still uses every event.

### Fallback device (2026-11-23)

The iOS 27.1 simulator runtime on this Mac supports only the iPhone Duo (`simctl create` with iPhone 17 →
`Incompatible device`). The fallback phase therefore ran on the existing iPhone 17 simulator on **iOS 27.0**
(UDID 45A774DE-AEDD-4712-A892-07817E711608), with the same Release build (minimum OS 16.4). Result: `isAvailable()`
false, `getHinge()` null; all three implementations started. Each fallback run's single UI event is the probe's
initial subscription callback with a null angle. fallback-C reports 0 renders because its only render happened
before the run's counter reset (see README limitations).

### A second simulator was booted throughout (2026-11-23)

An iPhone 17 Pro Max simulator (iOS 27.0, UDID 216D866C-…, booted 2026-11-19 14:55, before this session and not by
the benchmark) stayed booted during all phases, while the harness addressed the device as `booted`. Checked:
Hinge Lab is installed only on the Duo (and later the fallback iPhone 17), so every run that started and logged
events ran on the Duo. A deep link sent to the Pro Max fails instead of starting a run; this is a likely cause of the
`openurl` error 115 that interrupted the first restarted run. Calibration angles follow the commanded angles step by
step, so the `hinge` commands reached the Duo. Demo clips were recorded with the Duo's UDID instead of `booted`.
