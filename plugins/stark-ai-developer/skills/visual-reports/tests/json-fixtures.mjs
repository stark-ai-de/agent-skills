export const callablesWithRecordPrototypes = function* callablesWithRecordPrototypes() {
  for (const prototype of [null, Object.prototype, Array.prototype]) {
    const values = [
      () => prototype,
      async () => await Promise.resolve(prototype),
      function* values() {
        yield prototype;
      },
    ];

    for (const value of values) {
      Object.setPrototypeOf(value, prototype);
      yield value;
    }
  }
};
