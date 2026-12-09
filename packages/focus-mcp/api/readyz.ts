import type { IncomingMessage, ServerResponse } from "node:http";
import { readiness } from "../dist/http.js";

export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.stringify(await readiness());
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "content-length": Buffer.byteLength(body),
      "cache-control": "no-store",
    });
    res.end(body);
  } catch {
    const body = JSON.stringify({ ready: false });
    res.writeHead(503, {
      "content-type": "application/json; charset=utf-8",
      "content-length": Buffer.byteLength(body),
      "cache-control": "no-store",
    });
    res.end(body);
  }
}
