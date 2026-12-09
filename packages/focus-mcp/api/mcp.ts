import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcpRequest } from "../dist/http.js";

export default function handler(
  req: IncomingMessage,
  res: ServerResponse,
): ReturnType<typeof handleMcpRequest> {
  return handleMcpRequest(req, res);
}
