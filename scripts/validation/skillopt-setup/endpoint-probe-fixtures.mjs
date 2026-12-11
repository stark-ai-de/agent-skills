import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { waitForFile } from "./gateway-fixture-wait.mjs";

const apiKey = "probe-bearer-secret-value";
const responseSecret = "provider-response-secret-value";

const urlSecrets = [
  "url-user-secret",
  "url-password-secret",
  "query-secret",
  "signature-secret",
  "fragment-secret",
];

const runProbe = ({ root, script }, baseUrl, timeoutMs, extraArgs = []) => {
  const result = spawnSync(
    process.execPath,
    [
      script,
      "--base-url",
      baseUrl,
      ...extraArgs,
      "--model",
      "probe-model",
      "--timeout-ms",
      timeoutMs,
      "--json",
    ],
    { cwd: root, encoding: "utf-8", timeout: 5000 },
  );

  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

const assertRedacted = (label, output, secrets) => {
  for (const secret of secrets) {
    if (output.includes(secret)) {
      throw new Error(`${label}: unexpected content ${JSON.stringify(secret)}`);
    }
  }
};

const validateUnsafeUrl = (context) => {
  const unsafeUrl =
    "http://url-user-secret:url-password-secret@127.0.0.1:1/v1" +
    "?api_key=query-secret&X-Amz-Signature=signature-secret#fragment-secret";

  const { status, output } = runProbe(context, unsafeUrl, "1000");

  if (status !== 1) {
    throw new Error(`endpoint probe unsafe-URL smoke exited ${status}`);
  }

  assertRedacted("endpoint probe unsafe URL", output, urlSecrets);
};

const echoScript = (readyFile) => `import fs from "node:fs";
import http from "node:http";
const server = http.createServer((request, response) => {
  response.writeHead(500, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: {
    type: "provider_error",
    code: "echo_error",
    message: "authorization=" + request.headers.authorization + " response=${responseSecret}",
  }}));
});
server.listen(${15_150 + Math.floor(Math.random() * 1000)}, "127.0.0.1", () => {
  fs.writeFileSync(${JSON.stringify(readyFile)}, String(server.address().port));
});
`;

const validateEcho = async (context, readyFile) => {
  await waitForFile(readyFile);

  const port = Number(fs.readFileSync(readyFile, "utf-8"));
  const baseUrl = `http://127.0.0.1:${port}/v1?token=${responseSecret}`;
  const { status, output } = runProbe(context, baseUrl, "2000", ["--api-key", apiKey]);

  if (status !== 1) {
    throw new Error(`endpoint probe provider-error smoke exited ${status}: ${output}`);
  }

  assertRedacted("endpoint probe provider error", output, [apiKey, responseSecret]);

  if (!output.includes("[redacted]")) {
    throw new Error(
      'endpoint probe provider error: expected output/content to include "[redacted]"',
    );
  }
};

const validateProviderError = async (context, tempDir) => {
  const serverScript = path.join(tempDir, "echo-server.mjs");
  const readyFile = path.join(tempDir, "ready");
  fs.writeFileSync(serverScript, echoScript(readyFile), "utf-8");

  const server = spawn(process.execPath, [serverScript], {
    cwd: tempDir,
    stdio: ["ignore", "ignore", "pipe"],
  });

  let stderr = "";

  server.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf-8");
  });

  try {
    await validateEcho(context, readyFile);
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      const closed = once(server, "close");
      server.kill("SIGTERM");
      await closed;
    }
  }

  if (stderr) {
    throw new Error(`endpoint probe redaction server failed: ${stderr}`);
  }
};

export const validateEndpointProbeRedaction = async (root, skillRoot) => {
  const context = {
    root,
    script: path.join(skillRoot, "scripts/probe-openai-compatible-endpoint.mjs"),
  };

  validateUnsafeUrl(context);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-endpoint-redaction-"));

  try {
    await validateProviderError(context, tempDir);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};
