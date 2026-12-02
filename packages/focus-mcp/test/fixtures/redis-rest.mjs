import { execFile, fork, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { setInterval } from "node:timers/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
const token = "ephemeral-synthetic-token";

const track = (child, cleanup) => {
  const exit = once(child, "exit");
  cleanup.push(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
    }

    await exit;
  });

  return child;
};

const startRedis = async (dir, cleanup) => {
  const family = ["valkey", "redis"].find(
    (name) =>
      spawnSync(`${name}-server`, ["--version"]).status === 0 &&
      spawnSync(`${name}-cli`, ["--version"]).status === 0,
  );

  if (!family) {
    throw new Error("Budget tests require redis-server and redis-cli, or Valkey equivalents.");
  }

  const socket = path.join(dir, "redis.sock");

  const redis = async (...command) => {
    const { stdout } = await exec(`${family}-cli`, [
      "-s",
      socket,
      "-e",
      "--json",
      ...command.map(String),
    ]);

    return JSON.parse(stdout);
  };

  track(
    spawn(
      `${family}-server`,
      [
        "--port",
        "0",
        "--unixsocket",
        socket,
        "--unixsocketperm",
        "700",
        "--save",
        "",
        "--appendonly",
        "no",
        "--dir",
        dir,
      ],
      { stdio: "ignore" },
    ),
    cleanup,
  );

  for await (const _ of setInterval(20, undefined, { signal: AbortSignal.timeout(5000) })) {
    const pong = await redis("PING").catch(() => null);

    if (pong === "PONG") {
      return redis;
    }
  }

  throw new Error("Redis did not become ready.");
};

const certificate = async (dir) => {
  const cert = path.join(dir, "cert.pem");
  const key = path.join(dir, "key.pem");
  await exec("openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=127.0.0.1",
    "-addext",
    "subjectAltName=IP:127.0.0.1",
    "-out",
    cert,
    "-keyout",
    key,
  ]);

  return { cert, tls: { cert: await readFile(cert), key: await readFile(key) } };
};

// The TLS adapter authenticates, then passes the command unchanged to the real disposable store.
const startGateway = async (tls, execute, cleanup) => {
  const gateway = createServer(tls, async (req, res) => {
    if (
      req.headers.authorization !== `Bearer ${token}` ||
      req.method !== "POST" ||
      req.url !== "/"
    ) {
      res.writeHead(401).end();

      return;
    }

    const chunks = [];

    for await (const chunk of req) {
      chunks.push(chunk);
    }

    try {
      const command = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
      const result = await execute(command);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ result }));
    } catch {
      res.writeHead(503).end();
    }
  });

  gateway.listen(0, "127.0.0.1");
  await once(gateway, "listening");
  cleanup.push(async () => {
    const closed = once(gateway, "close");
    gateway.close();
    gateway.closeAllConnections();
    await closed;
  });

  return `https://127.0.0.1:${gateway.address().port}`;
};

const startInstance = async (environment, cleanup) => {
  const child = track(
    fork(new URL("reader-instance.mjs", import.meta.url), [], {
      execArgv: [],
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      env: environment,
    }),
    cleanup,
  );

  const [port] = await once(child, "message", { signal: AbortSignal.timeout(10_000) });

  return `http://127.0.0.1:${port}`;
};

export const startBudgetFixture = async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "focus-budget-"));
  const cleanup = [];
  t.after(async () => {
    await Promise.all(cleanup.map((close) => close()));
    await rm(dir, { recursive: true, force: true });
  });
  const redis = await startRedis(dir, cleanup);
  const { cert, tls } = await certificate(dir);
  const commands = [];
  let available = true;

  const endpoint = await startGateway(
    tls,
    (command) => {
      commands.push(command);

      if (!available) {
        throw new Error("Synthetic outage");
      }

      return redis(...command);
    },
    cleanup,
  );

  const environment = {
    NODE_ENV: "production",
    FOCUS_UI_DOMAIN: "https://reader.example",
    ALLOWED_HOSTS: "127.0.0.1",
    UPSTASH_REDIS_REST_URL: endpoint,
    UPSTASH_REDIS_REST_TOKEN: token,
    NODE_EXTRA_CA_CERTS: cert,
    FOCUS_RATE_LIMIT_NAMESPACE: "synthetic",
    RATE_LIMIT_PER_MINUTE: "2",
  };

  return {
    redis,
    commands,
    startReader: (overrides = {}) => startInstance({ ...environment, ...overrides }, cleanup),
    setAvailable(value) {
      available = value;
    },
  };
};
