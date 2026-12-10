import { waitForBrowserSocket } from "./browser-socket.mjs";
// SPDX-License-Identifier: Apache-2.0
import { setTimeout as delay } from "node:timers/promises";

const settleCommand = (pending, message) => {
  const entry = pending.get(message.id);

  if (!entry) {
    return;
  }

  pending.delete(message.id);
  clearTimeout(entry.timeout);

  if (message.error) {
    entry.reject(new Error(JSON.stringify(message.error)));
  } else {
    entry.resolve(message.result);
  }
};

export const connectBrowser = async (socket, timeoutMs) => {
  await waitForBrowserSocket(socket);
  const pending = new Map();
  const requests = [];
  const errors = [];
  let sequence = 0;

  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);

    settleCommand(pending, message);

    if (message.method === "Network.requestWillBeSent") {
      requests.push(message.params.request.url);
    }

    if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params.exceptionDetails.text);
    }
  });

  const send = (method, params, sessionId) => {
    sequence += 1;
    const id = sequence;
    const command = Promise.withResolvers();

    const timeout = setTimeout(() => {
      pending.delete(id);
      command.reject(new Error(`CDP timeout: ${method}`));
    }, timeoutMs);

    pending.set(id, { ...command, timeout });

    try {
      socket.send(JSON.stringify({ id, method, params: params ?? {}, sessionId }));
    } catch (error) {
      pending.delete(id);
      clearTimeout(timeout);
      command.reject(error);
    }

    return command.promise;
  };

  return { send, requests, errors, close: () => socket.close() };
};

export const waitForBrowserCondition = async function waitForBrowserCondition(
  probe,
  message,
  attempts = 100,
) {
  if (await probe()) {
    return;
  }

  if (attempts === 1) {
    throw new Error(message);
  }

  await delay(30);
  await waitForBrowserCondition(probe, message, attempts - 1);
};

export const runBrowserCases = async (cases, check) => {
  let pending = Promise.resolve();

  for (const input of cases) {
    pending = pending.then(() => check(input));
  }

  await pending;
};

export const createBrowserEvaluator = (page) => async (expression) => {
  const result = await page("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });

  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }

  return result.result.value;
};
