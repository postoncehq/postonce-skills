// How long a part of a job took, said only when asked for: CONTENTSKILLS_TIMINGS=1 (the worker sets it when it is
// started with JOB_TIMINGS=true). Off, these run the work and print nothing. For whoever is making the pipeline faster.
const on = Boolean(process.env.CONTENTSKILLS_TIMINGS);
const say = (label, t) => console.log(`  took ${((performance.now() - t) / 1000).toFixed(1)} s: ${label}`);

export async function clocked(label, work) {
  if (!on) return work();
  const t = performance.now();
  try { return await work(); } finally { say(label, t); }
}

export function clockedSync(label, work) {
  if (!on) return work();
  const t = performance.now();
  try { return work(); } finally { say(label, t); }
}
