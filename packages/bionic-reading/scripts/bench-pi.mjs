import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { DEFAULT_BIONIC_OPTIONS, transformMarkdown } from "../dist/index.js";

const sizesKiB = [0.25, 0.5, 1, 2, 5, 10];
const proseUnit = "Reading helps us focus while thoughtful people calmly review helpful prose. ";

const mixedUnit = [
  "## Reading focus",
  "Helpful prose keeps attention while `inlineCode` remains unchanged.",
  "- Review https://example.com/path and `/usr/local/bin` safely.",
  "- Calm readers inspect **existing emphasis** without rewriting it.",
  "",
].join("\n");

const cases = [
  ["prose", proseUnit],
  ["mixed-markdown", mixedUnit],
];

const fixture = (unit, kib) => {
  const target = Math.floor(kib * 1024);
  let value = unit.repeat(Math.ceil(target / Buffer.byteLength(unit, "utf-8")));

  while (Buffer.byteLength(value, "utf-8") > target) {
    value = value.slice(0, -1);
  }

  return value;
};

const summary = (samples) => {
  const ordered = samples.toSorted((a, b) => a - b);
  const median = ordered[Math.floor(ordered.length / 2)];
  const p95 = ordered[Math.ceil(ordered.length * 0.95) - 1];

  return {
    medianMs: Number(median.toFixed(3)),
    p95Ms: Number(p95.toFixed(3)),
  };
};

const timed = (markdown, context) => {
  const start = performance.now();
  const result = transformMarkdown(markdown, DEFAULT_BIONIC_OPTIONS, context);

  return { elapsed: performance.now() - start, result };
};

const measure = (count, sample) => Array.from({ length: count }, sample);

const measureCold = (kind, kib) =>
  measure(10, () => {
    const child = spawnSync(
      process.execPath,
      [import.meta.filename, "--cold", kind, String(kib)],
      { encoding: "utf-8" },
    );

    if (child.status !== 0) {
      throw new Error(child.stderr || "cold benchmark child failed");
    }

    return Number(child.stdout);
  });

const measureStreaming = (markdown) =>
  measure(100, () => {
    const sample = timed(markdown, { isStreaming: true });

    if (sample.result.markdown !== markdown || sample.result.changed) {
      throw new Error("streaming mutated input");
    }

    return sample.elapsed;
  });

const benchmarkCase = ([kind, unit], kib) => {
  const markdown = fixture(unit, kib);
  const finalRender = () => timed(markdown, { isStreaming: false }).elapsed;

  return {
    kind,
    requestedKiB: kib,
    bytes: Buffer.byteLength(markdown, "utf-8"),
    cold: summary(measureCold(kind, kib)),
    warm: summary(measure(30, finalRender)),
    // Pi invokes the same synchronous callback again for terminal redraws and width changes.
    repeatedRedraw: summary(measure(30, finalRender)),
    streaming: summary(measureStreaming(markdown)),
  };
};

const [, , mode, selectedKind, selectedKib] = process.argv;

if (mode === "--cold") {
  const unit = selectedKind === "prose" ? proseUnit : mixedUnit;
  const markdown = fixture(unit, Number(selectedKib));

  process.stdout.write(String(timed(markdown, { isStreaming: false }).elapsed));
} else {
  const results = cases.flatMap((benchmark) =>
    sizesKiB.map((kib) => benchmarkCase(benchmark, kib)),
  );

  console.log(
    JSON.stringify(
      {
        runtime: {
          node: process.version,
          icu: process.versions.icu,
          platform: `${process.platform}-${process.arch}`,
        },
        iterations: { coldProcesses: 10, warm: 30, repeatedRedraw: 30, streaming: 100 },
        results,
      },
      null,
      2,
    ),
  );
}
