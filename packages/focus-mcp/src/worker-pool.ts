import { Worker } from "node:worker_threads";
import { ReaderContractError, type ReaderOptions } from "./contracts.js";
import type { CoreResult, Formatter } from "./format.js";

interface Job {
  id: number;
  markdown: string;
  options: ReaderOptions;
  resolve: (value: CoreResult) => void;
  reject: (error: unknown) => void;
  admitted: number;
  queueTimer: NodeJS.Timeout | undefined;
  signal: AbortSignal | undefined;
  abort: (() => void) | undefined;
}
interface Slot {
  worker: Worker;
  job: Job | undefined;
  timer: NodeJS.Timeout | undefined;
}
export class FormatterWorkerPool {
  private nextId = 1;
  private readonly queue: Job[] = [];
  private readonly slots: Slot[] = [];
  constructor(
    private readonly size = 2,
    private readonly maxQueued = 8,
  ) {
    for (let index = 0; index < size; index++) this.slots.push(this.createSlot());
  }
  readonly format: Formatter = (markdown, options, signal) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new ReaderContractError("unavailable", "Request was cancelled."));
        return;
      }
      if (this.queue.length >= this.maxQueued && this.slots.every((slot) => slot.job)) {
        reject(new ReaderContractError("busy", "Reader is busy. Try again shortly.", 1000));
        return;
      }
      const job: Job = {
        id: this.nextId++,
        markdown,
        options,
        resolve,
        reject,
        admitted: Date.now(),
        queueTimer: undefined,
        signal,
        abort: undefined,
      };
      job.queueTimer = setTimeout(
        () =>
          this.cancelQueued(
            job,
            new ReaderContractError("timeout", "Reader queue wait timed out.", 1000),
          ),
        5_000,
      );
      this.queue.push(job);
      job.abort = () => {
        const queued = this.queue.indexOf(job);
        if (queued >= 0) {
          this.queue.splice(queued, 1);
          if (job.queueTimer) clearTimeout(job.queueTimer);
          job.reject(new ReaderContractError("unavailable", "Request was cancelled."));
          return;
        }
        const slot = this.slots.find((candidate) => candidate.job === job);
        if (slot)
          this.replace(slot, new ReaderContractError("unavailable", "Request was cancelled."));
      };
      signal?.addEventListener("abort", job.abort, { once: true });
      this.dispatch();
    });
  private createSlot(): Slot {
    const worker = new Worker(new URL("./format-worker.js", import.meta.url));
    const slot: Slot = { worker, job: undefined, timer: undefined };
    worker.on("message", (message: { id: number; result?: CoreResult; error?: string }) => {
      if (!slot.job || slot.job.id !== message.id) return;
      const job = slot.job;
      this.clear(slot);
      message.result
        ? job.resolve(message.result)
        : job.reject(new ReaderContractError("unavailable", message.error ?? "Formatter failed."));
      this.dispatch();
    });
    worker.on("error", () =>
      this.replace(slot, new ReaderContractError("unavailable", "Formatter worker failed.")),
    );
    worker.on("exit", (code) => {
      if (code !== 0 && this.slots.includes(slot))
        this.replace(slot, new ReaderContractError("unavailable", "Formatter worker exited."));
    });
    return slot;
  }
  private dispatch() {
    for (const slot of this.slots) {
      if (slot.job) continue;
      const job = this.queue.shift();
      if (!job) return;
      if (job.queueTimer) clearTimeout(job.queueTimer);
      if (Date.now() - job.admitted >= 5_000) {
        job.reject(new ReaderContractError("timeout", "Reader queue wait timed out.", 1000));
        continue;
      }
      slot.job = job;
      slot.timer = setTimeout(
        () =>
          this.replace(
            slot,
            new ReaderContractError("timeout", "Reader execution timed out.", 1000),
          ),
        Math.min(3_000, job.admitted + 8_000 - Date.now()),
      );
      slot.worker.postMessage({ id: job.id, markdown: job.markdown, options: job.options });
    }
  }
  private clear(slot: Slot) {
    if (slot.timer) clearTimeout(slot.timer);
    if (slot.job?.signal && slot.job.abort)
      slot.job.signal.removeEventListener("abort", slot.job.abort);
    slot.timer = undefined;
    slot.job = undefined;
  }
  private cancelQueued(job: Job, error: unknown) {
    const index = this.queue.indexOf(job);
    if (index >= 0) {
      this.queue.splice(index, 1);
      if (job.signal && job.abort) job.signal.removeEventListener("abort", job.abort);
      job.queueTimer = undefined;
      job.reject(error);
    }
  }
  private replace(slot: Slot, error: unknown) {
    const index = this.slots.indexOf(slot);
    if (index < 0) return;
    const job = slot.job;
    this.clear(slot);
    this.slots.splice(index, 1);
    void slot.worker.terminate();
    this.slots.push(this.createSlot());
    job?.reject(error);
    this.dispatch();
  }
}
const sharedPool = new FormatterWorkerPool();
export const pooledFormatMarkdown = sharedPool.format;
