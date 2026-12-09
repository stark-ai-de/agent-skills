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
