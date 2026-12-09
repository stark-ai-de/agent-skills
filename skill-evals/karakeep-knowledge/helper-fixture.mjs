import { createFixtureData } from "./helper-fixture-data.mjs";
import { createTestServer } from "./helper-server.mjs";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

export const fixture = async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "kk-helper-"));
  await fs.chmod(root, 0o700);

  const objects = new Map();
  const members = new Map();
  const writes = [];
  const requests = [];
  const faults = {};

  const lists = [
    { id: "list1", type: "manual", public: false },
    { id: "list2", type: "manual", public: false },
  ];

  const state = { objects, members, writes, requests, faults, lists, loseCreate: false, next: 0 };
  const server = createTestServer(state);

  await promisify(server.listen).call(server, 0, "127.0.0.1");
  t.after(async () => {
    await promisify(server.close).call(server);
    await fs.rm(root, { recursive: true, force: true });
  });

  return createFixtureData(root, server, state);
};
