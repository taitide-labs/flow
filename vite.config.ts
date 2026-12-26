import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { loadWorkspace } from "./shared/loadWorkspace";

function flowDevWorkspacePlugin(): Plugin {
  return {
    name: "flow-dev-workspace",
    configureServer(server) {
      server.middlewares.use("/__flow_workspace.json", async (_req, res) => {
        try {
          const workspace = await loadWorkspace();
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(JSON.stringify(workspace));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), flowDevWorkspacePlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@shared": path.resolve(__dirname, "shared"),
    },
  },
  server: {
    port: 5173,
  },
});
