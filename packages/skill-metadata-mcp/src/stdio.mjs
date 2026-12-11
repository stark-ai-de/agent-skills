import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio, StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { registerTools, SERVER_INFO } from "./tools.mjs";

import { Readable } from "node:stream";
import { LIMITS } from "./core.mjs";

// Frame bytes before UTF-8 decoding or SDK parsing; a newline ends one request.
const framesInChunk = function* framesInChunk(chunk, buffer, state) {
  let offset = 0;

  while (offset < chunk.length) {
    const newline = chunk.indexOf(10, offset);
    const end = newline === -1 ? chunk.length : newline;
    const bytes = end - offset;

    if (state.length + bytes > LIMITS.requestBytes) {
      throw new Error("MCP input exceeds 128 KiB");
    }

    chunk.copy(buffer, state.length, offset, end);
    state.length += bytes;

    if (newline === -1) {
      break;
    }

    buffer[state.length] = 10;
    yield Buffer.from(buffer.subarray(0, state.length + 1));
    state.length = 0;
    offset = newline + 1;
  }
};

const boundedFrames = async function* boundedFrames(source) {
  const buffer = Buffer.alloc(LIMITS.requestBytes + 1);
  const state = { length: 0 };

  for await (const chunk of source) {
    yield* framesInChunk(chunk, buffer, state);
  }
};

const input = Readable.from(boundedFrames(process.stdin), { objectMode: false });

class BoundedStdioTransport extends StdioServerTransport {
  async close() {
    try {
      await super.close();
    } finally {
      process.stdin.destroy();
      input.destroy();
    }
  }
}

const transport = new BoundedStdioTransport(input);
let rejectedInput = false;

input.on("error", () => {
  rejectedInput = true;
  process.stderr.write("MCP input exceeds 128 KiB\n");
  process.exitCode = 1;
  process.stdin.destroy();
  void transport.close();
});

serveStdio(
  () => {
    const server = new McpServer(SERVER_INFO, { capabilities: { tools: {} } });
    registerTools(server);

    return server;
  },
  {
    transport,
    maxSubscriptions: 0,
    onerror: () => {
      if (!rejectedInput) {
        process.stderr.write("MCP transport error\n");
      }
    },
  },
);
