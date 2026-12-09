import { httpServer } from "../../dist/server.js";

httpServer.listen(0, "127.0.0.1", () => process.send(httpServer.address().port));
