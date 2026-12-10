const recordAuthorization = function recordAuthorization(target, fingerprint, state) {
  const { countsByPath, errors, intervalsByScope, normalize, scopes } = state;
  const scope = `${target.path}\u0000${normalize(target.heading)}\u0000${fingerprint}`;

  if (scopes.has(scope)) {
    return;
  }

  scopes.add(scope);
  const intervalKey = `${target.path}\u0000${fingerprint}`;
  const intervals = intervalsByScope.get(intervalKey) ?? [];

  if (
    intervals.some(
      (interval) => target.sectionStart < interval.end && interval.start < target.sectionEnd,
    )
  ) {
    errors.push(
      `${target.path}: overlapping target heading scopes must not authorize the same legacy material marker`,
    );

    return;
  }

  intervals.push({ end: target.sectionEnd, start: target.sectionStart });
  intervalsByScope.set(intervalKey, intervals);

  if (!countsByPath.has(target.path)) {
    countsByPath.set(target.path, new Map());
  }

  const counts = countsByPath.get(target.path);
  counts.set(fingerprint, (counts.get(fingerprint) ?? 0) + 1);
};

export const countAuthorizedFingerprints = function countAuthorizedFingerprints(
  validatedRuntimeTargets,
  errors,
  normalize,
) {
  const state = {
    countsByPath: new Map(),
    errors,
    intervalsByScope: new Map(),
    normalize,
    scopes: new Set(),
  };

  for (const target of validatedRuntimeTargets) {
    for (const fingerprint of target.authorizedMarkers) {
      recordAuthorization(target, fingerprint, state);
    }
  }

  return state.countsByPath;
};
