import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { AdmissionController } from "../src/admission.ts";

test("a timed-out operation retains capacity until the worker settles", async () => {
  const worker = Promise.withResolvers<string>();

  const controller = new AdmissionController({
    workers: 1,
    maxQueued: 0,
    queueTimeoutMs: 20,
    executionTimeoutMs: 10,
    deadlineMs: 100,
  });

  await assert.rejects(
    controller.run(() => worker.promise),
    { code: "timeout" },
  );
  await assert.rejects(
    controller.run(() => Promise.resolve("second")),
    { code: "busy" },
  );
  worker.resolve("late");
  await setImmediate();
  assert.equal(await controller.run(() => Promise.resolve("next")), "next");
});

test("runs two jobs and refuses work beyond the eight-job queue", async () => {
  const { promise: gate, resolve: release } = Promise.withResolvers<undefined>();

  const controller = new AdmissionController({
    workers: 2,
    maxQueued: 8,
    queueTimeoutMs: 5000,
    executionTimeoutMs: 3000,
    deadlineMs: 8000,
  });

  const accepted = Array.from({ length: 10 }, () =>
    controller.run(async () => {
      await gate;

      return "ok";
    }),
  );

  await assert.rejects(
    () => controller.run(() => Promise.resolve("overflow")),
    (error: { code?: string }) => error.code === "busy",
  );
  release(undefined);
  assert.deepEqual(
    await Promise.all(accepted),
    Array.from({ length: 10 }, () => "ok"),
  );
});

test("expires queued work without executing it", async () => {
  const { promise: gate, resolve: release } = Promise.withResolvers<undefined>();

  const controller = new AdmissionController({
    workers: 1,
    maxQueued: 1,
    queueTimeoutMs: 10,
    executionTimeoutMs: 1000,
    deadlineMs: 1000,
  });

  const active = controller.run(async () => {
    await gate;

    return "active";
  });

  let executed = false;
  await assert.rejects(
    () =>
      controller.run(() => {
        executed = true;

        return Promise.resolve("queued");
      }),
    (error: { code?: string }) => error.code === "timeout",
  );
  assert.equal(executed, false);
  release(undefined);
  await active;
});
