import { addHingeListener, getHinge } from 'expo-hinge';
import { useEffect, useState } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { record } from '../lab/collector';
import { countRender } from '../lab/renderCount';
import { useRunId } from '../lab/runContext';
import { lidRotation, lidStyle, Stage } from '../lab/Stage';
import { useStableFlag } from '../lab/useStableFlag';
import type { ImplProps } from './types';

/**
 * Implementation B: `addHingeListener()`. The callback runs on the JS thread and writes the angle
 * into a shared value, so angle changes don't re-render. React state changes only with the status.
 */
export function LidListener({ probes, stableMs }: ImplProps) {
  countRender();
  const runId = useRunId();
  const [status, setStatus] = useState<string>(() => getHinge()?.status ?? 'no hinge');
  const { displayedAngle } = probes;

  useEffect(() => {
    const initial = getHinge();
    if (initial) displayedAngle.set(initial.angle);

    const subscription = addHingeListener(({ hinge }) => {
      if (hinge) displayedAngle.set(hinge.angle);
      record({ type: 'effect', runId, t: Date.now(), angle: hinge?.angle ?? null });
      setStatus(hinge?.status ?? 'no hinge'); // React skips the render when unchanged
    });
    return () => subscription.remove();
  }, [displayedAngle, runId]);

  const tabletop = useStableFlag(status === 'partiallyOpen', stableMs);
  const animatedLid = useAnimatedStyle(() => ({
    transform: [{ rotate: lidRotation(displayedAngle.get()) }],
  }));

  return <Stage lid={<Animated.View style={[lidStyle, animatedLid]} />} status={status} tabletop={tabletop} />;
}
