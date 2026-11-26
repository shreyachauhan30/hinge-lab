// Drives the iPhone Duo simulator through the benchmark scenarios and records everything to
// results/raw/<session>.ndjson.
//
//   node harness/run.mjs --phase all
//   node harness/run.mjs --phase latency --runs 10 --impls A,B,C --loads none,heavy
//   node harness/run.mjs --phase fallback --device "iPhone 17"
//
// Phases: calibrate | latency | sweep | flap | fallback | all
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { startCollector } from './server.mjs';
import { createSim, sleep } from './sim.mjs';

const { values: args } = parseArgs({
  options: {
    phase: { type: 'string', default: 'all' },
    runs: { type: 'string', default: '5' },
    'calib-runs': { type: 'string', default: '3' },
    impls: { type: 'string', default: 'A,B,C' },
    loads: { type: 'string', default: 'none,moderate,heavy' },
    device: { type: 'string', default: 'booted' },
    session: { type: 'string', default: `session-${new Date().toISOString().replace(/[:.]/g, '-')}` },
    'skip-rotate': { type: 'boolean', default: false },
    // Rotate by hand: the harness pauses until results/.rotated-<orientation> exists.
    'manual-rotate': { type: 'boolean', default: false },
    // Resume an interrupted calibration, e.g. --calib-orientations landscape --calib-from 2.
    'calib-orientations': { type: 'string', default: 'portrait,landscape' },
    'calib-from': { type: 'string', default: '1' },
  },
});

const RUNS = Number(args.runs);
const CALIB_RUNS = Number(args['calib-runs']);
const IMPLS = args.impls.split(',');
const LOADS = args.loads.split(',');
const outFile = `results/raw/${args.session}.ndjson`;

const sim = createSim(args.device);
const collector = await startCollector(outFile);
console.log(`Writing to ${outFile}`);

// ---------- helpers ----------

async function withRun(runId, query, body) {
  await sim.openUrl(`hingelab://run?run=${runId}&${query}`);
  await collector.waitFor((e) => e.type === 'start' && e.runId === runId);
  await sleep(1000); // let mount work and the first probe events settle
  await body();
  await sleep(1500); // let trailing events and frame reports arrive
  console.log(`  ✓ ${runId}`);
}

async function set(runId, degrees, holdMs) {
  const { tStart, tEnd, retried } = await sim.setAngle(degrees);
  collector.log({ type: 'cmd', kind: 'set', runId, t: tStart, tEnd, target: degrees, retried });
  await sleep(holdMs);
}

async function sweep(runId, from, to, seconds) {
  const { tStart, tEnd } = await sim.sweep(from, to, seconds);
  collector.log({ type: 'cmd', kind: 'sweep', runId, t: tStart, tEnd, from, to, seconds });
}

function range(from, to, step) {
  const out = [];
  if (from <= to) for (let a = from; a <= to; a += step) out.push(a);
  else for (let a = from; a >= to; a -= step) out.push(a);
  return out;
}

/** Waits until the simulator has been rotated by hand and results/.rotated-<orientation> created. */
async function waitForManualRotation(orientation) {
  const flag = `results/.rotated-${orientation}`;
  console.log(`  Rotate the simulator to ${orientation}, then create ${flag}. Waiting…`);
  while (!existsSync(flag)) await sleep(1000);
  rmSync(flag);
  await sleep(2000);
}

async function finishPhase() {
  await sim.openUrl('hingelab://idle');
  await sleep(1500);
}

// ---------- phases ----------

/** 1° steps up and down, in portrait and landscape: angle accuracy and status transition points. */
async function calibrate() {
  console.log('Phase: calibrate');
  const orientations = args['skip-rotate'] ? ['portrait'] : args['calib-orientations'].split(',');
  for (const orientation of orientations) {
    if (orientation === 'landscape' && args['manual-rotate']) {
      await waitForManualRotation('landscape');
    } else if (orientation === 'landscape') {
      await sim.rotate('left').catch(() =>
        console.log('  Could not rotate automatically. Rotate the simulator to landscape (Cmd+←).')
      );
      await sleep(2000);
    }
    for (let n = Number(args['calib-from']); n <= CALIB_RUNS; n++) {
      const runId = `calib-${orientation}-${n}`;
      await sim.setAngle(0);
      await withRun(runId, 'impl=C&load=none', async () => {
        for (const a of range(0, 180, 1)) await set(runId, a, 250);
        for (const a of range(180, 0, 1)) await set(runId, a, 250);
      });
    }
    if (orientation === 'landscape' && args['manual-rotate']) await waitForManualRotation('portrait');
    else if (orientation === 'landscape') await sim.rotate('right').catch(() => {});
  }
  await finishPhase();
}

/** 15° steps: end-to-end latency, UI→JS delay, effect latency, renders. */
async function latency() {
  console.log('Phase: latency');
  for (const impl of IMPLS)
    for (const load of LOADS)
      for (let n = 1; n <= RUNS; n++) {
        const runId = `steps-${impl}-${load}-${n}`;
        await sim.setAngle(180);
        await withRun(runId, `impl=${impl}&load=${load}`, async () => {
          for (const a of range(165, 0, 15)) await set(runId, a, 600);
          for (const a of range(15, 180, 15)) await set(runId, a, 600);
        });
      }
  await finishPhase();
}

/** Continuous sweeps, slow and fast: visual lag per frame, long frames, renders. */
async function sweeps() {
  console.log('Phase: sweep');
  for (const [speed, seconds] of [['slow', 4], ['fast', 1]])
    for (const impl of IMPLS)
      for (const load of LOADS)
        for (let n = 1; n <= RUNS; n++) {
          const runId = `sweep-${speed}-${impl}-${load}-${n}`;
          await sim.setAngle(180);
          await withRun(runId, `impl=${impl}&load=${load}`, async () => {
            await sweep(runId, 180, 0, seconds);
            await sleep(500);
            await sweep(runId, 0, 180, seconds);
          });
        }
  await finishPhase();
}

/** Rapid back-and-forth across the tabletop boundary, with and without debouncing. */
async function flap() {
  console.log('Phase: flap');
  let boundary = 170;
  if (existsSync('results/calibration.json')) {
    boundary = JSON.parse(readFileSync('results/calibration.json', 'utf8')).tabletopBoundary ?? boundary;
  } else {
    console.log('  results/calibration.json not found; run calibrate + analyze first. Using 170°.');
  }
  const low = Math.round(boundary - 3);
  const high = Math.round(boundary + 3);
  console.log(`  Flapping between ${low}° and ${high}°`);
  for (const impl of IMPLS.filter((i) => i !== 'B'))
    for (const stable of [0, 150])
      for (let n = 1; n <= RUNS; n++) {
        const runId = `flap-${impl}-s${stable}-${n}`;
        await sim.setAngle(180);
        await withRun(runId, `impl=${impl}&load=none&stable=${stable}`, async () => {
          for (let i = 0; i < 20; i++) {
            await set(runId, low, 0);
            await set(runId, high, 0);
          }
          await set(runId, 180, 1000);
          // One clean transition into tabletop and out, to measure the debounce cost.
          await set(runId, low - 20, 1500);
          await set(runId, 180, 1500);
        });
      }
  await finishPhase();
}

/** On a non-foldable simulator: availability and null-hinge behaviour. */
async function fallback() {
  console.log('Phase: fallback (use a non-foldable simulator with --device)');
  await sim.relaunch();
  const env = await collector.waitFor((e) => e.type === 'env' && e.t > Date.now() - 30000);
  console.log('  env:', JSON.stringify(env));
  for (const impl of IMPLS) {
    const runId = `fallback-${impl}`;
    await withRun(runId, `impl=${impl}&load=none`, () => sleep(2000));
  }
  await finishPhase();
}

// ---------- main ----------

await sim.relaunch(); // records an env event for this session
await sleep(3000);

const phases = { calibrate, latency, sweep: sweeps, flap, fallback };
try {
  if (args.phase === 'all') {
    await calibrate();
    // The flap phase needs the tabletop boundary that analyze computes from the calibration data.
    const { execFileSync } = await import('node:child_process');
    execFileSync('node', ['harness/analyze.mjs'], { stdio: 'inherit' });
    await latency();
    await sweeps();
    await flap();
  } else if (phases[args.phase]) {
    await phases[args.phase]();
  } else {
    throw new Error(`Unknown phase: ${args.phase}`);
  }
} finally {
  await collector.close();
}
console.log('Done. Run `npm run analyze` to produce results/summary.md');
