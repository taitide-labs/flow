import { spawn } from "bun";

const server = spawn(["bun", "--watch", "cli/flow.ts", "dev", "--no-open"], {
  stdout: "inherit",
  stderr: "inherit",
  env: { ...process.env },
});

const web = spawn(["bunx", "vite", "--port", "5173"], {
  stdout: "inherit",
  stderr: "inherit",
  env: { ...process.env },
});

const shutdown = () => {
  server.kill();
  web.kill();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await Promise.all([server.exited, web.exited]);
