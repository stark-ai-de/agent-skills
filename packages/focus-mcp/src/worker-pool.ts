import { Worker } from "node:worker_threads";
import { ReaderContractError } from "./reader-errors.js";
import type { ReaderOptions } from "./reader-options.js";
import type { CoreResult, Formatter } from "./format.js";

interface Job {
  id: number;
  markdown: string;
  options: ReaderOptions;
  resolve: (value: CoreResult) => void;
  reject: (error: ReaderContractError) => void;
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

class FormatterWorkerPool {
  private nextId = 1;
  private readonly queue: Job[] = [];
  private readonly slots: Slot[] = [];
  private readonly maxQueued: number;
  private closed = false;

  constructor(size = 2, maxQueued = 8) {
    this.maxQueued = maxQueued;

    for (let index = 0; index < size; index += 1) {
      this.slots.push(this.createSlot());
    }
  }

  readonly format: Formatter = async (markdown, options, signal) => {
    if (this.closed) {
      throw new ReaderContractError("unavailable", "Reader is unavailable.");
    }

    if (signal?.aborted === true) {
      throw new ReaderContractError("unavailable", "Request was cancelled.");
    }

    if (this.queue.length >= this.maxQueued && this.slots.every((slot) => slot.job)) {
      throw new ReaderContractError("busy", "Reader is busy. Try again shortly.", 1000);
    }

    const { promise, resolve, reject } = Promise.withResolvers<CoreResult>();

    const job: Job = {
      id: this.nextId,
      markdown,
      options,
      resolve,
      reject,
      admitted: Date.now(),
      queueTimer: undefined,
      signal,
      abort: undefined,
    };

    this.nextId += 1;
    job.queueTimer = setTimeout(() => {
      this.cancelQueued(
        job,
        new ReaderContractError("timeout", "Reader queue wait timed out.", 1000),
      );
    }, 5000);
    this.queue.push(job);
    job.abort = () => {
      const queued = this.queue.indexOf(job);

      if (queued !== -1) {
        this.queue.splice(queued, 1);

        if (job.queueTimer) {
          clearTimeout(job.queueTimer);
        }

        job.reject(new ReaderContractError("unavailable", "Request was cancelled."));

        return;
      }

      const slot = this.slots.find((candidate) => candidate.job === job);

      if (slot) {
        this.replace(slot, new ReaderContractError("unavailable", "Request was cancelled."));
      }
    };

    signal?.addEventListener("abort", job.abort, { once: true });
    this.dispatch();

    return await promise;
  };
  async close(): Promise<void> {
    if (this.closed) {
      return;
    }

    this.closed = true;

    const slots = this.slots.splice(0);
    const queued = this.queue.splice(0);

    for (const slot of slots) {
      const { job } = slot;
      FormatterWorkerPool.clear(slot);
      job?.reject(new ReaderContractError("unavailable", "Reader is unavailable."));
    }

    for (const job of queued) {
      if (job.queueTimer) {
        clearTimeout(job.queueTimer);
      }

      job.queueTimer = undefined;

      if (job.signal && job.abort) {
        job.signal.removeEventListener("abort", job.abort);
      }

      job.reject(new ReaderContractError("unavailable", "Reader is unavailable."));
    }

    await Promise.all(slots.map((slot) => slot.worker.terminate()));
  }
  private createSlot(): Slot {
    const worker = new Worker(new URL("format-worker.js", import.meta.url));
    const slot: Slot = { worker, job: undefined, timer: undefined };
    worker.on("message", (message: { id: number; result?: CoreResult; error?: string }) => {
      if (!slot.job || slot.job.id !== message.id) {
        return;
      }

      const { job } = slot;
      FormatterWorkerPool.clear(slot);

      if (message.result) {
        job.resolve(message.result);
      } else {
        job.reject(new ReaderContractError("unavailable", message.error ?? "Formatter failed."));
      }

      this.dispatch();
    });
    worker.on("error", () => {
      this.replace(slot, new ReaderContractError("unavailable", "Formatter worker failed."));
    });
    worker.on("exit", (code) => {
      if (code !== 0 && this.slots.includes(slot)) {
        this.replace(slot, new ReaderContractError("unavailable", "Formatter worker exited."));
      }
    });

    return slot;
  }
  private dispatch() {
    for (const slot of this.slots) {
      if (slot.job) {
        continue;
      }

      const job = this.nextReadyJob();

      if (!job) {
        return;
      }

      slot.job = job;
      slot.timer = setTimeout(
        () => {
          this.replace(
            slot,
            new ReaderContractError("timeout", "Reader execution timed out.", 1000),
          );
        },
        Math.min(3000, job.admitted + 8000 - Date.now()),
      );
      slot.worker.postMessage({ id: job.id, markdown: job.markdown, options: job.options }, []);
    }
  }
  private nextReadyJob(): Job | undefined {
    let job = this.queue.shift();

    while (job) {
      clearTimeout(job.queueTimer);
      job.queueTimer = undefined;

      if (Date.now() - job.admitted < 5000) {
        return job;
      }

      if (job.abort) {
        job.signal?.removeEventListener("abort", job.abort);
      }

      job.reject(new ReaderContractError("timeout", "Reader queue wait timed out.", 1000));
      job = this.queue.shift();
    }

    return undefined;
  }
  private static clear(slot: Slot) {
    if (slot.timer) {
      clearTimeout(slot.timer);
    }

    if (slot.job?.signal && slot.job.abort) {
      slot.job.signal.removeEventListener("abort", slot.job.abort);
    }

    slot.timer = undefined;
    slot.job = undefined;
  }
  private cancelQueued(job: Job, error: ReaderContractError) {
    const index = this.queue.indexOf(job);

    if (index !== -1) {
      this.queue.splice(index, 1);

      if (job.signal && job.abort) {
        job.signal.removeEventListener("abort", job.abort);
      }

      job.queueTimer = undefined;
      job.reject(error);
    }
  }
  private replace(slot: Slot, error: ReaderContractError) {
    const index = this.slots.indexOf(slot);

    if (index === -1) {
      return;
    }

    const { job } = slot;
    FormatterWorkerPool.clear(slot);
    this.slots.splice(index, 1);
    void slot.worker.terminate();
    this.slots.push(this.createSlot());
    job?.reject(error);
    this.dispatch();
  }
}

let sharedPool: FormatterWorkerPool | undefined;
let closingPool: Promise<void> | undefined;

export const pooledFormatMarkdown: Formatter = async (markdown, options, signal) => {
  sharedPool ??= new FormatterWorkerPool();

  return await sharedPool.format(markdown, options, signal);
};

export const shutdownFormatterPool = async (): Promise<void> => {
  const pool = sharedPool;

  if (!pool) {
    await closingPool;

    return;
  }

  sharedPool = undefined;
  const closing = pool.close();
  closingPool = closing;

  try {
    await closing;
  } finally {
    if (closingPool === closing) {
      closingPool = undefined;
    }
  }
};
