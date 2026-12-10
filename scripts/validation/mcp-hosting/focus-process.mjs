import { createServer } from "node:http";
import { once } from "node:events";
import focusHandler from "../../../api/focus/mcp.ts";

const server = createServer(async (request, response) => {
  try {
    await focusHandler(request, response);
  } catch (error) {
    response.writeHead(500);
    response.end(error.message);
  }
});

server.listen(0, "127.0.0.1");

await once(server, "listening");

process.send(server.address().port);
