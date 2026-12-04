import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "./config.js";
import { createServer } from "./http.js";
const config = loadConfig();
fs.mkdirSync(path.dirname(config.database), { recursive: true, mode: 0o700 });
const { server, service } = createServer(config);
fs.chmodSync(config.database, 0o600);
service.prune();
const timer = setInterval(() => service.prune(), 3600000);
timer.unref();
server.listen(config.port, "127.0.0.1", () =>
  console.log(
    `Entitlement API listening on loopback port ${config.port}. Put the configured HTTPS reverse proxy in front.`,
  ),
);
function stop() {
  clearInterval(timer);
  server.close(() => {
    service.close();
    process.exit(0);
  });
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
