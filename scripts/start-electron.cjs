const { spawn } = require("node:child_process");
(async () => {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch("http://localhost:3000");
      if (r.ok) {
        const child = spawn(require("electron"), ["."], {
          stdio: "inherit",
          env: process.env,
        });
        child.on("exit", (code) => process.exit(code || 0));
        return;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  console.error("Vite did not start in time.");
  process.exit(1);
})();
