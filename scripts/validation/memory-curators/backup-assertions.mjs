export const assertCollisionPreflight = function assertCollisionPreflight(
  result,
  roots,
  label,
  fail,
) {
  if (result.status === 0 || !result.stderr.includes("destination collision")) {
    fail(`${label}: lossy destination collision must fail during preflight`);
  }

  if (roots.length !== 0) {
    fail(`${label}: collision preflight must run before backup-root creation`);
  }
};
