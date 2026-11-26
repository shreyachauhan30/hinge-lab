/**
 * Counts renders of the implementation components. React's <Profiler> is a no-op in release builds,
 * and the benchmark runs in a release build, so the components count their own renders instead.
 */
let renders = 0;

export function countRender() {
  renders += 1;
}

export function takeRenderCount() {
  const count = renders;
  renders = 0;
  return count;
}
