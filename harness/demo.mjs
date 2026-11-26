// Records a demo clip for each implementation: a slow sweep with no JS load, then the same sweep
// with heavy JS load. Clips land in results/video/. Stitch them side by side for the demo video.
//
//   node harness/demo.mjs [--device booted]
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { createSim, sleep } from './sim.mjs';

const { values: args } = parseArgs({ options: { device: { type: 'string', default: 'booted' } } });
const sim = createSim(args.device);
mkdirSync('results/video', { recursive: true });

async function record(file, body) {
  const proc = spawn('xcrun', ['simctl', 'io', args.device, 'recordVideo', '--force', file]);
  await sleep(1500); // recordVideo needs a moment to start
  await body();
  proc.kill('SIGINT'); // SIGINT makes simctl finish the file cleanly
  await new Promise((r) => proc.on('exit', r));
  console.log(`  ✓ ${file}`);
}

for (const impl of ['A', 'B', 'C']) {
  for (const load of ['none', 'heavy']) {
    await sim.setAngle(180);
    await sim.openUrl(`hingelab://run?run=demo-${impl}-${load}&impl=${impl}&load=${load}`);
    await sleep(1500);
    await record(`results/video/demo-${impl}-${load}.mp4`, async () => {
      await sim.sweep(180, 60, 3);
      await sleep(500);
      await sim.sweep(60, 180, 3);
      await sleep(800);
    });
  }
}
await sim.openUrl('hingelab://idle');
console.log('Done. Clips are in results/video/.');
