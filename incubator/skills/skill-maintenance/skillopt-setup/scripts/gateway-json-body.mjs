export const readJsonBody = async function readJsonBody(req, limitBytes, GatewayError) {
  const { promise, resolve, reject } = Promise.withResolvers();
  let body = "";
  let bytes = 0;
  let settled = false;

  const failOnce = (error) => {
    if (settled) {
      return;
    }

    settled = true;
    reject(error);
  };

  req.setEncoding("utf-8");
  req.on("data", (chunk) => {
    if (settled) {
      return;
    }

    bytes += Buffer.byteLength(chunk);

    if (bytes > limitBytes) {
      failOnce(new GatewayError(413, "Request body too large", "request_body_too_large"));
      req.resume();

      return;
    }

    body += chunk;
  });
  req.on("end", () => {
    if (settled) {
      return;
    }

    settled = true;
    let parsed;

    try {
      parsed = JSON.parse(body || "{}");
    } catch {
      reject(new GatewayError(400, "Request body must be valid JSON", "invalid_json"));

      return;
    }

    resolve(parsed);
  });
  req.on("aborted", () =>
    failOnce(new GatewayError(499, "Client disconnected", "client_disconnected")),
  );
  req.on("error", failOnce);

  return await promise;
};
