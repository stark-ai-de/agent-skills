export const mergeFields = (current, update) => {
  if (!update || Object(update) !== update || Array.isArray(update)) {
    return update;
  }

  return Object.fromEntries(
    Object.entries({ ...current, ...update }).map(([key, value]) => [
      key,
      Object.hasOwn(update, key) ? mergeFields(current?.[key], value) : value,
    ]),
  );
};

export const writableTargeting = (current) => {
  const result = structuredClone(current ?? {});

  for (const name of ["locations", "excluded_locations"]) {
    for (const location of result[name]?.include ?? []) {
      // Write schemas accept omission of region metadata when the read result stores null.
      if (location.region_code === null) {
        delete location.region_code;
      }
    }
  }

  return result;
};
