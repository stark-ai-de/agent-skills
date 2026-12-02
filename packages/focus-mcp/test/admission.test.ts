import assert from "node:assert/strict";
import test from "node:test";
import { AdmissionController } from "../src/admission.ts";

test("runs two jobs and refuses work beyond the eight-job queue", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const controller = new AdmissionController({
    workers: 2,
    maxQueued: 8,
    queueTimeoutMs: 5_000,
    executionTimeoutMs: 3_000,
    deadlineMs: 8_000,
  });
  const accepted = Array.from({ length: 10 }, () =>
    controller.run(async () => {
      await gate;
      return "ok";
    }),
  );
  await assert.rejects(
    () => controller.run(async () => "overflow"),
    (error: { code?: string }) => error.code === "busy",
  );
  release();
  assert.deepEqual(await Promise.all(accepted), Array(10).fill("ok"));
});

test("expires queued work without executing it", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const controller = new AdmissionController({
    workers: 1,
    maxQueued: 1,
    queueTimeoutMs: 10,
    executionTimeoutMs: 1_000,
    deadlineMs: 1_000,
  });
  const active = controller.run(async () => {
    await gate;
    return "active";
  });
  let executed = false;
  await assert.rejects(
    () =>
      controller.run(async () => {
        executed = true;
        return "queued";
      }),
    (error: { code?: string }) => error.code === "timeout",
  );
  assert.equal(executed, false);
  release();
  await active;
});
