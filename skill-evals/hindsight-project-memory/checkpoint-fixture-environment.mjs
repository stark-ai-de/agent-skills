const applyEnvironment = function applyEnvironment(entries) {
  // Keep the native environment object so Node child processes inherit these values.
  for (const [key, value] of entries) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, key);
    } else {
      process.env[key] = value;
    }
  }
};

export const setFixtureEnvironment = function setFixtureEnvironment(t, values) {
  const previous = Object.entries(values).map(([key]) => [key, process.env[key]]);

  t.after(() => applyEnvironment(previous));
  applyEnvironment(Object.entries(values));
};
