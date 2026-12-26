import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { computeEventBoardLayout } from "../shared/eventLayout.js";
import { formatFeedbackMarkdown } from "../shared/feedback.js";
import { embedWorkspaceIntoTemplate, loadWorkspace } from "../shared/loadWorkspace.js";
import { routeEventModel } from "../shared/routeEdges.js";
import { buildPalette } from "../shared/tokens.js";
import {
  normalizeScreenMeta,
  resolveDeviceChrome,
  type EventModel,
  type ReviewComment,
} from "../shared/types.js";
import { validateWorkspace } from "../shared/validate.js";
import {
  buildWalkthroughSteps,
  collectForwardSubgraph,
  filterModelForPlatform,
} from "../src/canvas/eventLayout.js";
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
          id: "home-web",
          title: "Web Home",
          file: "screens/home-web.html",
          platform: "web",
          layout: "page",
          viewports: ["phone", "laptop"],
          defaultViewport: "laptop",
          shell: "shared",
          x: 0,
          y: 0,
        },
        {
          id: "home-app",
          title: "App Home",
          file: "screens/home-app.html",
          platform: "mobile",
          layout: "app",
          viewports: ["phone", "tablet"],
          defaultViewport: "phone",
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
        {
          id: "s-otp",
          order: 1,
          title: "OTP",
          pattern: "state_change",
          screenIds: ["home-web", "home-app"],
        },
        {
          id: "s-login",
          order: 2,
          title: "Login",
          pattern: "state_change",
          screenIds: ["home-web"],
        },
      ],
      nodes: [
        {
          id: "cmd-otp",
          sliceId: "s-otp",
          kind: "command",
          title: "Request OTP",
          summary: "Send OTP",
          fields: [],
          gwt: [],
          domBindings: [
            { screenId: "home-web", flowId: "otp.send", role: "trigger" },
            { screenId: "home-app", flowId: "app.otp", role: "trigger" },
          ],
          terms: [],
        },
        {
          id: "evt-otp",
          sliceId: "s-otp",
          kind: "event",
          title: "OTP Sent",
          summary: "OTP dispatched",
          fields: [],
          gwt: [],
          domBindings: [],
          terms: [],
        },
        {
          id: "cmd-login",
          sliceId: "s-login",
          kind: "command",
          title: "Submit Login",
          summary: "Authenticate user",
          fields: [],
          gwt: [],
          domBindings: [{ screenId: "home-web", flowId: "login.submit", role: "trigger" }],
          terms: [],
        },
        {
          id: "evt-logged-in",
          sliceId: "s-login",
          kind: "event",
          title: "User Logged In",
          summary: "Session created",
          fields: [],
          gwt: [],
          domBindings: [],
          terms: [],
        },
      ],
      edges: [
        { id: "e1", from: "cmd-otp", to: "evt-otp", kind: "emits" },
        { id: "e2", from: "evt-otp", to: "cmd-login", kind: "triggers" },
        { id: "e3", from: "cmd-login", to: "evt-logged-in", kind: "emits" },
      ],
      hotspots: [],
    }),
  );
  await fs.writeFile(path.join(flowDir, "glossary.json"), "[]");
  await fs.writeFile(
    path.join(flowDir, "screens/home-web.html"),
    `<button data-flow-id="otp.send" data-flow-command="cmd-otp">OTP</button><button data-flow-id="login.submit" data-flow-command="cmd-login">Login</button>`,
  );
  await fs.writeFile(
    path.join(flowDir, "screens/home-app.html"),
    `<button data-flow-id="app.otp" data-flow-command="cmd-otp">App OTP</button>`,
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

describe("causal subgraph and platform scoping", () => {
  test("walks forward only without pulling upstream commands", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    const sub = collectForwardSubgraph(ws.model, ["cmd-login"]);
    expect(sub.nodeIds.has("cmd-login")).toBe(true);
    expect(sub.nodeIds.has("evt-logged-in")).toBe(true);
    expect(sub.nodeIds.has("cmd-otp")).toBe(false);
    expect(sub.nodeIds.has("evt-otp")).toBe(false);
  });

  test("builds step-by-step walkthrough with exact node-scoped domWires", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    const steps = buildWalkthroughSteps(ws.model, "cmd-login");
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps[0].phase).toBe("ui_trigger");
    expect(steps[0].domWires).toEqual([
      {
        nodeId: "cmd-login",
        binding: { screenId: "home-web", flowId: "login.submit", role: "trigger" },
      },
    ]);
    expect(steps[1].phase).toBe("command");
    expect(steps[2].phase).toBe("event");
  });

  test("filters slices, nodes, edges, and bindings to active platform screens", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    const mobileModel: EventModel = filterModelForPlatform(ws.model, new Set(["home-app"]));
    expect(mobileModel.slices.map((s) => s.id)).toEqual(["s-otp"]);
    expect(mobileModel.nodes.map((n) => n.id)).toEqual(["cmd-otp", "evt-otp"]);
    expect(mobileModel.nodes[0].domBindings).toEqual([
      { screenId: "home-app", flowId: "app.otp", role: "trigger" },
    ]);
    expect(mobileModel.edges.map((e) => e.id)).toEqual(["e1"]);
  });

  test("pre-routes orthogonal obstacle-avoiding edges per platform with libavoid", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);

    expect(ws.routedEdgesByPlatform).toBeDefined();
    expect(Object.keys(ws.routedEdgesByPlatform ?? {}).toSorted()).toEqual(["mobile", "web"]);
    expect(Object.keys(ws.routedEdgesByPlatform?.web ?? {}).toSorted()).toEqual(["e1", "e2", "e3"]);
    expect(Object.keys(ws.routedEdgesByPlatform?.mobile ?? {})).toEqual(["e1"]);

    for (const pts of Object.values(ws.routedEdgesByPlatform?.web ?? {})) {
      expect(pts.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = Math.abs(pts[i + 1].x - pts[i].x);
        const dy = Math.abs(pts[i + 1].y - pts[i].y);
        expect(dx < 0.2 || dy < 0.2).toBe(true);
      }
    }
  });

  test("routes around intermediate obstacle cards without crossing their interiors", async () => {
    const model: EventModel = {
      x: 0,
      y: 0,
      slices: [{ id: "s1", order: 1, title: "Obstacle", pattern: "state_change", screenIds: [] }],
      nodes: [
        {
          id: "cmd-1",
          sliceId: "s1",
          kind: "command",
          title: "Cmd",
          summary: "",
          fields: [],
          gwt: [],
          domBindings: [],
          terms: [],
        },
        {
          id: "rm-mid",
          sliceId: "s1",
          kind: "read_model",
          title: "Middle Blocker",
          summary: "",
          fields: [],
          gwt: [],
          domBindings: [],
          terms: [],
        },
        {
          id: "evt-1",
          sliceId: "s1",
          kind: "event",
          title: "Evt",
          summary: "",
          fields: [],
          gwt: [],
          domBindings: [],
          terms: [],
        },
      ],
      edges: [{ id: "bypass", from: "cmd-1", to: "evt-1", kind: "emits" }],
      hotspots: [],
    };

    const routes = await routeEventModel(model);
    const pts = routes.bypass;
    expect(pts).toBeDefined();
    expect(pts.length).toBeGreaterThanOrEqual(4);

    const layout = computeEventBoardLayout(model);
    const blocker = layout.nodes["rm-mid"];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      const crossesInterior =
        maxX > blocker.x + 1 &&
        minX < blocker.x + blocker.width - 1 &&
        maxY > blocker.y + 1 &&
        minY < blocker.y + blocker.height - 1;
      expect(crossesInterior).toBe(false);
    }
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

describe("static template compilation, validation, and markdown export", () => {
  test("validates clean workspace and catches broken refs and invalid roles", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    expect(validateWorkspace(ws)).toEqual([]);

    ws.model.nodes[0].domBindings[0].role = "display" as "view";
    expect(
      validateWorkspace(ws).some(
        (i) => i.severity === "error" && i.message.includes("invalid role"),
      ),
    ).toBe(true);
  });

  test("normalizes omitted optional arrays in model and glossary", async () => {
    const flowDir = await makeTempFlowDir();
    await fs.writeFile(
      path.join(flowDir, "model.json"),
      JSON.stringify({
        slices: [{ id: "s1", order: 1, title: "Auto", pattern: "automation" }],
        nodes: [
          { id: "auto-1", sliceId: "s1", kind: "automation", title: "Sync", summary: "Sync state" },
        ],
        edges: [],
      }),
    );
    await fs.writeFile(
      path.join(flowDir, "glossary.json"),
      JSON.stringify([{ term: "Order", definition: "A purchase" }]),
    );
    const ws = await loadWorkspace(flowDir);
    expect(ws.issues).toEqual([]);
    expect(ws.model.nodes[0].fields).toEqual([]);
    expect(ws.model.nodes[0].gwt).toEqual([]);
    expect(ws.model.nodes[0].domBindings).toEqual([]);
    expect(ws.model.nodes[0].terms).toEqual([]);
    expect(ws.glossary[0].aliases).toEqual([]);
    expect(ws.glossary[0].linkedNodeIds).toEqual([]);
  });

  test("embeds workspace JSON safely into static HTML template", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    ws.screens[0].html = "<script>alert(1)</script>";
    const compiled = embedWorkspaceIntoTemplate("<html><head></head><body></body></html>", ws);
    expect(compiled).toContain('<script id="flow-workspace" type="application/json">');
    expect(compiled).toContain("<\\/script>");
    expect(compiled).not.toContain("<script>alert(1)</script>");
  });

  test("formats anchored markdown feedback from browser comments", async () => {
    const flowDir = await makeTempFlowDir();
    const ws = await loadWorkspace(flowDir);
    const comments: ReviewComment[] = [
      {
        id: "cmt-1",
        targetType: "dom",
        screenId: "home-web",
        flowId: "login.submit",
        selector: '[data-flow-id="login.submit"]',
        elementTag: "button",
        category: "change",
        body: "Add loading state",
        createdAt: "2026-01-01T00:00:00Z",
      },
    ];
    const md = formatFeedbackMarkdown(comments, ws);
    expect(md).toContain("- Add loading state");
    expect(md).toContain("file=.flow/screens/home-web.html");
    expect(md).toContain("flow_id=login.submit");
    expect(formatFeedbackMarkdown([], ws)).toBe("");
  });
});
