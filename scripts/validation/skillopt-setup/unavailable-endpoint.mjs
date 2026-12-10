import { once } from "node:events";
import net from "node:net";

// Keep the ephemeral port owned for the duration of the probe and fail at the transport layer.
export const withUnavailableEndpoint = async (probe) => {
  let connections = 0;

  const server = net.createServer((socket) => {
    connections += 1;
    socket.resetAndDestroy();
  });

  server.listen(0, "127.0.0.1");

  try {
    await once(server, "listening");
    await probe(`http://127.0.0.1:${server.address().port}/v1`);

    if (connections < 2) {
      throw new Error(
        "strict readiness did not reach the unavailable endpoint for both provider roles",
      );
    }
  } finally {
    if (server.listening) {
      const closed = once(server, "close");
      server.close();
      await closed;
    }
  }
};
