import { addHingeListener } from 'expo-hinge';
import { addHingeWorkletListener } from 'expo-hinge/reanimated';
import { useEffect } from 'react';
import { useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { record } from './collector';

const FRAME_BUDGET_MS = 1000 / 60;
/** A frame counts as "lagging" when the lid is this many degrees behind the hinge. */
const LAG_THRESHOLD_DEG = 1;
const FRAME_REPORT_EVERY_MS = 1000;

export type Probes = {
  /** Latest hinge angle as delivered by the native module on the UI thread. */
  nativeAngle: SharedValue<number>;
  /** Angle the lid currently shows. Each implementation writes it when it applies an update. */
  displayedAngle: SharedValue<number>;
};

/**
 * Probes that run identically for every implementation, so their overhead is the same in all runs:
 *
 * - `ui`: a worklet listener timestamps each hinge change on the UI thread, synchronously with the
 *   native event. This is the reference "arrival" time.
 * - `js`: a JS listener timestamps the same change on the JS thread. `js.t - ui.t` is the UI→JS
 *   delivery delay.
 * - `frames`: a frame callback compares the native angle with the displayed angle on every UI frame
 *   and reports, once per second, how many frames showed a stale lid and how far behind it was.
 *
 * Timestamps use `Date.now()` on both runtimes so they share one clock (the host's). It has 1 ms
 * resolution; `performance.now()` is finer but its origin is not guaranteed to match across runtimes.
 */
export function useProbes(runId: string): Probes {
  const nativeAngle = useSharedValue(180);
  const displayedAngle = useSharedValue(180);

  const frames = useSharedValue(0);
  const lagFrames = useSharedValue(0);
  const longFrames = useSharedValue(0);
  const sumLag = useSharedValue(0);
  const maxLag = useSharedValue(0);
  const windowStart = useSharedValue(-1);

  useEffect(() => {
    const ui = addHingeWorkletListener((event) => {
      'worklet';
      const t = Date.now();
      const hinge = event.hinge;
      if (hinge) nativeAngle.set(hinge.angle);
      scheduleOnRN(record, {
        type: 'ui',
        runId,
        t,
        angle: hinge ? hinge.angle : null,
        status: hinge ? hinge.status : null,
      });
    });

    const js = addHingeListener(({ hinge }) => {
      record({
        type: 'js',
        runId,
        t: Date.now(),
        angle: hinge ? hinge.angle : null,
        status: hinge ? hinge.status : null,
      });
    });

    return () => {
      ui.remove();
      js.remove();
    };
  }, [runId, nativeAngle]);

  useFrameCallback((frame) => {
    'worklet';
    if (windowStart.get() < 0) windowStart.set(frame.timestamp);

    const lag = Math.abs(nativeAngle.get() - displayedAngle.get());
    frames.set(frames.get() + 1);
    sumLag.set(sumLag.get() + lag);
    if (lag > LAG_THRESHOLD_DEG) lagFrames.set(lagFrames.get() + 1);
    if (lag > maxLag.get()) maxLag.set(lag);
    const delta = frame.timeSincePreviousFrame;
    if (delta !== null && delta > FRAME_BUDGET_MS * 1.5) longFrames.set(longFrames.get() + 1);

    if (frame.timestamp - windowStart.get() >= FRAME_REPORT_EVERY_MS) {
      scheduleOnRN(record, {
        type: 'frames',
        runId,
        t: Date.now(),
        frames: frames.get(),
        lagFrames: lagFrames.get(),
        longFrames: longFrames.get(),
        meanLag: frames.get() > 0 ? sumLag.get() / frames.get() : 0,
        maxLag: maxLag.get(),
      });
      frames.set(0);
      lagFrames.set(0);
      longFrames.set(0);
      sumLag.set(0);
      maxLag.set(0);
      windowStart.set(frame.timestamp);
    }
  });

  return { nativeAngle, displayedAngle };
}
