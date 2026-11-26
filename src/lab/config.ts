/**
 * A benchmark run is selected with a deep link sent by the harness, e.g.
 *   hingelab://run?impl=A&load=heavy&stable=0&run=steps-A-heavy-3
 */
export type ImplId = 'A' | 'B' | 'C';
export type JsLoad = 'none' | 'moderate' | 'heavy';

export type RunConfig = {
  runId: string;
  impl: ImplId;
  load: JsLoad;
  /** Debounce for the tabletop flag: it only flips after the status has been stable this long (ms). */
  stableMs: number;
};

export const IMPL_LABELS: Record<ImplId, string> = {
  A: 'useHinge()',
  B: 'addHingeListener()',
  C: 'useAnimatedHinge()',
};

/** How long the JS thread is blocked, and how often, for each load level. */
export const JS_LOAD_PROFILE: Record<JsLoad, { blockMs: number; everyMs: number } | null> = {
  none: null,
  moderate: { blockMs: 8, everyMs: 32 },
  heavy: { blockMs: 50, everyMs: 66 },
};

export const DEFAULT_CONFIG: RunConfig = {
  runId: 'manual',
  impl: 'A',
  load: 'none',
  stableMs: 0,
};

export function parseRunUrl(url: string | null): RunConfig | null {
  if (!url) return null;
  const match = url.match(/^hingelab:\/\/run\?(.*)$/);
  if (!match) return null;
  // React Native's URLSearchParams polyfill is incomplete, so parse the query by hand.
  const params: Record<string, string> = {};
  for (const pair of match[1].split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key) params[decodeURIComponent(key)] = decodeURIComponent(value);
  }
  const { impl, load } = params;
  return {
    runId: params.run ?? `run-${Date.now()}`,
    impl: impl === 'B' || impl === 'C' ? impl : 'A',
    load: load === 'moderate' || load === 'heavy' ? load : 'none',
    stableMs: Number(params.stable ?? 0) || 0,
  };
}
