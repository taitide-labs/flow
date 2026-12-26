import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createFlowServer } from "../server/index.js";
import { buildFeedbackMarkdown, loadWorkspace, saveComments } from "../server/store.js";
import { buildPalette } from "../shared/tokens.js";
import { normalizeScreenMeta, resolveDeviceChrome, type FlowComment } from "../shared/types.js";
import { validateWorkspace } from "../shared/validate.js";
import { buildScreenSrcDoc, sanitizeScreenHtml } from "../src/runtime/iframeRuntime.js";

const tempDirs: string[] = [];

async function makeTempFlowDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "flow-test-"));
  tempDirs.push(dir);
  const flowDir = path.join(dir, ".flow");
  await fs.mkdir(path.join(flowDir, "screens"), { recursive: true });
  await fs.writeFile(
    path.join(flowDir, "project.json"),
    JSON.stringify({
      id: "demo",
      name: "Demo",
      summary: "Test",
      updatedAt: "2026-01-01T00:00:00.000Z",
      screens: [
        {
          id: "home",
          title: "Home",
          file: "screens/home.html",
          platform: "web",
          layout: "page",
          viewports: ["phone", "laptop"],
          defaultViewport: "laptop",
          shell: "shared",
          x: 0,
          y: 0,
        },
      ],
    }),
  );
  await fs.writeFile(
    path.join(flowDir, "tokens.json"),
    JSON.stringify({
      name: "Default",
      mode: "light",
      accent: "#2563EB",
      accentName: "钴蓝",
      neutralTint: "zinc",
      radius: "balanced",
      density: "comfortable",
      fontSans: "Inter",
      fontMono: "JetBrains Mono",
      palette: buildPalette("light", "#2563EB", "zinc"),
    }),
  );
  await fs.writeFile(
    path.join(flowDir, "model.json"),
    JSON.stringify({
      x: 0,
      y: 900,
      slices: [
        { id: "s1", order: 1, title: "Login", pattern: "state_change", screenIds: ["home"] },
      ],
      nodes: [
        {
          id: "cmd-login",
          sliceId: "s1",
          kind: "command",
          title: "Submit Login",
          summary: "Authenticate user",
          fields: [],
          gwt: [],
          domBindings: [{ screenId: "home", flowId: "login.submit", role: "trigger" }],
          terms: [],
        },
      ],
      edges: [],
      hotspots: [],
    }),
  );
  await fs.writeFile(path.join(flowDir, "comments.json"), "[]");
  await fs.writeFile(path.join(flowDir, "glossary.json"), "[]");
  await fs.writeFile(
    path.join(flowDir, "screens/home.html"),
    `<button data-flow-id="login.submit" data-flow-command="cmd-login">Login</button>`,
  );
  return flowDir;
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(dirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("platform and viewport normalization", () => {
  test("resolves chrome orthogonally from platform and viewport", () => {
    expect(resolveDeviceChrome("web", "laptop")).toBe("browser");
    expect(resolveDeviceChrome("web", "phone")).toBe("browser");
    expect(resolveDeviceChrome("desktop", "laptop")).toBe("desktop");
    expect(resolveDeviceChrome("mobile", "phone")).toBe("mobile");
    expect(resolveDeviceChrome("mobile", "tablet")).toBe("tablet");
    expect(resolveDeviceChrome("web", "wide", "none")).toBe("none");
  });

  test("defaults viewports per platform when omitted", () => {
    const mobile = normalizeScreenMeta({
      id: "m",
      title: "M",
      file: "screens/m.html",
      platform: "mobile",
    });
    expect(mobile.viewports).toEqual(["phone"]);
    expect(mobile.layout).toBe("app");

    const web = normalizeScreenMeta({
      id: "w",
      title: "W",
      file: "screens/w.html",
      platform: "web",
    });
    expect(web.viewports).toEqual(["phone", "tablet", "laptop", "wide"]);
    expect(web.layout).toBe("page");
  });
});

describe("iframe runtime isolation and Tailwind CDN injection", () => {
  test("strips full HTML document wrappers while keeping styles", () => {
    const cleaned = sanitizeScreenHtml(
      `<!DOCTYPE html><html><head><style>.a{color:red}</style></head><body><div class="a">Hi</div></body></html>`,
    );
    expect(cleaned).not.toContain("<!DOCTYPE");
    expect(cleaned).not.toContain("<html");
    expect(cleaned).toContain("<style>.a{color:red}</style>");
    expect(cleaned).toContain('<div class="a">Hi</div>');
  });

  test("injects Tailwind v4 browser CDN and bridge script in head before user html", () => {
    const screen = {
      ...normalizeScreenMeta({ id: "s1", title: "S1", file: "screens/s1.html", platform: "web" }),
      html: `<div class="p-4 bg-surface">Hello</div>`,
    };
    const tokens = {
      name: "Default",
      mode: "light" as const,
      accent: "#2563EB",
      accentName: "钴蓝",
      neutralTint: "zinc" as const,
      radius: "balanced" as const,
      density: "comfortable" as const,
      fontSans: "Inter",
      fontMono: "JetBrains Mono",
      palette: buildPalette("light", "#2563EB", "zinc"),
    };
    const doc = buildScreenSrcDoc(screen, tokens);
    expect(doc).toContain("https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4");
    expect(doc).toContain('type="text/tailwindcss"');
    expect(doc.indexOf("flow:contentHeight")).toBeLessThan(
      doc.indexOf('<div class="p-4 bg-surface">Hello</div>'),
    );
  });
});

describe("store, validation, and stateless HTTP API", () => {
  test("validates clean workspace and catches broken refs", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    expect(validateWorkspace(ws)).toEqual([]);

    await fs.writeFile(path.join(flowDir, "screens/home.html"), "<div>no binding</div>");
    const wsMissing = await loadWorkspace(flowDir);
    expect(
      wsMissing.issues?.some((i) => i.severity === "warning" && i.message.includes("login.submit")),
    ).toBe(true);
  });

  test("recovers gracefully when model.json has malformed JSON", async () => {
    const flowDir = await makeTempFlowDir();
    await fs.writeFile(path.join(flowDir, "model.json"), "{ invalid json");
    const ws = await loadWorkspace(flowDir);
    expect(ws.project.name).toBe("Demo");
    expect(ws.issues?.some((i) => i.severity === "error" && i.file === ".flow/model.json")).toBe(
      true,
    );
  });

  test("saveComments syncs feedback.md without touching model.json", async () => {
    const flowDir = await makeTempFlowDir();
    const beforeModel = await fs.readFile(path.join(flowDir, "model.json"), "utf8");
    const comment: FlowComment = {
      id: "cmt-1",
      targetType: "dom",
      screenId: "home",
      flowId: "login.submit",
      selector: '[data-flow-id="login.submit"]',
      elementTag: "button",
      category: "change",
      status: "open",
      messages: [
        {
          id: "m1",
          author: "human",
          authorName: "你",
          body: "Add loading state",
          createdAt: "2026-01-01T00:00:00Z",
        },
      ],
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };

    await saveComments([comment], flowDir);
    const fb = await fs.readFile(path.join(flowDir, "feedback.md"), "utf8");
    expect(fb).toContain("Add loading state");
    expect(fb).toContain("flow_id=login.submit");

    comment.status = "resolved";
    await saveComments([comment], flowDir);
    const fbResolved = await fs.readFile(path.join(flowDir, "feedback.md"), "utf8");
    expect(fbResolved).toContain("open=0");
    expect(await fs.readFile(path.join(flowDir, "model.json"), "utf8")).toBe(beforeModel);

    expect(
      buildFeedbackMarkdown({
        comments: [],
        screens: [],
        model: { x: 0, y: 0, slices: [], nodes: [], edges: [] },
      }),
    ).toContain("open=0");
  });

  test("HTTP server serves workspace and mutates only comments", async () => {
    const flowDir = await makeTempFlowDir();
    const server = createFlowServer({ flowDir });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const wsRes = await fetch(`${base}/api/workspace`);
      expect(wsRes.status).toBe(200);
      const ws = (await wsRes.json()) as { project: { name: string } };
      expect(ws.project.name).toBe("Demo");

      const postRes = await fetch(`${base}/api/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "cmt-http",
          targetType: "event_node",
          eventNodeId: "cmd-login",
          category: "decision",
          status: "open",
          messages: [
            {
              id: "m1",
              author: "human",
              authorName: "你",
              body: "Require MFA?",
              createdAt: "2026-01-01T00:00:00Z",
            },
          ],
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        }),
      });
      expect(postRes.status).toBe(201);

      const fbRes = await fetch(`${base}/api/feedback`);
      const fbData = (await fbRes.json()) as { markdown: string; openComments: number };
      expect(fbData.openComments).toBe(1);
      expect(fbData.markdown).toContain("Require MFA?");
    } finally {
      server.close();
    }
  });
});
