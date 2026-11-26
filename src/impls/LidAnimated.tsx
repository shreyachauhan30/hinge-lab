import { getHinge } from 'expo-hinge';
import { useAnimatedHinge } from 'expo-hinge/reanimated';
import { useState } from 'react';
import Animated, { useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { record } from '../lab/collector';
import { countRender } from '../lab/renderCount';
import { useRunId } from '../lab/runContext';
import { lidRotation, lidStyle, Stage } from '../lab/Stage';
import { useStableFlag } from '../lab/useStableFlag';
import type { ImplProps } from './types';

/**
 * Implementation C: `useAnimatedHinge()`. The lid follows a shared value that the UI thread updates
 * without a JS round trip. Only status changes cross back to JS, because mounting the tabletop
 * controls still needs a React render.
 */
export function LidAnimated({ probes, stableMs }: ImplProps) {
  countRender();
  const runId = useRunId();
  const hinge = useAnimatedHinge();
  const [status, setStatus] = useState<string>(() => getHinge()?.status ?? 'no hinge');
  const { displayedAngle } = probes;

  useAnimatedReaction(
    () => hinge.get(),
    (next, prev) => {
      if (!next) return;
      displayedAngle.set(next.angle);
      if (prev && next.angle !== prev.angle) {
        scheduleOnRN(record, { type: 'effect', runId, t: Date.now(), angle: next.angle });
      }
      if (!prev || next.status !== prev.status) {
        scheduleOnRN(setStatus, next.status);
      }
    }
  );

  const tabletop = useStableFlag(status === 'partiallyOpen', stableMs);
  const animatedLid = useAnimatedStyle(() => ({
    transform: [{ rotate: lidRotation(hinge.get()?.angle ?? 180) }],
  }));

  return <Stage lid={<Animated.View style={[lidStyle, animatedLid]} />} status={status} tabletop={tabletop} />;
}
