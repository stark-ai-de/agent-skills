import { ReaderContractError } from "./contracts.js";

export interface AdmissionLimits {
  workers: number;
  maxQueued: number;
  queueTimeoutMs: number;
  executionTimeoutMs: number;
  deadlineMs: number;
}
interface Pending<T> {
  task: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
  admitted: number;
  signal: AbortSignal | undefined;
  timer: NodeJS.Timeout;
}

export class AdmissionController {
  private active = 0;
  private readonly queue: Pending<unknown>[] = [];
  constructor(private readonly limits: AdmissionLimits) {}

  run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted)
      return Promise.reject(new ReaderContractError("unavailable", "Request was cancelled."));
    if (this.active >= this.limits.workers && this.queue.length >= this.limits.maxQueued)
      return Promise.reject(
        new ReaderContractError("busy", "Reader is busy. Try again shortly.", 1000),
      );
    if (this.active < this.limits.workers) return this.execute(task, Date.now(), signal);
    return new Promise<T>((resolve, reject) => {
      const pending: Pending<T> = {
        task,
        resolve,
        reject,
        admitted: Date.now(),
        signal,
        timer: setTimeout(() => {
          const index = this.queue.indexOf(pending as Pending<unknown>);
          if (index >= 0) this.queue.splice(index, 1);
          reject(new ReaderContractError("timeout", "Reader queue wait timed out.", 1000));
        }, this.limits.queueTimeoutMs),
      };
      this.queue.push(pending as Pending<unknown>);
      signal?.addEventListener(
        "abort",
        () => {
          const index = this.queue.indexOf(pending as Pending<unknown>);
          if (index >= 0) {
            this.queue.splice(index, 1);
            clearTimeout(pending.timer);
            reject(new ReaderContractError("unavailable", "Request was cancelled."));
          }
        },
        { once: true },
      );
    });
  }

  private async execute<T>(
    task: () => Promise<T>,
    admitted: number,
    signal?: AbortSignal,
  ): Promise<T> {
    this.active++;
    const remaining = Math.min(
      this.limits.executionTimeoutMs,
      Math.max(0, admitted + this.limits.deadlineMs - Date.now()),
    );
    try {
      if (!remaining) throw new ReaderContractError("timeout", "Reader request timed out.", 1000);
      return await new Promise<T>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new ReaderContractError("timeout", "Reader execution timed out.", 1000)),
          remaining,
        );
        signal?.addEventListener(
          "abort",
          () => reject(new ReaderContractError("unavailable", "Request was cancelled.")),
          { once: true },
        );
        task()
          .then(resolve, reject)
          .finally(() => clearTimeout(timer));
      });
    } finally {
      this.active--;
      this.drain();
    }
  }

  private drain() {
    while (this.active < this.limits.workers && this.queue.length) {
      const pending = this.queue.shift()!;
      clearTimeout(pending.timer);
      this.execute(pending.task, pending.admitted, pending.signal).then(
        pending.resolve,
        pending.reject,
      );
    }
  }
}
