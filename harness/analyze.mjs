// Turns raw NDJSON events into the tables used in the article.
//
//   node harness/analyze.mjs                      # all files in results/raw
//   node harness/analyze.mjs results/raw/x.ndjson # specific files
//
// Writes results/summary.md, results/summary.json and results/calibration.json.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : existsSync('results/raw')
    ? readdirSync('results/raw').filter((f) => f.endsWith('.ndjson')).map((f) => `results/raw/${f}`)
    : [];
if (files.length === 0) {
  console.error('No results found in results/raw. Run the benchmark first.');
  process.exit(1);
}

// ---------- load ----------

const events = files
  .flatMap((f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)))
  .sort((a, b) => a.t - b.t);

const runs = new Map();
for (const e of events) {
  if (!runs.has(e.runId)) runs.set(e.runId, []);
  runs.get(e.runId).push(e);
}
const runsWithPrefix = (prefix) => [...runs.entries()].filter(([id]) => id.startsWith(prefix));
const byType = (list, type) => list.filter((e) => e.type === type);

// ---------- stats ----------

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const percentile = (xs, p) => {
  if (!xs.length) return NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};
const fmt = (x, digits = 1) => (Number.isFinite(x) ? x.toFixed(digits) : '–');
const table = (header, rows) =>
  [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

/** Pairs each command with the UI events that arrived before the next command. */
function commandWindows(list) {
  const cmds = byType(list, 'cmd');
  const ui = byType(list, 'ui');
  return cmds.map((cmd, i) => {
    const end = cmds[i + 1]?.t ?? Infinity;
    return { cmd, prev: cmds[i - 1], ui: ui.filter((e) => e.t >= cmd.t && e.t < end) };
  });
}

const parseRunId = (id) => {
  const [scenario, ...rest] = id.split('-');
  return { scenario, rest };
};

const summary = {};
const md = ['# Hinge Lab results', '', `Generated ${new Date().toISOString()} from ${files.length} file(s).`, ''];

// ---------- environment ----------

const envs = byType(events, 'env');
summary.env = envs;
md.push('## Environment', '');
md.push(
  table(
    ['Platform', 'OS version', 'isAvailable()', 'getHinge() at launch'],
    envs.map((e) => [e.platform, e.osVersion, String(e.isAvailable), e.hinge ? `${fmt(e.hinge.angle)}° ${e.hinge.status}` : 'null'])
  ),
  ''
);

const retried = events.filter((e) => e.type === 'cmd' && e.retried);
summary.retriedCommands = retried.map((e) => ({ runId: e.runId, target: e.target }));
md.push(
  `Hinge commands retried after a CLI settle timeout: ${retried.length} of ${byType(events, 'cmd').length}` +
    (retried.length ? ` (${retried.map((e) => `${e.runId} → ${e.target}°`).join(', ')}). Excluded from command-timing figures.` : '.'),
  ''
);

// ---------- calibration: accuracy and transitions ----------

const calibRuns = runsWithPrefix('calib-');
if (calibRuns.length) {
  const accuracy = new Map(); // target → reported angles
  const settleTimes = [];
  const cliDurations = [];
  const transitions = new Map(); // key → angles

  for (const [id, list] of calibRuns) {
    const orientation = id.split('-')[1];
    let lastStatus = null;
    let lastAngle = null;
    for (const { cmd, prev, ui } of commandWindows(list)) {
      // A retried command's timing includes the failed attempt, so it is left out of timing figures.
      if (!cmd.retried) cliDurations.push(cmd.tEnd - cmd.t);
      if (ui.length) {
        lastAngle = ui[ui.length - 1].angle;
        if (!cmd.retried) settleTimes.push(ui[ui.length - 1].t - cmd.t);
      }
      if (lastAngle !== null) {
        if (!accuracy.has(cmd.target)) accuracy.set(cmd.target, []);
        accuracy.get(cmd.target).push(lastAngle);
      }
      const direction = prev && cmd.target < prev.target ? 'closing' : 'opening';
      for (const e of ui) {
        if (lastStatus !== null && e.status !== lastStatus) {
          const key = `${orientation}|${lastStatus} → ${e.status}|${direction}`;
          if (!transitions.has(key)) transitions.set(key, []);
          transitions.get(key).push(e.angle);
        }
        lastStatus = e.status;
      }
    }
  }

  const accRows = [...accuracy.entries()]
    .filter(([target]) => target % 15 === 0)
    .sort((a, b) => a[0] - b[0])
    .map(([target, reported]) => [
      target,
      fmt(mean(reported)),
      fmt(Math.max(...reported.map((r) => Math.abs(r - target)))),
    ]);
  const allDev = [...accuracy.entries()].flatMap(([t, r]) => r.map((x) => Math.abs(x - t)));
  summary.accuracy = { meanAbsDeviation: mean(allDev), maxAbsDeviation: Math.max(...allDev) };

  md.push('## Angle accuracy (calibration, settled values)', '');
  md.push(table(['Requested (°)', 'Reported, mean (°)', 'Max deviation (°)'], accRows), '');
  md.push(
    `Across all ${allDev.length} steps: mean absolute deviation ${fmt(summary.accuracy.meanAbsDeviation, 2)}°, max ${fmt(summary.accuracy.maxAbsDeviation, 2)}°.`,
    `Hinge CLI call duration: mean ${fmt(mean(cliDurations), 0)} ms, p95 ${fmt(percentile(cliDurations, 95), 0)} ms.`,
    `Time from command start to the last hinge event of the step (settling): mean ${fmt(mean(settleTimes), 0)} ms, p95 ${fmt(percentile(settleTimes, 95), 0)} ms.`,
    ''
  );

  const transRows = [...transitions.entries()]
    .sort()
    .map(([key, angles]) => {
      const [orientation, change, direction] = key.split('|');
      return [orientation, change, direction, fmt(mean(angles)), `${fmt(Math.min(...angles))}–${fmt(Math.max(...angles))}`, angles.length];
    });
  summary.transitions = Object.fromEntries([...transitions.entries()].map(([k, v]) => [k, { mean: mean(v), min: Math.min(...v), max: Math.max(...v), n: v.length }]));
  md.push('## Status transition points', '');
  md.push(table(['Orientation', 'Change', 'Direction', 'Mean angle (°)', 'Range (°)', 'n'], transRows), '');

  // Boundary between partiallyOpen and fullyOpen in portrait, for the flap phase.
  const boundaryAngles = [...transitions.entries()]
    .filter(([k]) => k.startsWith('portrait|') && k.includes('partiallyOpen') && k.includes('fullyOpen'))
    .flatMap(([, v]) => v);
  if (boundaryAngles.length) {
    const tabletopBoundary = mean(boundaryAngles);
    writeFileSync('results/calibration.json', JSON.stringify({ tabletopBoundary }, null, 2));
    md.push(`Tabletop boundary used for the flap phase: ${fmt(tabletopBoundary)}°.`, '');
  }
}

// ---------- latency ----------

const IMPL_NAMES = { A: 'A: useHinge()', B: 'B: addHingeListener()', C: 'C: useAnimatedHinge()' };
const stepRuns = runsWithPrefix('steps-');
if (stepRuns.length) {
  const groups = new Map();
  for (const [id, list] of stepRuns) {
    const [, impl, load] = id.split('-');
    const key = `${impl}|${load}`;
    if (!groups.has(key)) groups.set(key, { e2e: [], e2eAfterCli: [], uiToJs: [], effect: [], applied: 0, total: 0, renders: [], tabletop: [] });
    const g = groups.get(key);
    // The worklet probe reports the current angle when it subscribes at mount; that is not a hinge
    // change (the JS listener has no initial event), so only count events from the first command on.
    const firstCmd = byType(list, 'cmd')[0];
    const ui = byType(list, 'ui').filter((e) => firstCmd && e.t >= firstCmd.t);
    const js = byType(list, 'js');
    const effects = byType(list, 'effect');

    for (const { cmd, ui: windowUi } of commandWindows(list)) {
      if (windowUi.length && !cmd.retried) {
        g.e2e.push(windowUi[0].t - cmd.t);
        g.e2eAfterCli.push(windowUi[0].t - cmd.tEnd);
      }
    }
    for (const [i, u] of ui.entries()) {
      // A match must arrive before the hinge reports the same angle again, so a skipped update is
      // not paired with a later visit to that angle (e.g. on the way back up).
      const until = ui.slice(i + 1).find((e) => e.angle === u.angle)?.t ?? Infinity;
      const j = js.find((e) => e.t >= u.t && e.t < until && e.angle === u.angle && e.status === u.status);
      if (j) g.uiToJs.push(j.t - u.t);
      // A status-only event (same angle, new status) gives the lid nothing to apply.
      const before = byType(list, 'ui').filter((e) => e.t <= u.t && e !== u).at(-1);
      if (before && before.angle === u.angle) continue;
      g.total++;
      const eff = effects.find((e) => e.t >= u.t && e.t < until && e.angle === u.angle);
      if (eff) {
        g.applied++;
        g.effect.push(eff.t - u.t);
      }
    }
    // Status change on the UI thread → tabletop controls mounted/unmounted.
    let prevStatus = null;
    for (const u of ui) {
      if (prevStatus !== null && (u.status === 'partiallyOpen') !== (prevStatus === 'partiallyOpen')) {
        const on = u.status === 'partiallyOpen';
        const tt = list.find((e) => e.type === 'tabletop' && e.on === on && e.t >= u.t);
        if (tt) g.tabletop.push(tt.t - u.t);
      }
      prevStatus = u.status;
    }
    const end = list.find((e) => e.type === 'end');
    if (end) g.renders.push(end.renders);
  }

  const rows = [...groups.entries()].sort().map(([key, g]) => {
    const [impl, load] = key.split('|');
    return [
      IMPL_NAMES[impl],
      load,
      `${fmt(mean(g.e2e), 0)} / ${fmt(percentile(g.e2e, 95), 0)}`,
      `${fmt(mean(g.uiToJs))} / ${fmt(percentile(g.uiToJs, 95))}`,
      `${fmt(mean(g.effect))} / ${fmt(percentile(g.effect, 95))}`,
      `${fmt((100 * g.applied) / g.total, 0)}%`,
      `${fmt(mean(g.tabletop))} / ${fmt(percentile(g.tabletop, 95))}`,
      fmt(mean(g.renders), 0),
    ];
  });
  summary.latency = Object.fromEntries(
    [...groups.entries()].map(([k, g]) => [
      k,
      {
        e2eMean: mean(g.e2e), e2eP95: percentile(g.e2e, 95),
        e2eAfterCliMean: mean(g.e2eAfterCli),
        uiToJsMean: mean(g.uiToJs), uiToJsP95: percentile(g.uiToJs, 95),
        effectMean: mean(g.effect), effectP95: percentile(g.effect, 95),
        appliedPct: (100 * g.applied) / g.total,
        tabletopMean: mean(g.tabletop), tabletopP95: percentile(g.tabletop, 95),
        rendersPerRun: mean(g.renders), runs: g.renders.length,
      },
    ])
  );
  md.push('## Latency (15° steps), mean / p95 in ms', '');
  md.push(
    table(
      ['Implementation', 'JS load', 'Command → native event', 'UI → JS delivery', 'Native event → lid update', 'Hinge updates applied', 'Status change → tabletop UI', 'Renders per run'],
      rows
    ),
    ''
  );
  md.push(
    '"Command → native event" includes the `hinge` CLI process start, so it is end-to-end, not transport latency.',
    '"Native event → lid update" is when each implementation applied the angle: React commit (A), JS listener (B), UI-thread reaction (C).',
    '"Hinge updates applied" below 100% means some intermediate angles were never shown (e.g. React batched them).',
    ''
  );
}

// ---------- sweeps: smoothness ----------

const sweepRuns = runsWithPrefix('sweep-');
if (sweepRuns.length) {
  const groups = new Map();
  for (const [id, list] of sweepRuns) {
    const [, speed, impl, load] = id.split('-');
    const key = `${speed}|${impl}|${load}`;
    if (!groups.has(key)) groups.set(key, { frames: 0, lagFrames: 0, longFrames: 0, lagSum: 0, maxLag: 0, seconds: 0, renders: [], rate: [] });
    const g = groups.get(key);
    const cmds = byType(list, 'cmd');
    if (!cmds.length) continue;
    const from = cmds[0].t;
    const to = cmds[cmds.length - 1].tEnd + 1000;
    for (const f of byType(list, 'frames').filter((f) => f.t >= from && f.t <= to)) {
      g.frames += f.frames;
      g.lagFrames += f.lagFrames;
      g.longFrames += f.longFrames;
      g.lagSum += f.meanLag * f.frames;
      g.maxLag = Math.max(g.maxLag, f.maxLag);
    }
    for (const c of cmds) {
      const n = byType(list, 'ui').filter((e) => e.t >= c.t && e.t <= c.tEnd).length;
      g.rate.push(n / ((c.tEnd - c.t) / 1000));
    }
    const end = list.find((e) => e.type === 'end');
    if (end) g.renders.push(end.renders);
  }
  const rows = [...groups.entries()].sort().map(([key, g]) => {
    const [speed, impl, load] = key.split('|');
    return [
      speed,
      IMPL_NAMES[impl],
      load,
      `${fmt((100 * g.lagFrames) / g.frames)}%`,
      fmt(g.lagSum / g.frames, 2),
      fmt(g.maxLag),
      fmt(g.longFrames, 0),
      fmt(mean(g.renders), 0),
      fmt(mean(g.rate), 0),
    ];
  });
  summary.sweep = Object.fromEntries(
    [...groups.entries()].map(([k, g]) => [
      k,
      { lagFramePct: (100 * g.lagFrames) / g.frames, meanLag: g.lagSum / g.frames, maxLag: g.maxLag, longFrames: g.longFrames, rendersPerRun: mean(g.renders), hingeEventsPerSecond: mean(g.rate) },
    ])
  );
  md.push('## Smoothness during sweeps', '');
  md.push(
    table(['Speed', 'Implementation', 'JS load', 'Frames with lid >1° behind', 'Mean lag (°)', 'Max lag (°)', 'Long UI frames (total)', 'Renders per run', 'Hinge events / s'], rows),
    ''
  );
  md.push('Lag compares, on every UI frame, the latest native hinge angle with the angle the lid is showing.', '');
}

// ---------- flap: debouncing ----------

const flapRuns = runsWithPrefix('flap-');
if (flapRuns.length) {
  const groups = new Map();
  for (const [id, list] of flapRuns) {
    const [, impl, stable] = id.split('-');
    const key = `${impl}|${stable}`;
    if (!groups.has(key)) groups.set(key, { statusChanges: [], toggles: [], cleanDelay: [] });
    const g = groups.get(key);
    const cmds = byType(list, 'cmd');
    const flapEnd = cmds[40]?.t ?? Infinity; // 40 flapping commands, then the clean transition
    const ui = byType(list, 'ui');
    let changes = 0;
    for (let i = 1; i < ui.length; i++) if (ui[i].t < flapEnd && ui[i].status !== ui[i - 1].status) changes++;
    g.statusChanges.push(changes);
    g.toggles.push(list.filter((e) => e.type === 'tabletop' && e.on && e.t < flapEnd).length);
    const clean = cmds[cmds.length - 2];
    if (clean) {
      const enter = ui.find((e) => e.t >= clean.t && e.status === 'partiallyOpen');
      const tt = enter && list.find((e) => e.type === 'tabletop' && e.on && e.t >= enter.t);
      if (tt) g.cleanDelay.push(tt.t - enter.t);
    }
  }
  const rows = [...groups.entries()].sort().map(([key, g]) => {
    const [impl, stable] = key.split('|');
    return [IMPL_NAMES[impl], stable.replace('s', '') + ' ms', fmt(mean(g.statusChanges), 1), fmt(mean(g.toggles), 1), fmt(mean(g.cleanDelay), 0)];
  });
  summary.flap = Object.fromEntries([...groups.entries()].map(([k, g]) => [k, { statusChanges: mean(g.statusChanges), toggles: mean(g.toggles), cleanDelay: mean(g.cleanDelay) }]));
  md.push('## Boundary flapping (40 commands across the tabletop boundary)', '');
  md.push(table(['Implementation', 'Debounce', 'Status changes', 'Tabletop UI shown (times)', 'Clean transition → tabletop UI (ms)'], rows), '');
}

// ---------- fallback ----------

const fallbackRuns = runsWithPrefix('fallback-');
if (fallbackRuns.length) {
  md.push('## Fallback (non-foldable simulator)', '');
  md.push(
    table(
      ['Run', 'Started', 'Hinge events', 'Renders'],
      fallbackRuns.map(([id, list]) => [id, String(list.some((e) => e.type === 'start')), byType(list, 'ui').length, list.find((e) => e.type === 'end')?.renders ?? '–'])
    ),
    ''
  );
}

// ---------- versions ----------

const versionOf = (pkg) => {
  try {
    return JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, 'utf8')).version;
  } catch {
    return '–';
  }
};
summary.versions = Object.fromEntries(
  ['expo', 'expo-hinge', 'react', 'react-native', 'react-native-reanimated', 'react-native-worklets'].map((p) => [p, versionOf(p)])
);
md.push('## Versions', '', table(['Package', 'Version'], Object.entries(summary.versions)), '');
md.push('Add Xcode version, simulator runtime and Mac model by hand (`xcodebuild -version`, `xcrun simctl list runtimes`).', '');

writeFileSync('results/summary.md', md.join('\n'));
writeFileSync('results/summary.json', JSON.stringify(summary, null, 2));
console.log('Wrote results/summary.md and results/summary.json');
