export class ProcessLimiter {
  active = 0;

  constructor(maxActive, maxQueue, GatewayError) {
    this.maxActive = Math.max(1, maxActive);
    this.maxQueue = Math.max(0, maxQueue);
    this.GatewayError = GatewayError;
    this.queue = [];
  }

  acquire(signal) {
    if (signal?.aborted) {
      return Promise.reject(
        new this.GatewayError(499, "Client disconnected", "client_disconnected"),
      );
    }

    if (this.active < this.maxActive) {
      this.active += 1;

      return Promise.resolve(() => this.release());
    }

    if (this.queue.length >= this.maxQueue) {
      return Promise.reject(
        new this.GatewayError(
          429,
          "Gateway concurrency limit reached",
          "concurrency_limit_reached",
          null,
          "rate_limit_error",
        ),
      );
    }

    const { promise, resolve, reject } = Promise.withResolvers();
    const entry = { resolve, reject, signal, onAbort: null };

    entry.onAbort = () => {
      this.queue = this.queue.filter((item) => item !== entry);
      reject(new this.GatewayError(499, "Client disconnected", "client_disconnected"));
    };

    signal?.addEventListener("abort", entry.onAbort, { once: true });
    this.queue.push(entry);

    return promise;
  }

  release() {
    this.active = Math.max(0, this.active - 1);

    while (this.queue.length > 0) {
      const entry = this.queue.shift();
      entry.signal?.removeEventListener("abort", entry.onAbort);

      if (entry.signal?.aborted) {
        continue;
      }

      this.active += 1;
      entry.resolve(() => this.release());

      return;
    }
  }
}
