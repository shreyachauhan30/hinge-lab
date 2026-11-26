import { useHinge } from 'expo-hinge';
import { useLayoutEffect } from 'react';
import { View } from 'react-native';

import { record } from '../lab/collector';
import { countRender } from '../lab/renderCount';
import { useRunId } from '../lab/runContext';
import { lidRotation, lidStyle, Stage } from '../lab/Stage';
import { useStableFlag } from '../lab/useStableFlag';
import type { ImplProps } from './types';

/** Implementation A: `useHinge()`. Every hinge change re-renders this component. */
export function LidReact({ probes, stableMs }: ImplProps) {
  countRender();
  const runId = useRunId();
  const hinge = useHinge();
  const angle = hinge?.angle ?? 180;
  const tabletop = useStableFlag(hinge?.status === 'partiallyOpen', stableMs);

  // Runs after React commits the new angle: the earliest point the lid can show it.
  useLayoutEffect(() => {
    probes.displayedAngle.set(angle);
    record({ type: 'effect', runId, t: Date.now(), angle });
  }, [angle, probes, runId]);

  return (
    <Stage
      lid={<View style={[lidStyle, { transform: [{ rotate: lidRotation(angle) }] }]} />}
      status={hinge?.status ?? 'no hinge'}
      tabletop={tabletop}
    />
  );
}
