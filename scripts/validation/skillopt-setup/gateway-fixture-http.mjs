import http from "node:http";

const serialize = (payload) => {
  if (payload === null) {
    return null;
  }

  return Object(payload) !== payload &&
    Object.prototype.toString.call(payload) === "[object String]"
    ? payload
    : JSON.stringify(payload);
};

const requestHeaders = (headers, body) => {
  const values = { ...headers };

  if (body) {
    values["content-type"] = "application/json";
    values["content-length"] = Buffer.byteLength(body);
  }

  return values;
};

const parseBody = (text) => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
};

const readResponse = (res, resolve) => {
  let text = "";
  res.setEncoding("utf-8");

  res.on("data", (chunk) => {
    text += chunk;
  });

  res.on("end", () => {
    resolve({ status: res.statusCode, body: parseBody(text) });
  });
};

export const requestJson = (port, method, requestPath, { payload = null, headers = {} } = {}) => {
  const { promise, resolve, reject } = Promise.withResolvers();
  const body = serialize(payload);

  const req = http.request(
    {
      host: "127.0.0.1",
      port,
      method,
      path: requestPath,
      headers: requestHeaders(headers, body),
      timeout: 5000,
    },
    (res) => readResponse(res, resolve),
  );

  req.on("timeout", () => {
    req.destroy(new Error(`${method} ${requestPath} timed out`));
  });

  req.on("error", reject);

  if (body) {
    req.write(body);
  }

  req.end();

  return promise;
};

export const validateGatewayOverrides = async (port, authHeaders, fail) => {
  const deniedWorkspace = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      metadata: { codex: { workspace: "shared" } },
      messages: [{ role: "user", content: "hello" }],
    },
    headers: authHeaders,
  });

  if (deniedWorkspace.status !== 400) {
    fail(`gateway smoke workspace override expected 400, got ${deniedWorkspace.status}`);
  }

  const deniedProfile = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      metadata: { codex: { profile: "host-profile" } },
      messages: [{ role: "user", content: "hello" }],
    },
    headers: authHeaders,
  });

  if (
    deniedProfile.status !== 400 ||
    deniedProfile.body?.error?.code !== "unsupported_metadata"
  ) {
    fail(
      `gateway smoke profile override expected unsupported_metadata, got ${JSON.stringify(deniedProfile)}`,
    );
  }

  const allowedWorkspace = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex-shared",
      metadata: { codex: { workspace: "shared" } },
      messages: [{ role: "user", content: "hello" }],
    },
    headers: authHeaders,
  });

  if (allowedWorkspace.status !== 200) {
    fail(`gateway smoke allowlisted workspace expected 200, got ${allowedWorkspace.status}`);
  }
};

export const startAbortProbe = (port, authHeaders) => {
  const abortBody = JSON.stringify({
    model: "codex",
    messages: [{ role: "user", content: "SPAWN_CHILD_IGNORE_SIGTERM CLIENT_ABORT" }],
  });

  const abortRequest = http.request(
    {
      host: "127.0.0.1",
      port,
      method: "POST",
      path: "/v1/chat/completions",
      headers: {
        ...authHeaders,
        "content-type": "application/json",
        "content-length": Buffer.byteLength(abortBody),
      },
    },
    (response) => response.resume(),
  );

  abortRequest.on("error", () => {
    // The request is deliberately aborted below.
  });
  abortRequest.write(abortBody);
  abortRequest.end();

  return abortRequest;
};

export const validateGatewayRequestLimits = async (port, authHeaders, fail) => {
  const invalidCwd = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: {
      model: "codex",
      metadata: { codex: { cwd_subdir: "missing" } },
      messages: [{ role: "user", content: "hello" }],
    },
    headers: authHeaders,
  });

  if (invalidCwd.status !== 400) {
    fail(`gateway smoke cwd_subdir expected 400, got ${invalidCwd.status}`);
  }

  const tooLarge = await requestJson(port, "POST", "/v1/chat/completions", {
    payload: JSON.stringify({
      model: "codex",
      messages: [{ role: "user", content: "x".repeat(512) }],
    }),
    headers: authHeaders,
  });

  if (tooLarge.status !== 413) {
    fail(`gateway smoke body limit expected 413, got ${tooLarge.status}`);
  }
};
