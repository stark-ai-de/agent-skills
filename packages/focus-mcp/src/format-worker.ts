import { parentPort } from "node:worker_threads";
import { transformMarkdown } from "@stark-ai-de/bionic-reading";
import type { ReaderOptions } from "./reader-options.js";

parentPort?.on("message", (job: { id: number; markdown: string; options: ReaderOptions }) => {
  try {
    parentPort?.postMessage(
      {
        id: job.id,
        result: transformMarkdown(job.markdown, job.options, { isStreaming: false }),
      },
      [],
    );
  } catch {
    parentPort?.postMessage({ id: job.id, error: "Formatter failed." }, []);
  }
});
