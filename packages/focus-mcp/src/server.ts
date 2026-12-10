import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcpRequest, readiness } from "./http.js";

const port = Number(process.env.PORT ?? 3000);

const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
  if (req.method === "GET" && req.url === "/readyz") {
    try {
      const body = JSON.stringify(await readiness());
      res.writeHead(200, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
      });
      res.end(body);
    } catch {
      res.writeHead(503).end();
    }

    return;
  }

  if (req.url !== "/mcp") {
    res.writeHead(404).end();

    return;
  }

  await handleMcpRequest(req, res);
};

export const httpServer = createServer((req, res) => {
  void handleRequest(req, res).catch(() => {
    res.destroy();
  });
});

if (
  process.argv[1] !== undefined &&
  process.argv[1] !== "" &&
  new URL(import.meta.url).pathname.endsWith(process.argv[1].replaceAll("\\", "/"))
) {
  httpServer.listen(port, "0.0.0.0");
}
