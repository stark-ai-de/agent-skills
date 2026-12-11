export const trackStoreLifecycle = (methods, cleanup) => {
  let closed = false;
  let closePromise;
  const pending = new Set();

  const track =
    (action) =>
    async (...args) => {
      if (closed) {
        throw new Error("The credential store is closed.");
      }

      const result = action(...args);

      pending.add(result);

      try {
        return await result;
      } finally {
        pending.delete(result);
      }
    };

  const drain = async () => {
    closed = true;
    await Promise.allSettled(pending);
    await cleanup();
  };

  const store = Object.fromEntries(
    Object.entries(methods).map(([name, action]) => [name, track(action)]),
  );

  store.close = async () => {
    closePromise ??= drain();
    await closePromise;
  };

  return store;
};
