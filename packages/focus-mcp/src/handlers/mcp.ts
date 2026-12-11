import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcpRequest } from "../http.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleMcpRequest(req, res);
}
