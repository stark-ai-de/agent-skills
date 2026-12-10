import { ReaderContractError } from "./reader-errors.js";

export interface AdmissionLimits {
  workers: number;
  maxQueued: number;
  queueTimeoutMs: number;
  executionTimeoutMs: number;
  deadlineMs: number;
}

const cancelled = () => new ReaderContractError("unavailable", "Request was cancelled.");
const timedOut = () => new ReaderContractError("timeout", "Reader request timed out.", 1000);

export class AdmissionController {
  private active = 0;
  private readonly queue = new Set<() => void>();
  private readonly limits: AdmissionLimits;

  constructor(limits: AdmissionLimits) {
    this.limits = limits;
  }

  private async acquire(signal?: AbortSignal) {
    if (signal?.aborted === true) {
      throw cancelled();
    }

    if (this.active < this.limits.workers) {
      this.active += 1;

      return;
    }

    if (this.queue.size >= this.limits.maxQueued) {
      throw new ReaderContractError("busy", "Reader is busy. Try again shortly.", 1000);
    }

    const slot = Promise.withResolvers<undefined>();

    const granted = () => {
      slot.resolve(undefined);
    };

    const fail = (error: ReaderContractError) => {
      if (this.queue.delete(granted)) {
        slot.reject(error);
      }
    };

    const abort = () => {
      fail(cancelled());
    };

    const timer = setTimeout(() => {
      fail(timedOut());
    }, this.limits.queueTimeoutMs);

    this.queue.add(granted);
    signal?.addEventListener("abort", abort, { once: true });

    try {
      await slot.promise;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  private release() {
    const next = this.queue.values().next();

    if (next.done === true) {
      this.active -= 1;

      return;
    }

    this.queue.delete(next.value);
    next.value();
  }

  async run<T>(
    task: (signal: AbortSignal) => Promise<T>,
    signal: AbortSignal = new AbortController().signal,
  ): Promise<T> {
    const deadline = Date.now() + this.limits.deadlineMs;
    await this.acquire(signal);

    const remaining = Math.min(this.limits.executionTimeoutMs, deadline - Date.now());

    if (remaining <= 0 || signal.aborted) {
      this.release();
      throw signal.aborted ? cancelled() : timedOut();
    }

    const stopped = Promise.withResolvers<never>();

    const abort = () => {
      stopped.reject(cancelled());
    };

    const execution = new AbortController();
    const operationSignal = AbortSignal.any([signal, execution.signal]);

    const timer = setTimeout(() => {
      stopped.reject(timedOut());
      execution.abort();
    }, remaining);

    signal.addEventListener("abort", abort, { once: true });

    // Keep the worker slot until the actual operation settles, even if its caller times out.
    const work = Promise.resolve()
      .then(async () => await task(operationSignal))
      .finally(() => {
        this.release();
      });

    try {
      return await Promise.race([work, stopped.promise]);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }
}
