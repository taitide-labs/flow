import fs from "node:fs";
import path from "node:path";
import type { ServerWebSocket } from "bun";
import type { FlowWorkspace } from "../shared/types";
import { buildFeedbackMarkdown, FLOW_DIR, loadWorkspace, saveWorkspace } from "./store";

const PORT = Number(process.env.FLOW_PORT || 4170);
const clients = new Set<ServerWebSocket<unknown>>();

let ignoreFsUntil = 0;
let fsDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function broadcast(payload: unknown) {
  const msg = JSON.stringify(payload);
  for (const ws of clients) {
    try {
      ws.send(msg);
    } catch {
      clients.delete(ws);
    }
  }
}

function startWatcher() {
  const onFsChange = () => {
    if (Date.now() < ignoreFsUntil) return;
    if (fsDebounceTimer) clearTimeout(fsDebounceTimer);
    fsDebounceTimer = setTimeout(async () => {
      try {
        const workspace = await loadWorkspace();
        broadcast({ type: "workspace:updated", source: "fs", workspace });
      } catch (err) {
        console.error("[flow-server] reload error:", err);
      }
    }, 90);
  };

  try {
    fs.watch(FLOW_DIR, { recursive: true }, onFsChange);
    console.log(`[flow-server] watching ${FLOW_DIR}`);
  } catch (err) {
    console.warn("[flow-server] recursive fs.watch unavailable, falling back:", err);
    fs.watch(FLOW_DIR, onFsChange);
    const screensDir = path.join(FLOW_DIR, "screens");
    if (fs.existsSync(screensDir)) {
      fs.watch(screensDir, onFsChange);
    }
  }
}

startWatcher();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const server = Bun.serve({
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === "/ws") {
      if (srv.upgrade(req)) return undefined;
      return new Response("WebSocket upgrade failed", { status: 400 });
    }

    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, workspaceDir: FLOW_DIR, clients: clients.size }, { headers: corsHeaders });
    }

    if (url.pathname === "/api/workspace" && req.method === "GET") {
      try {
        const workspace = await loadWorkspace();
        return Response.json(workspace, { headers: corsHeaders });
      } catch (err) {
        return Response.json({ error: String(err) }, { status: 500, headers: corsHeaders });
      }
    }

    if (url.pathname === "/api/workspace" && req.method === "PUT") {
      try {
        const body = (await req.json()) as FlowWorkspace;
        ignoreFsUntil = Date.now() + 400;
        await saveWorkspace(body);
        broadcast({ type: "workspace:updated", source: "client", workspace: body });
        return Response.json({ ok: true }, { headers: corsHeaders });
      } catch (err) {
        return Response.json({ error: String(err) }, { status: 500, headers: corsHeaders });
      }
    }

    if ((url.pathname === "/api/feedback" || url.pathname === "/api/context") && req.method === "GET") {
      try {
        const workspace = await loadWorkspace();
        const markdown = buildFeedbackMarkdown(workspace);
        return Response.json(
          {
            markdown,
            filePath: ".flow/feedback.md",
            openComments: workspace.comments.filter((c) => c.status === "open").length,
          },
          { headers: corsHeaders },
        );
      } catch (err) {
        return Response.json({ error: String(err) }, { status: 500, headers: corsHeaders });
      }
    }

    // Production static serving fallback if dist/ exists
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      const target = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const filePath = path.join(distDir, target);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return new Response(Bun.file(filePath));
      }
      return new Response(Bun.file(path.join(distDir, "index.html")));
    }

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  },
  websocket: {
    open(ws) {
      clients.add(ws);
    },
    close(ws) {
      clients.delete(ws);
    },
    message() {
      // One-way live workspace push from server to connected canvas clients
    },
  },
});

console.log(`[flow-server] listening on http://127.0.0.1:${server.port}`);
