import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { optionalProducts } from "../lib/optional-release-products.mjs";
import {
  buildOptionalSubject,
  mergeOptionalSubjects,
} from "../release/optional-plugin-subjects.mjs";
import { applyOpenAiReleasePlan } from "../release/reconcile-openai-plugin-issue.mjs";

const descriptor = {
  name: "stark-ai-fixture",
  version: "1.0.0",
  displayName: "Fixture Plugin",
  review: { demo_recording_url: "https://example.com/demo" },
};

const name = "fixture-plugin.zip";
const endpoint = "https://example.com/mcp";

const register = (directory) => {
  const descriptorPath = path.join(directory, "fixture-descriptor.json");

  fs.writeFileSync(descriptorPath, JSON.stringify(descriptor));

  optionalProducts.fixture = {
    readSource: () => JSON.parse(fs.readFileSync(descriptorPath, "utf-8")),
    archive: name,
    endpoint,
    inputs: () => [],
    entries: (url) => [
      { path: ".codex-plugin/plugin.json", data: Buffer.from(JSON.stringify(descriptor)) },
      {
        path: ".mcp.json",
        data: Buffer.from(JSON.stringify({ mcpServers: { fixture: { url } } })),
      },
    ],
  };
};

const assertMismatchedVersion = async (directory) => {
  const product = optionalProducts.fixture;
  const { entries } = product;

  try {
    product.entries = () => [
      {
        path: ".codex-plugin/plugin.json",
        data: Buffer.from(JSON.stringify({ ...descriptor, version: "1.0.1" })),
      },
    ];
    await assert.rejects(
      buildOptionalSubject({ directory, product: "fixture", baselines: "{}" }),
      /archive identity/u,
    );
    assert.equal(fs.existsSync(path.join(directory, "fixture.json")), false);
  } finally {
    product.entries = entries;
  }
};

export const assertRegisteredPlugin = async ({ directory, doc, errors }) => {
  const file = path.join(directory, "release-subject.json");

  register(directory);

  try {
    await assertMismatchedVersion(directory);
    await buildOptionalSubject({ directory, product: "fixture", baselines: "{}" });
    // The builder stores the receipt under the product key after reading the descriptor.
    fs.writeFileSync(file, JSON.stringify(doc));
    mergeOptionalSubjects({ directory, candidates: '["fixture"]' });
    const subject = JSON.parse(fs.readFileSync(file));
    assert.deepEqual(errors(subject), []);
    const { sha256 } = subject.subjects.fixture;

    const context = {
      repository: "example/plugins",
      tag: "v0.32.0",
      releaseSha: doc.sourceRevision.commit,
      profileId: "fixture",
      subject,
      listing: { plugin: descriptor, publisher: { legalName: "Example Publisher" } },
      release: {
        assets: [
          {
            name,
            digest: `sha256:${sha256}`,
            browser_download_url: `https://github.com/example/plugins/releases/download/v0.32.0/${name}`,
          },
        ],
      },
    };

    const plan = applyOpenAiReleasePlan(context, {
      jsonRequest: (args) => (args.includes("POST") ? { number: 1, state: "open" } : []),
    });

    assert.equal(plan.status, "created");
    assert.ok(plan.body.includes(sha256));
    assert.ok(plan.body.includes(name));
  } finally {
    Reflect.deleteProperty(optionalProducts, "fixture");
  }
};
