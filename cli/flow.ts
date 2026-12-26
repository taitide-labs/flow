#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startFlowServer } from "../server/index.js";
import { loadWorkspace, resolveFlowDir, saveComments } from "../server/store.js";
import { buildPalette } from "../shared/tokens.js";
import type { EventNode, FlowProjectConfig } from "../shared/types.js";

function parseFlags(args: string[]): {
  positional: string[];
  flags: Record<string, string | boolean>;
} {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        const key = arg.slice(2);
        const next = args[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.unref();
  } catch {}
}

function resolvePackageRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "..");
}

async function copyDir(src: string, dst: string): Promise<void> {
  await fs.mkdir(dst, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  await Promise.all(
    entries.map((entry) => {
      const srcPath = path.join(src, entry.name);
      const dstPath = path.join(dst, entry.name);
      return entry.isDirectory() ? copyDir(srcPath, dstPath) : fs.copyFile(srcPath, dstPath);
    }),
  );
}

async function initWorkspace(flowDir: string, name: string, force: boolean): Promise<void> {
  await fs.mkdir(path.join(flowDir, "screens"), { recursive: true });
  const now = new Date().toISOString();
  const id =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "flow-project";

  const files: Record<string, string> = {
    "project.json": `${JSON.stringify(
      {
        id,
        name,
        summary: `${name} visual requirements and Event Modeling workspace.`,
        updatedAt: now,
        screens: [
          {
            id: "home",
            title: "首页",
            route: "/",
            file: "screens/home.html",
            platform: "web",
            layout: "page",
            viewports: ["phone", "tablet", "laptop", "wide"],
            defaultViewport: "laptop",
            shell: "shared",
            x: 80,
            y: 0,
          },
        ],
      } satisfies FlowProjectConfig,
      null,
      2,
    )}\n`,
    "tokens.json": `${JSON.stringify(
      {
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
      },
      null,
      2,
    )}\n`,
    "model.json": `${JSON.stringify(
      {
        x: 80,
        y: 960,
        slices: [],
        nodes: [],
        edges: [],
        hotspots: [],
      },
      null,
      2,
    )}\n`,
    "comments.json": "[]\n",
    "glossary.json": "[]\n",
    "feedback.md": "<!-- flow:status=clean open=0 -->\n",
    "screens/home.html": `<div class="min-h-screen bg-bg text-ink p-8">
  <div class="max-w-3xl mx-auto flex flex-col gap-4">
    <h1 class="text-2xl font-semibold tracking-tight">${name}</h1>
    <p class="text-sm text-muted">Edit .flow/screens/home.html and .flow/model.json to start designing.</p>
  </div>
</div>\n`,
  };

  await Promise.all(
    Object.entries(files).map(async ([rel, content]) => {
      const target = path.join(flowDir, rel);
      if (!force) {
        try {
          await fs.access(target);
          return;
        } catch {}
      }
      await fs.writeFile(target, content, "utf8");
    }),
  );
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  const { positional, flags } = parseFlags(rest);
  const asJson = Boolean(flags.json);
  const flowDir = typeof flags.dir === "string" ? path.resolve(flags.dir) : resolveFlowDir();

  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(`flow — Agent-Native Visual Requirements & Event Modeling CLI

Commands:
  flow init [--name "<name>"] [--force]         Scaffold a new .flow/ workspace
  flow dev [--port 4170] [--no-open]            Start local canvas HTTP server
  flow validate [--json]                        Validate .flow/ schemas, refs, and DOM bindings
  flow status [--json]                          Summary of screens, slices, comments, glossary
  flow comments [--open] [--json]               List DOM & Event Model comments
  flow comment resolve <id> --reply "..."       Reply as Agent, resolve comment, sync feedback.md
  flow screen list [--json]                     List live HTML screens and viewports
  flow screen read <id>                         Print semantic HTML fragment for a screen
  flow screen write <id> <file.html>            Update a screen HTML fragment
  flow event list [--slice <id>] [--json]       List Event Modeling nodes
  flow glossary list [--json]                   List Ubiquitous Language terms
  flow context [--json]                         Emit token-efficient spec packet for AI agents
  flow skill path                               Print bundled SKILL.md path
  flow skill install [--dir <path>]             Install Flow Agent Skill into target directory`);
    return;
  }

  if (command === "init") {
    const name = typeof flags.name === "string" ? flags.name : path.basename(process.cwd());
    await initWorkspace(flowDir, name, Boolean(flags.force));
    console.log(`Initialized Flow workspace at ${flowDir}`);
    return;
  }

  if (command === "dev" || command === "serve") {
    const port =
      typeof flags.port === "string" ? Number(flags.port) : Number(process.env.FLOW_PORT || 4170);
    const host = typeof flags.host === "string" ? flags.host : "127.0.0.1";
    const { url } = await startFlowServer({ port, host, flowDir });
    console.log(`Flow canvas ready at ${url}`);
    console.log(`Workspace: ${flowDir}`);
    if (!flags["no-open"]) {
      openBrowser(url);
    }
    await new Promise(() => {});
  }

  if (command === "skill") {
    const sub = positional[0];
    const bundledSkillDir = path.join(resolvePackageRoot(), "skills", "flow");
    if (sub === "path") {
      console.log(path.join(bundledSkillDir, "SKILL.md"));
      return;
    }
    if (sub === "install") {
      const targetBase =
        typeof flags.dir === "string"
          ? path.resolve(flags.dir)
          : path.resolve(process.cwd(), ".agents", "skills", "flow");
      await copyDir(bundledSkillDir, targetBase);
      console.log(`Installed Flow skill to ${targetBase}`);
      return;
    }
    console.error("Usage: flow skill <path|install> [--dir <path>]");
    process.exit(1);
  }

  if (command === "validate") {
    const workspace = await loadWorkspace(flowDir);
    const issues = workspace.issues ?? [];
    const errors = issues.filter((i) => i.severity === "error");
    if (asJson) {
      console.log(JSON.stringify({ ok: errors.length === 0, issues }, null, 2));
    } else if (issues.length === 0) {
      console.log("OK: .flow/ workspace is valid.");
    } else {
      for (const issue of issues) {
        console.log(`[${issue.severity.toUpperCase()}] ${issue.file}: ${issue.message}`);
      }
    }
    if (errors.length > 0) process.exit(1);
    return;
  }

  if (command === "status") {
    const workspace = await loadWorkspace(flowDir);
    const openComments = workspace.comments.filter((c) => c.status === "open");
    const hotspots = workspace.model.hotspots?.length ?? 0;
    const summary = {
      project: workspace.project.name,
      screens: workspace.screens.map((s) => ({
        id: s.id,
        title: s.title,
        platform: s.platform,
        layout: s.layout,
        viewports: s.viewports,
        file: s.file,
      })),
      slices: workspace.model.slices.length,
      nodes: {
        commands: workspace.model.nodes.filter((n) => n.kind === "command").length,
        events: workspace.model.nodes.filter((n) => n.kind === "event").length,
        readModels: workspace.model.nodes.filter((n) => n.kind === "read_model").length,
        automations: workspace.model.nodes.filter((n) => n.kind === "automation").length,
      },
      hotspots,
      openComments: openComments.length,
      glossaryTerms: workspace.glossary.length,
      validationErrors: (workspace.issues ?? []).filter((i) => i.severity === "error").length,
    };
    if (asJson) {
      console.log(JSON.stringify(summary, null, 2));
      return;
    }
    console.log(`Flow Workspace: ${summary.project}`);
    console.log(
      `  Screens: ${summary.screens.map((s) => `${s.id} (${s.platform}:${s.viewports.join("/")})`).join(", ")}`,
    );
    console.log(
      `  Event Model: ${summary.slices} slices · ${summary.nodes.commands} commands · ${summary.nodes.events} events · ${summary.nodes.readModels} read models · ${summary.nodes.automations} automations · ${summary.hotspots} hotspots`,
    );
    console.log(
      `  Open Review Comments: ${summary.openComments} · Glossary: ${summary.glossaryTerms} terms`,
    );
    return;
  }

  if (command === "comments") {
    const workspace = await loadWorkspace(flowDir);
    const filtered = flags.open
      ? workspace.comments.filter((c) => c.status === "open")
      : workspace.comments;
    if (asJson) {
      console.log(JSON.stringify(filtered, null, 2));
      return;
    }
    for (const c of filtered) {
      const target =
        c.targetType === "dom"
          ? `${c.screenId} -> ${c.flowId ?? c.selector}`
          : c.targetType === "event_node"
            ? `event:${c.eventNodeId}`
            : c.targetType === "hotspot"
              ? `hotspot:${c.hotspotId}`
              : c.targetType;
      const latest = c.messages[c.messages.length - 1];
      console.log(`[${c.id}] (${c.status}/${c.category}) ${target}`);
      console.log(`  ${latest?.authorName ?? "Unknown"}: ${latest?.body ?? ""}`);
    }
    return;
  }

  if (command === "comment" && positional[0] === "resolve") {
    const id = positional[1];
    if (!id) {
      console.error('Usage: flow comment resolve <id> --reply "..."');
      process.exit(1);
    }
    const workspace = await loadWorkspace(flowDir);
    const target = workspace.comments.find((c) => c.id === id);
    if (!target) {
      console.error(`Comment not found: ${id}`);
      process.exit(1);
    }
    const reply = typeof flags.reply === "string" ? flags.reply : "Resolved by agent.";
    const now = new Date().toISOString();
    target.messages.push({
      id: `m-${Date.now()}`,
      author: "agent",
      authorName: typeof flags.author === "string" ? flags.author : "Agent",
      body: reply,
      createdAt: now,
    });
    target.status = "resolved";
    target.updatedAt = now;
    await saveComments(workspace.comments, flowDir);
    console.log(`Resolved ${id} and updated .flow/feedback.md.`);
    return;
  }

  if (command === "screen") {
    const sub = positional[0];
    const workspace = await loadWorkspace(flowDir);
    if (sub === "list") {
      const meta = workspace.screens.map(({ html: _html, ...restMeta }) => restMeta);
      if (asJson) {
        console.log(JSON.stringify(meta, null, 2));
      } else {
        for (const s of meta) {
          console.log(
            `${s.id.padEnd(20)} ${s.platform.padEnd(8)} ${s.viewports.join(",").padEnd(24)} ${s.file}  — ${s.title}`,
          );
        }
      }
      return;
    }
    if (sub === "read") {
      const screen = workspace.screens.find((s) => s.id === positional[1]);
      if (!screen) {
        console.error(`Screen not found: ${positional[1]}`);
        process.exit(1);
      }
      process.stdout.write(screen.html);
      return;
    }
    if (sub === "write") {
      const screen = workspace.screens.find((s) => s.id === positional[1]);
      const sourcePath = positional[2];
      if (!screen || !sourcePath) {
        console.error("Usage: flow screen write <id> <file.html>");
        process.exit(1);
      }
      const html = await fs.readFile(path.resolve(sourcePath), "utf8");
      await fs.writeFile(path.join(flowDir, screen.file), html, "utf8");
      console.log(`Updated .flow/${screen.file}`);
      return;
    }
  }

  if (command === "event" && positional[0] === "list") {
    const workspace = await loadWorkspace(flowDir);
    const nodes: EventNode[] =
      typeof flags.slice === "string"
        ? workspace.model.nodes.filter((n) => n.sliceId === flags.slice)
        : workspace.model.nodes;
    if (asJson) {
      console.log(JSON.stringify(nodes, null, 2));
      return;
    }
    for (const n of nodes) {
      const bindings = n.domBindings.map((b) => `${b.screenId}#${b.flowId}`).join(", ");
      console.log(
        `[${n.kind.padEnd(10)}] ${n.id.padEnd(22)} ${n.title}${bindings ? `  <-> ${bindings}` : ""}`,
      );
    }
    return;
  }

  if (command === "glossary" && positional[0] === "list") {
    const workspace = await loadWorkspace(flowDir);
    if (asJson) {
      console.log(JSON.stringify(workspace.glossary, null, 2));
      return;
    }
    for (const g of workspace.glossary) {
      console.log(`${g.term} (${g.context}): ${g.definition}`);
    }
    return;
  }

  if (command === "context") {
    const workspace = await loadWorkspace(flowDir);
    const openComments = workspace.comments.filter((c) => c.status === "open");
    if (asJson) {
      console.log(
        JSON.stringify(
          {
            project: workspace.project,
            tokens: workspace.tokens,
            model: workspace.model,
            openComments,
            glossary: workspace.glossary,
          },
          null,
          2,
        ),
      );
      return;
    }
    const lines: string[] = [
      `# Flow Spec: ${workspace.project.name}`,
      `${workspace.project.summary}`,
      "",
      `## Design Tokens (${workspace.tokens.name} · ${workspace.tokens.mode} · accent ${workspace.tokens.accent})`,
      "Write Tailwind CSS + semantic HTML fragments in `.flow/screens/*.html` using injected theme tokens (`bg-bg`, `bg-surface`, `border-border`, `text-ink`, `text-muted`, `bg-accent`) and `.fl-btn`, `.fl-badge`, `.fl-card`, `.fl-input`.",
      "Bind interactive triggers with `data-flow-id` + `data-flow-command` and projected views with `data-flow-view`.",
      "",
      `## Open Human Decisions (${openComments.length})`,
      ...openComments.map((c) => {
        const last = c.messages[c.messages.length - 1];
        const anchor = c.flowId ? `${c.screenId}#${c.flowId}` : (c.eventNodeId ?? c.screenId);
        return `- [${c.id}] (${c.category}) @ ${anchor}: ${last?.body ?? ""}`;
      }),
      "",
      "## Event Model Slices",
      ...workspace.model.slices.map((s) => {
        const sliceNodes = workspace.model.nodes.filter((n) => n.sliceId === s.id);
        const chain = sliceNodes.map((n) => `${n.kind}:${n.title}`).join(" -> ");
        return `${s.order}. **${s.title}** (${s.pattern}): ${chain}`;
      }),
      "",
      "## Ubiquitous Language",
      ...workspace.glossary.map((g) => `- **${g.term}**: ${g.definition}`),
    ];
    console.log(lines.join("\n"));
    return;
  }

  console.error(`Unknown command: ${command}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
