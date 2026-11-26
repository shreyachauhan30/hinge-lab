import { useLayoutEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { record } from './collector';
import { useRunId } from './runContext';

/**
 * The test interaction, seen from the side like a laptop: a fixed base and a lid that pivots at the
 * hinge. Each implementation passes in its own lid (a plain View or an Animated.View).
 */
export function Stage({ lid, status, tabletop }: { lid: ReactNode; status: string; tabletop: boolean }) {
  return (
    <View style={styles.stage}>
      <View style={styles.device}>
        <View style={styles.base} />
        <View style={styles.hingePoint}>{lid}</View>
      </View>
      <Text style={styles.status}>Status: {status}</Text>
      {tabletop && <TabletopControls />}
    </View>
  );
}

/** Shown in tabletop mode (hinge partially open). Logs when it mounts and unmounts. */
function TabletopControls() {
  const runId = useRunId();
  useLayoutEffect(() => {
    record({ type: 'tabletop', runId, t: Date.now(), on: true });
    return () => record({ type: 'tabletop', runId, t: Date.now(), on: false });
  }, [runId]);

  return (
    <View style={styles.controls}>
      <Text style={styles.controlsText}>Tabletop mode: play, pause, and seek here</Text>
    </View>
  );
}

export const LID_LENGTH = 140;

export const lidStyle = StyleSheet.create({
  lid: {
    position: 'absolute',
    left: 0,
    top: -4,
    width: LID_LENGTH,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3156D3',
    transformOrigin: 'left center',
  },
}).lid;

/** Lid rotation for a hinge angle: 180° lies flat to the right, 90° stands up, 0° folds onto the base. */
export function lidRotation(angle: number) {
  'worklet';
  return `${-(180 - angle)}deg`;
}

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 32 },
  device: { width: LID_LENGTH * 2, height: LID_LENGTH * 2, justifyContent: 'center' },
  base: { width: LID_LENGTH, height: 8, borderRadius: 4, backgroundColor: '#1E2A3A' },
  hingePoint: { position: 'absolute', left: LID_LENGTH, top: LID_LENGTH, width: 0, height: 0 },
  status: { fontSize: 17, color: '#1E2A3A' },
  controls: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#E6ECFB',
  },
  controlsText: { fontSize: 15, color: '#1E2A3A' },
});
