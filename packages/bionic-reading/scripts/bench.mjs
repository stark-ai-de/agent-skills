import { performance } from "node:perf_hooks";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown } from "../dist/index.js";

for (const kib of [10, 100]) {
  const unit = "Reading helps us focus while thoughtful people calmly review helpful prose.\n\n";
  const input = unit.repeat(Math.ceil((kib * 1024) / Buffer.byteLength(unit))).slice(0, kib * 1024);

  for (let warmup = 0; warmup < 3; warmup += 1) {
    transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, { isStreaming: false });
  }

  const samples = [];

  for (let run = 0; run < 10; run += 1) {
    const start = performance.now();

    transformMarkdown(input, DEFAULT_BIONIC_OPTIONS, { isStreaming: false });
    samples.push(performance.now() - start);
  }

  const orderedSamples = samples.toSorted((a, b) => a - b);

  console.log(
    JSON.stringify({
      kib,
      medianMs: Number(orderedSamples[Math.floor(orderedSamples.length / 2)].toFixed(2)),
      p95Ms: Number(orderedSamples[Math.ceil(orderedSamples.length * 0.95) - 1].toFixed(2)),
      node: process.version,
      icu: process.versions.icu,
      platform: `${process.platform}-${process.arch}`,
    }),
  );
}
