// Thin wrappers around the iOS simulator and the `hinge` CLI (github.com/artemnovichkov/hinge).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const BUNDLE_ID = 'com.geekyants.hingelab';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createSim(device = 'booted') {
  return {
    /**
     * Sets the hinge angle. Returns host timestamps around the CLI call.
     * If the CLI times out waiting for the angle to settle, retries once and marks the result
     * `retried`, so analysis can leave that step out of command-timing figures.
     */
    async setAngle(degrees) {
      const tStart = Date.now();
      try {
        await run('hinge', ['-d', device, 'set', String(degrees)]);
        return { tStart, tEnd: Date.now(), retried: false };
      } catch (error) {
        if (!String(error.stderr).includes('did not reach')) throw error;
        console.log(`  hinge set ${degrees} timed out; retrying once`);
        await sleep(1000);
        await run('hinge', ['-d', device, 'set', String(degrees)]);
        return { tStart, tEnd: Date.now(), retried: true };
      }
    },
    /** Animates the hinge between two angles over `seconds`. */
    async sweep(from, to, seconds) {
      const tStart = Date.now();
      await run('hinge', ['-d', device, 'sweep', String(from), String(to), String(seconds)]);
      return { tStart, tEnd: Date.now() };
    },
    async getAngle() {
      const { stdout } = await run('hinge', ['-d', device, 'get']);
      return Number(stdout.trim());
    },
    /** Opens a deep link, retrying once if the simulator refuses it (seen as LaunchServices error 115). */
    async openUrl(url) {
      try {
        await run('xcrun', ['simctl', 'openurl', device, url]);
      } catch {
        console.log(`  openurl failed; retrying once: ${url}`);
        await sleep(2000);
        await run('xcrun', ['simctl', 'openurl', device, url]);
      }
    },
    async relaunch() {
      await run('xcrun', ['simctl', 'terminate', device, BUNDLE_ID]).catch(() => {});
      await run('xcrun', ['simctl', 'launch', device, BUNDLE_ID]);
    },
    /**
     * Rotates the simulator window with Cmd+← / Cmd+→ through System Events.
     * Needs Accessibility permission for the terminal. If it fails, rotate by hand.
     */
    async rotate(direction = 'left') {
      const keyCode = direction === 'left' ? 123 : 124;
      await run('osascript', [
        '-e', 'tell application "Simulator" to activate',
        '-e', `tell application "System Events" to key code ${keyCode} using command down`,
      ]);
    },
  };
}
