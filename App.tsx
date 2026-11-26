import { getHinge, isAvailable } from 'expo-hinge';
import * as Linking from 'expo-linking';
import { useEffect, useMemo } from 'react';
import { Dimensions, Platform, StyleSheet, Text, View } from 'react-native';

import { LidAnimated } from './src/impls/LidAnimated';
import { LidListener } from './src/impls/LidListener';
import { LidReact } from './src/impls/LidReact';
import { flush, record } from './src/lab/collector';
import { DEFAULT_CONFIG, IMPL_LABELS, parseRunUrl, type RunConfig } from './src/lab/config';
import { useJsLoad } from './src/lab/jsLoad';
import { useProbes } from './src/lab/probes';
import { takeRenderCount } from './src/lab/renderCount';
import { RunIdContext } from './src/lab/runContext';

const IMPLS = { A: LidReact, B: LidListener, C: LidAnimated };

export default function App() {
  const url = Linking.useLinkingURL();
  const isIdle = url?.startsWith('hingelab://idle') ?? false;
  const config = useMemo(() => parseRunUrl(url) ?? DEFAULT_CONFIG, [url]);

  // Environment check, used for the fallback (non-foldable) case.
  useEffect(() => {
    record({
      type: 'env',
      runId: 'env',
      t: Date.now(),
      platform: Platform.OS,
      osVersion: String(Platform.Version),
      isAvailable: isAvailable(),
      hinge: getHinge(),
    });
    flush();
  }, []);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>{isIdle ? 'Idle' : IMPL_LABELS[config.impl]}</Text>
        {!isIdle && (
          <Text style={styles.meta}>
            JS load: {config.load}
            {config.stableMs > 0 ? `, debounce ${config.stableMs} ms` : ''}, run {config.runId}
          </Text>
        )}
      </View>
      {!isIdle && (
        <RunIdContext.Provider value={config.runId}>
          {/* key: every run mounts fresh, so probes and counters start from zero */}
          <LabRun key={config.runId} config={config} />
        </RunIdContext.Provider>
      )}
    </View>
  );
}

function LabRun({ config }: { config: RunConfig }) {
  const probes = useProbes(config.runId);
  useJsLoad(config.load);
  const Impl = IMPLS[config.impl];

  useEffect(() => {
    takeRenderCount(); // discard renders from before this run
    const { width, height } = Dimensions.get('window');
    record({ ...config, type: 'start', t: Date.now(), orientation: width > height ? 'landscape' : 'portrait' });
    flush();
    return () => {
      record({ type: 'end', runId: config.runId, t: Date.now(), renders: takeRenderCount() });
      flush();
    };
  }, [config]);

  return <Impl probes={probes} stableMs={config.stableMs} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F9FC' },
  // Fixed top padding instead of a safe-area dependency; the lab only needs to clear the status bar.
  header: { paddingHorizontal: 24, paddingTop: 64, gap: 4 },
  title: { fontSize: 28, fontWeight: '700', color: '#1E2A3A' },
  meta: { fontSize: 14, color: '#5A6B80' },
});
