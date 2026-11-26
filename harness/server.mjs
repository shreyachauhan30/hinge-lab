// Receives measurement events from the app and appends them to an NDJSON file.
import { appendFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname } from 'node:path';

export const PORT = 8787;

export function startCollector(outFile) {
  mkdirSync(dirname(outFile), { recursive: true });
  const events = [];
  const waiters = new Set();

  const add = (event) => {
    events.push(event);
    appendFileSync(outFile, JSON.stringify(event) + '\n');
    for (const waiter of waiters) {
      if (waiter.match(event)) {
        waiters.delete(waiter);
        waiter.resolve(event);
      }
    }
  };

  const server = createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/events') {
      res.writeHead(404).end();
      return;
    }
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        for (const event of JSON.parse(body)) add(event);
        res.writeHead(204).end();
      } catch {
        res.writeHead(400).end();
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(PORT, () =>
      resolve({
        events,
        /** Logs an event from the harness side (e.g. hinge commands) into the same file. */
        log: add,
        /** Resolves with the first event (already received or future) that matches. */
        waitFor(match, timeoutMs = 15000) {
          const found = events.find(match);
          if (found) return Promise.resolve(found);
          return new Promise((resolveWait, reject) => {
            const waiter = { match, resolve: resolveWait };
            waiters.add(waiter);
            setTimeout(() => {
              if (waiters.delete(waiter)) reject(new Error('Timed out waiting for app event'));
            }, timeoutMs);
          });
        },
        close: () => new Promise((r) => server.close(r)),
      })
    );
  });
}
