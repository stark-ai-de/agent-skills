#!/usr/bin/env node
import { readOptions } from "./skillopt-cli-options.mjs";
import {
  assistantContent,
  redact,
  sanitizeDisplayUrl,
  sanitizePayload,
  sensitiveUrlValues,
} from "./endpoint-probe-redaction.mjs";

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const defaultTimeoutMs = 60_000;

const usage = `Usage: node probe-openai-compatible-endpoint.mjs [options]

Checks an OpenAI-compatible /v1 endpoint by listing models and running one chat completion.

Options:
  --base-url <url>    Base URL, default SKILLOPT_OPENAI_BASE_URL or OPENAI_BASE_URL
  --api-key <token>   Bearer token, default SKILLOPT_OPENAI_API_KEY or OPENAI_API_KEY
  --model <name>      Model to call, default SKILLOPT_TARGET_MODEL or SKILLOPT_OPTIMIZER_MODEL
  --timeout-ms <ms>   Request timeout, default 60000
  --json
  --help`;

const flags = new Map([["--json", ["json", true]]]);

const values = new Map([
  ["--base-url", "baseUrl"],
  ["--api-key", "apiKey"],
  ["--model", "model"],
  ["--timeout-ms", "timeoutMs"],
]);

const validateArgs = function validateArgs(args) {
  if (!args.baseUrl) {
    fail("--base-url or SKILLOPT_OPENAI_BASE_URL is required");
  }

  if (!args.model) {
    fail("--model or SKILLOPT_TARGET_MODEL is required");
  }

  args.timeoutMs = Number(args.timeoutMs);

  if (!Number.isInteger(args.timeoutMs) || args.timeoutMs <= 0) {
    fail("--timeout-ms must be a positive integer");
  }

  args.baseUrl = args.baseUrl.replace(/\/+$/u, "");
};

const parseArgs = function parseArgs(argv) {
  const args = {
    baseUrl:
      process.env.SKILLOPT_OPENAI_BASE_URL || process.env.OPENAI_BASE_URL || "",
    apiKey:
      process.env.SKILLOPT_OPENAI_API_KEY || process.env.OPENAI_API_KEY || "",
    model:
      process.env.SKILLOPT_TARGET_MODEL ||
      process.env.SKILLOPT_OPTIMIZER_MODEL ||
      "",
    timeoutMs: defaultTimeoutMs,
    json: false,
  };

  readOptions(args, argv, { flags, values, usage });

  validateArgs(args);

  return args;
};



const requestJson = async function requestJson(args, method, path, body = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), args.timeoutMs);
  const headers = { accept: "application/json" };

  if (args.apiKey) {
    headers.authorization = `Bearer ${args.apiKey}`;
  }

  if (body) {
    headers["content-type"] = "application/json";
  }

  try {
    const response = await fetch(`${args.baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let payload = null;

    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = {
        error: {
          message: redact(text, args.sensitiveValues).slice(0, 1000),
          type: "non_json_response",
        },
      };
    }

    return {
      ok: response.ok,
      status: response.status,
      payload: sanitizePayload(payload, args.sensitiveValues),
      assistantContent: assistantContent(payload),
    };
  } finally {
    clearTimeout(timer);
  }
};

const printHuman = function printHuman(result) {
  console.log(
    `OpenAI-compatible endpoint probe: ${result.ok ? "ready" : "blocked"}`,
  );
  console.log(`Base URL: ${result.base_url}`);
  console.log(`Model: ${result.model}`);
  console.log(`Auth present: ${result.auth_present ? "yes" : "no"}`);

  if (result.models) {
    console.log(`Models request: HTTP ${result.models.status}`);
  }

  if (result.chat) {
    console.log(`Chat request: HTTP ${result.chat.status}`);
  }

  if (result.error) {
    console.log(`Error: ${result.error}`);
  }
};

const checkEndpoint = async function checkEndpoint(args, result) {
  try {
    result.models = await requestJson(args, "GET", "/models");

    const chatBody = {
      model: args.model,
      messages: [
        {
          role: "user",
          content: "Reply with exactly SKILLOPT_ENDPOINT_READY.",
        },
      ],
      temperature: 0,
      max_tokens: 16,
    };

    result.chat = await requestJson(
      args,
      "POST",
      "/chat/completions",
      chatBody,
    );
    const content = result.chat.assistantContent || "";
    delete result.models.assistantContent;
    delete result.chat.assistantContent;
    result.ok =
      result.models.ok &&
      result.chat.ok &&
      content.includes("SKILLOPT_ENDPOINT_READY");
  } catch (error) {
    result.error = redact(
      error instanceof Error ? error.message : String(error),
      args.sensitiveValues,
    );
  }
};

const main = async function main() {
  const args = parseArgs(process.argv.slice(2));
  args.sensitiveValues = [
    ...sensitiveUrlValues(args.baseUrl),
    args.apiKey,
  ].filter(Boolean);

  const result = {
    ok: false,
    base_url: sanitizeDisplayUrl(args.baseUrl),
    model: args.model,
    auth_present: Boolean(args.apiKey),
    models: null,
    chat: null,
  };

  await checkEndpoint(args, result);

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printHuman(result);
  }

  process.exit(result.ok ? 0 : 1);
};

main();
