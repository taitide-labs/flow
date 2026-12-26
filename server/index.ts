import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FlowComment } from "../shared/types.js";
import { buildFeedbackMarkdown, loadWorkspace, resolveFlowDir, saveComments } from "./store.js";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    ...CORS_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

async function readBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

export interface StartServerOptions {
  port?: number;
  host?: string;
  flowDir?: string;
  distDir?: string;
}

export function resolvePackageDistDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../dist"),
    path.resolve(here, "../../dist"),
    path.resolve(process.cwd(), "dist"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.html"))) {
      return dir;
    }
  }
  return candidates[0];
}

export function createFlowServer(options: StartServerOptions = {}): http.Server {
  const flowDir = options.flowDir ?? resolveFlowDir();
  const distDir = options.distDir ?? resolvePackageDistDir();

  return http.createServer(async (req, res) => {
    try {
      const method = req.method ?? "GET";
      const url = new URL(req.url ?? "/", "http://127.0.0.1");

      if (method === "OPTIONS") {
        res.writeHead(204, CORS_HEADERS);
        res.end();
        return;
      }

      if (url.pathname === "/api/health" && method === "GET") {
        sendJson(res, 200, { ok: true, workspaceDir: flowDir });
        return;
      }

      if (url.pathname === "/api/workspace" && method === "GET") {
        const workspace = await loadWorkspace(flowDir);
        sendJson(res, 200, workspace);
        return;
      }

      if (
        (url.pathname === "/api/feedback" || url.pathname === "/api/context") &&
        method === "GET"
      ) {
        const workspace = await loadWorkspace(flowDir);
        const markdown = buildFeedbackMarkdown(workspace);
        sendJson(res, 200, {
          markdown,
          filePath: ".flow/feedback.md",
          openComments: workspace.comments.filter((c) => c.status === "open").length,
        });
        return;
      }

      if (url.pathname === "/api/comments" && method === "POST") {
        const comment = (await readBody(req)) as FlowComment;
        const workspace = await loadWorkspace(flowDir);
        const next = [comment, ...workspace.comments];
        await saveComments(next, flowDir);
        sendJson(res, 201, { comment, comments: next });
        return;
      }

      if (url.pathname === "/api/comments" && method === "PUT") {
        const body = (await readBody(req)) as { comments?: FlowComment[] };
        const next = Array.isArray(body.comments) ? body.comments : [];
        await saveComments(next, flowDir);
        sendJson(res, 200, { comments: next });
        return;
      }

      const commentMatch = /^\/api\/comments\/([^/]+)$/.exec(url.pathname);
      if (commentMatch) {
        const id = decodeURIComponent(commentMatch[1]);
        const workspace = await loadWorkspace(flowDir);

        if (method === "PATCH") {
          const patch = (await readBody(req)) as {
            reply?: { body: string; author?: "human" | "agent"; authorName?: string };
            status?: "open" | "resolved";
          };
          const now = new Date().toISOString();
          let updated: FlowComment | null = null;
          const next = workspace.comments.map((c) => {
            if (c.id !== id) return c;
            const messages = patch.reply
              ? [
                  ...c.messages,
                  {
                    id: `m-${Date.now()}`,
                    author: patch.reply.author ?? "human",
                    authorName: patch.reply.authorName ?? "你",
                    body: patch.reply.body,
                    createdAt: now,
                  },
                ]
              : c.messages;
            updated = {
              ...c,
              messages,
              status: patch.status ?? c.status,
              updatedAt: now,
            };
            return updated;
          });

          if (!updated) {
            sendJson(res, 404, { error: `Comment not found: ${id}` });
            return;
          }

          await saveComments(next, flowDir);
          sendJson(res, 200, { comment: updated, comments: next });
          return;
        }

        if (method === "DELETE") {
          const next = workspace.comments.filter((c) => c.id !== id);
          await saveComments(next, flowDir);
          sendJson(res, 200, { comments: next });
          return;
        }
      }

      if (fs.existsSync(distDir)) {
        const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
        const resolved = path.resolve(distDir, rel);
        const safePath =
          resolved.startsWith(distDir) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
            ? resolved
            : path.join(distDir, "index.html");

        if (fs.existsSync(safePath)) {
          const ext = path.extname(safePath).toLowerCase();
          const data = await fs.promises.readFile(safePath);
          res.writeHead(200, { "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream" });
          res.end(data);
          return;
        }
      }

      sendJson(res, 404, { error: "Not Found" });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });
}

export function startFlowServer(
  options: StartServerOptions = {},
): Promise<{ server: http.Server; url: string; port: number }> {
  const port = options.port ?? Number(process.env.FLOW_PORT || 4170);
  const host = options.host ?? "127.0.0.1";
  const server = createFlowServer(options);

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({ server, url: `http://${host}:${actualPort}`, port: actualPort });
    });
  });
}
