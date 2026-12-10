import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcpRequest } from "../dist/http.js";

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  await handleMcpRequest(req, res);
}
