import { useEffect } from 'react';

import { JS_LOAD_PROFILE, type JsLoad } from './config';

/** Blocks the JS thread on a fixed schedule to simulate a busy app. */
export function useJsLoad(load: JsLoad) {
  useEffect(() => {
    const profile = JS_LOAD_PROFILE[load];
    if (!profile) return;
    const id = setInterval(() => {
      const end = Date.now() + profile.blockMs;
      while (Date.now() < end) {
        // busy wait
      }
    }, profile.everyMs);
    return () => clearInterval(id);
  }, [load]);
}
