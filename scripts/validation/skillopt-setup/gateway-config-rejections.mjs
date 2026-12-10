import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const initialFixtures = [
  {
    file: "proto.json",
    body: '{"__proto__":{"polluted":true},"auth":{"enabled":false}}\n',
    expected: "Unsupported config key: __proto__",
    failure: "gateway config hardening did not reject prototype pollution keys",
  },

  {
    file: "proto.yaml",
    body: "__proto__:\n  polluted: true\nauth:\n  enabled: false\n",
    expected: "Unsupported config key: __proto__",
    failure: "gateway YAML parser accepted a prototype pollution key",
  },

  {
    file: "numeric.json",
    body: JSON.stringify({
      server: { host: "127.0.0.1", port: 15_090 },
      auth: { enabled: false },
      codex: { max_queue_length: -1 },
    }),
    expected: "codex.max_queue_length must be a non-negative integer",
    failure: "gateway config hardening did not reject invalid numeric limits",
  },
];

const workspaceFixtures = (tempDir) => [
  {
    file: "quoted-boolean.json",
    body: JSON.stringify({
      server: { host: "127.0.0.1", port: 15_092 },
      auth: { enabled: false },
      workspaces: { default: { path: tempDir, allow_write: "false" } },
    }),
    expected: "workspaces.default.allow_write must be a boolean",
    failure: "gateway config hardening accepted quoted false as a truthy write authorization",
  },

  {
    file: "writable-workspace.json",
    body: JSON.stringify({
      server: { host: "127.0.0.1", port: 15_093 },
      auth: { enabled: false },
      workspaces: { default: { path: tempDir, allow_write: true } },
    }),
    expected: "allow_write=true is unsupported",
    failure: "gateway config hardening accepted a writable workspace without OS isolation",
  },

  {
    file: "workspace-write-model.json",
    body: JSON.stringify({
      server: { host: "127.0.0.1", port: 15_094 },
      auth: { enabled: false },
      workspaces: { default: { path: tempDir, allow_write: false } },
      models: {
        codex: {
          codex_model: "test",
          workspace: "default",
          sandbox: "workspace-write",
        },
      },
    }),
    expected: "uses workspace-write",
    failure: "gateway config hardening accepted a workspace-write model without OS isolation",
  },
];

const finalFixtures = (tempDir) => [
  {
    file: "model-profile.json",
    body: JSON.stringify({
      server: { host: "127.0.0.1", port: 15_096 },
      auth: { enabled: false },
      workspaces: { default: { path: tempDir, allow_write: false } },
      models: {
        codex: {
          codex_model: "test",
          workspace: "default",
          sandbox: "read-only",
          profile: "host-profile",
        },
      },
    }),
    expected: "profiles are unsupported for the strict gateway",
    failure: "gateway config hardening accepted a model profile",
  },

  {
    file: "remote.json",
    body: JSON.stringify({
      server: { host: "0.0.0.0", port: 15_091 },
      auth: { enabled: true, bearer_tokens: ["remote-smoke-token"] },
    }),
    expected: "Non-loopback bindings are disabled",
    failure: "gateway config hardening did not reject a non-loopback listener",
  },
];

const strictOptions = [
  ["user-config", { ignore_user_config: false }, "codex.ignore_user_config=false is unsupported"],
  ["rules", { ignore_rules: false }, "codex.ignore_rules=false is unsupported"],
  ["environment", { inherit_env: true }, "codex.inherit_env=true is unsupported"],
  ["profiles", { allowed_profiles: ["host-profile"] }, "codex.allowed_profiles must be empty"],
];

const strictFixtures = () =>
  strictOptions.map(([name, codex, expected]) => ({
    file: `strict-${name}.json`,
    body: JSON.stringify({
      server: { host: "127.0.0.1", port: 15_095 },
      auth: { enabled: false },
      codex,
    }),
    expected,
    failure: `gateway config hardening accepted insecure ${name} settings`,
  }));

const expectRejection = (root, gateway, args, { expected, failure }) => {
  const result = spawnSync(process.execPath, [gateway, "--config", ...args], {
    cwd: root,
    encoding: "utf-8",
    timeout: 10_000,
  });

  const output = `${result.stdout}${result.stderr}`;

  if (result.status !== 2 || !output.includes(expected)) {
    throw new Error(failure);
  }
};

export const validateGatewayConfigHardening = (root, skillRoot) => {
  const gateway = path.join(skillRoot, "scripts/codex-local-openai-chat-gateway.mjs");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-gateway-config-"));

  try {
    expectRejection(root, gateway, [], {
      expected: "--config requires a value",
      failure: "gateway config hardening did not reject missing --config value",
    });

    const fixtures = [
      ...initialFixtures,
      ...workspaceFixtures(directory),
      ...strictFixtures(),
      ...finalFixtures(directory),
    ];

    for (const fixture of fixtures) {
      const file = path.join(directory, fixture.file);
      fs.writeFileSync(file, fixture.body, "utf-8");
      expectRejection(root, gateway, [file], fixture);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
