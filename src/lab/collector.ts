/**
 * Sends measurement events to the harness collector running on the Mac (harness/collector.mjs).
 * The iOS simulator shares the host's network and clock, so `localhost` reaches the collector and
 * `Date.now()` on the app matches `Date.now()` in the harness.
 */
const COLLECTOR_URL = 'http://localhost:8787/events';
const FLUSH_EVERY_MS = 500;

export type LabEvent = { type: string; runId: string; t: number } & Record<string, unknown>;

let buffer: LabEvent[] = [];
let timer: ReturnType<typeof setInterval> | null = null;

export function record(event: LabEvent) {
  buffer.push(event);
  if (!timer) {
    timer = setInterval(flush, FLUSH_EVERY_MS);
  }
}

export async function flush() {
  if (buffer.length === 0) return;
  const batch = buffer;
  buffer = [];
  try {
    await fetch(COLLECTOR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
  } catch {
    // Collector not running (e.g. manual use): drop the batch rather than grow memory.
  }
}
