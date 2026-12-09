import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { validateQualificationRecord } from "../../../scripts/plugin/package-focus-plugin.mjs";
import { readAttestedReceipt } from "../scripts/component-receipt.mjs";
import { observeGitDeployment, qualifyEndpoint } from "../scripts/qualify-endpoint.mjs";
import { READER_RESOURCE_URI } from "../src/limits.ts";

test("both Vercel functions package every readiness artifact", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf-8"));

  const expected =
    "dist/{reader-1.0.0.html,reader-1.0.1.html,reader-1.0.2.html,reader-1.0.3.html,reader-1.0.4.html,format-worker.js,provenance.json}";

  assert.equal(config.functions["api/mcp.ts"].includeFiles, expected);
  assert.equal(config.functions["api/readyz.ts"].includeFiles, expected);
  assert.match(config.buildCommand, /@stark-ai-de\/bionic-reading build/u);
  assert.equal(config.outputDirectory, "public");
  assert.notEqual(config.outputDirectory, "dist");
});

test("generated build versions match their owning package manifests", async () => {
  const service = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf-8"));

  const formatter = JSON.parse(
    await readFile(new URL("../../bionic-reading/package.json", import.meta.url), "utf-8"),
  );

  const generated = await import("../src/build-info.generated.ts");
  assert.equal(generated.SERVICE_VERSION, service.version);
  assert.equal(generated.FORMATTER_VERSION, formatter.version);
});

test("readiness reads the deployment identity at runtime after the complete artifact has been built", async () => {
  const provenance = JSON.parse(
    await readFile(new URL("../dist/provenance.json", import.meta.url), "utf-8"),
  );

  assert.equal(Object.hasOwn(provenance, "deploymentId"), false);
  assert.equal(Object.hasOwn(provenance, "serviceDigest"), false);
  const http = new URL("../dist/http.js", import.meta.url);

  // The HTTP entry point owns worker threads for the lifetime of the service.
  const program = `import { readiness } from ${JSON.stringify(http.href)};
    const reports = [];
    for (const revision of ["a", "b"]) {
      process.env.VERCEL_DEPLOYMENT_ID = "dpl_" + revision;
      process.env.FOCUS_MCP_ARTIFACT_DIGEST = "sha256:" + revision.repeat(64);
      reports.push(await readiness());
    }
    process.stdout.write(JSON.stringify(reports), () => process.exit(0));`;

  const reports = JSON.parse(
    execFileSync(process.execPath, ["--input-type=module", "--eval", program], {
      encoding: "utf-8",
      timeout: 10_000,
    }),
  );

  for (const [index, revision] of ["a", "b"].entries()) {
    assert.equal(reports[index].deploymentId, `dpl_${revision}`);
    assert.equal(reports[index].serviceDigest, `sha256:${revision.repeat(64)}`);
    assert.equal(reports[index].sourceRevision, provenance.sourceRevision);
  }
});

const endpoint = "https://reader.fixture.invalid/mcp";

const expected = {
  deploymentUrl: "https://stark-ai-focus-mcp-fixture.vercel.app",
  deploymentId: "dpl_fixture",
  sourceRevision: "b".repeat(40),
  serviceDigest: `sha256:${"a".repeat(64)}`,
};

const inventory = JSON.parse(
  await readFile(new URL("../resources/retained.json", import.meta.url), "utf-8"),
);

test("readiness rejects a missing resource from every retained Reader version", () => {
  const http = new URL("../dist/http.js", import.meta.url);
  const files = Object.keys(inventory).map((uri) => `reader-${uri.split("/").at(-1)}`);

  const program = `import assert from "node:assert/strict";
    import fs from "node:fs/promises";
    import { syncBuiltinESMExports } from "node:module";
    const access = fs.access;
    let missing;
    fs.access = async (url, ...args) => {
      if (new URL(url).pathname.endsWith("/" + missing)) {
        throw new Error("Missing retained Reader");
      }
      return access(url, ...args);
    };
    syncBuiltinESMExports();
    const { readiness } = await import(${JSON.stringify(http.href)});
    for (const file of ${JSON.stringify(files)}) {
      missing = file;
      await assert.rejects(readiness(), /Missing retained Reader/, file);
    }
    missing = undefined;
    assert.equal((await readiness()).ready, true);
    process.exit(0);`;

  execFileSync(process.execPath, ["--input-type=module", "--eval", program], {
    encoding: "utf-8",
    timeout: 10_000,
  });
});

const ready = {
  ...expected,
  ready: true,
  toolSchemaVersion: 1,
  serviceVersion: "1.0.0",
  formatterVersion: "2.0.0",
  resourceUri: READER_RESOURCE_URI,
  resourceDigest: inventory[READER_RESOURCE_URI],
  lockDigest: `sha256:${"c".repeat(64)}`,
  sdk: { server: "2.4.0", node: "2.1.2", extApps: "2.0.4" },
};

const fixtureTool = (name: string) => ({
  name,
  inputSchema: { type: "object" },
  ...(name === "open_reader" && { _meta: { ui: { resourceUri: READER_RESOURCE_URI } } }),
});

const fixtureResource = async (uri: string) => {
  const filename = `reader-${uri.split("/").at(-1)}`;
  const text = await readFile(new URL(`../dist/${filename}`, import.meta.url), "utf-8");

  return { contents: [{ uri, mimeType: "text/html;profile=mcp-app", text }] };
};

const fixtureToolResult = (name: string) => ({
  content: [],
  structuredContent: {
    schemaVersion: 1,
    ok: true,
    serviceVersion: ready.serviceVersion,
    formatterVersion: ready.formatterVersion,
    ...(name === "format_text"
      ? { markdown: "**Read**ing **hel**ps" }
      : { markdown: "Reading helps", skippedReason: "disabled" }),
  },
});

const serveMcp = (method: string, params: Record<string, string>) => {
  switch (method) {
    case "initialize": {
      return {
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: "fixture", version: "1.0" },
      };
    }

    case "tools/list": {
      return { tools: [fixtureTool("open_reader"), fixtureTool("format_text")] };
    }

    case "resources/list": {
      return { resources: Object.keys(inventory).map((uri) => ({ uri, name: uri })) };
    }

    case "resources/read": {
      return fixtureResource(params.uri);
    }

    case "tools/call": {
      return fixtureToolResult(params.name);
    }

    default: {
      throw new Error(`Unexpected request ${method}`);
    }
  }
};

interface FixtureOptions {
  endpoint?: string;
  readiness?: (Omit<typeof ready, "serviceDigest"> & { serviceDigest?: string })[];
  results?: Record<string, Awaited<ReturnType<typeof serveMcp>>>;
}

const fixtureRequests = (methods: string[], options: FixtureOptions = {}): typeof fetch => {
  const selectedEndpoint = options.endpoint ?? endpoint;
  const readiness = [...(options.readiness ?? [ready, ready])];
  const results = options.results ?? {};

  return async (input, init) => {
    const url = new URL(String(input));

    if (url.href === new URL("readyz", selectedEndpoint).href) {
      methods.push("readyz");

      return Response.json(readiness.shift());
    }

    assert.equal(url.href, selectedEndpoint);
    const { id, method, params } = JSON.parse(String(init?.body));
    methods.push(method);

    if (method === "notifications/initialized") {
      return new Response(null, { status: 202 });
    }

    const result = Object.hasOwn(results, method)
      ? results[method]
      : await serveMcp(method, params);

    return Response.json({ jsonrpc: "2.0", id, result });
  };
};

test("qualification exercises MCP tools and retained resources and rejects a replaced runtime at the same endpoint", async () => {
  const methods: string[] = [];
  const request = fixtureRequests(methods);
  const receipt = await qualifyEndpoint(endpoint, expected, request);
  assert.equal(receipt.serviceDigest, expected.serviceDigest);
  assert.equal(receipt.resourceUri, READER_RESOURCE_URI);
  assert.equal(methods.filter((m) => m === "resources/read").length, Object.keys(inventory).length);
  assert.equal(methods.filter((m) => m === "tools/call").length, 2);

  const changed = [
    { deploymentId: "dpl_replaced" },
    { sourceRevision: "c".repeat(40) },
    { serviceDigest: `sha256:${"d".repeat(64)}` },
  ];

  await Promise.all(
    changed.map((patch) =>
      assert.rejects(
        qualifyEndpoint(endpoint, { ...expected, ...patch }, fixtureRequests([])),
        /Unexpected deployed/u,
      ),
    ),
  );
});

test("deployment qualification requires an attested digest before contacting the endpoint", async () => {
  const methods: string[] = [];

  await Promise.all(
    [undefined, "", "sha256:not-a-digest"].map((serviceDigest) =>
      assert.rejects(
        qualifyEndpoint(endpoint, { ...expected, serviceDigest }, fixtureRequests(methods)),
        { code: "ERR_ASSERTION" },
      ),
    ),
  );

  assert.deepEqual(methods, []);
});

test("deployment qualification rejects readiness without the attested digest", async () => {
  const missingDigest = { ...ready };
  Reflect.deleteProperty(missingDigest, "serviceDigest");

  await assert.rejects(
    qualifyEndpoint(endpoint, expected, fixtureRequests([], { readiness: [missingDigest] })),
    /Unexpected deployed serviceDigest/u,
  );
});

const gitExpected = {
  deploymentUrl: expected.deploymentUrl,
  deploymentId: expected.deploymentId,
  sourceRevision: expected.sourceRevision,
};

const modes = [
  { name: "attested qualification", observe: qualifyEndpoint, identity: expected },
  { name: "Git deployment observation", observe: observeGitDeployment, identity: gitExpected },
];

for (const { name, observe, identity } of modes) {
  test(`${name} fully checks both legacy and shared Focus paths`, async () => {
    await Promise.all(
      ["/mcp", "/focus/mcp"].map(async (pathname) => {
        const selectedEndpoint = `https://reader.fixture.invalid${pathname}`;
        const methods: string[] = [];
        const request = fixtureRequests(methods, { endpoint: selectedEndpoint });
        const receipt = await observe(selectedEndpoint, identity, request);
        assert.equal(receipt.endpoint, selectedEndpoint);
        assert.equal(receipt.resourceUri, READER_RESOURCE_URI);
        assert.deepEqual(receipt.tools, ["format_text", "open_reader"]);
        assert.equal(methods.filter((method) => method === "readyz").length, 2);
        assert.equal(methods.filter((method) => method === "tools/call").length, 2);
        assert.equal(
          methods.filter((method) => method === "resources/read").length,
          Object.keys(inventory).length,
        );
      }),
    );
  });

  test(`${name} rejects missing tools and retained resources`, async () => {
    const failures = [
      { method: "tools/list", result: { tools: [] }, message: /Unexpected Reader tools/u },
      {
        method: "resources/list",
        result: { resources: [] },
        message: /Missing retained Reader/u,
      },
    ];

    await Promise.all(
      failures.map(({ method, result, message }) => {
        const request = fixtureRequests([], { results: { [method]: result } });

        return assert.rejects(observe(endpoint, identity, request), message);
      }),
    );
  });

  test(`${name} rejects readiness drift after checking tools and resources`, async () => {
    const methods: string[] = [];

    const request = fixtureRequests(methods, {
      readiness: [ready, { ...ready, sourceRevision: "d".repeat(40) }],
    });

    await assert.rejects(observe(endpoint, identity, request), /deployment changed/u);
    assert.equal(methods.filter((method) => method === "tools/call").length, 2);
  });

  test(`${name} rejects unsupported endpoint paths and URL suffixes before any request`, async () => {
    const methods: string[] = [];

    await Promise.all(
      ["/developer/mcp", "/focus/mcp/", "/mcp?preview=1", "/mcp#reader"].map((suffix) =>
        assert.rejects(
          observe(`https://reader.fixture.invalid${suffix}`, identity, fixtureRequests(methods)),
          { code: "ERR_ASSERTION" },
        ),
      ),
    );

    assert.deepEqual(methods, []);
  });
}

test("Git observations cannot qualify plugin packaging or attested rollback", async () => {
  const selectedEndpoint = "https://focus-mcp.stark-ai.de/mcp";
  const gitReady = { ...ready };
  Reflect.deleteProperty(gitReady, "serviceDigest");

  const observation = await observeGitDeployment(
    selectedEndpoint,
    gitExpected,
    fixtureRequests([], { endpoint: selectedEndpoint, readiness: [gitReady, gitReady] }),
  );

  assert.equal(observation.kind, "git-deployment-observation");
  assert.equal(Object.hasOwn(observation, "serviceDigest"), false);

  const qualified = await qualifyEndpoint(
    selectedEndpoint,
    expected,
    fixtureRequests([], { endpoint: selectedEndpoint }),
  );

  assert.deepEqual(validateQualificationRecord(qualified), { endpoint: selectedEndpoint });
  assert.throws(() => validateQualificationRecord(observation), /qualification evidence/u);
  assert.throws(
    () => validateQualificationRecord({ ...observation, serviceDigest: expected.serviceDigest }),
    /qualification evidence/u,
  );

  const directory = await mkdtemp(path.join(os.tmpdir(), "focus-git-observation-"));
  const file = path.join(directory, "observation.json");

  try {
    await writeFile(file, JSON.stringify(observation), { flag: "wx" });
    assert.throws(() => readAttestedReceipt(file, "deployment"), /Unexpected Focus receipt kind/u);
    assert.throws(() => readAttestedReceipt(file, "rollback"), /Unexpected Focus receipt kind/u);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the CLI rejects the former initialize-only live shortcut", () => {
  const command = new URL("../scripts/qualify-endpoint.mjs", import.meta.url);
  const result = spawnSync(process.execPath, [command.pathname, "--live"], { encoding: "utf-8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERR_PARSE_ARGS_UNKNOWN_OPTION/u);
});
