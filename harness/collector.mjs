// Standalone collector for manual testing: `npm run collector`, then use the app by hand.
import { startCollector, PORT } from './server.mjs';

const out = process.argv[2] ?? `results/raw/manual-${Date.now()}.ndjson`;
await startCollector(out);
console.log(`Collecting on http://localhost:${PORT}/events → ${out}`);
