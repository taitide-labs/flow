#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  embedWorkspaceIntoTemplate,
  loadWorkspace,
  resolveFlowDir,
} from "../shared/loadWorkspace.js";
import { buildPalette } from "../shared/tokens.js";
import type { FlowProjectConfig } from "../shared/types.js";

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

function openFile(targetPath: string): void {
  const cmd =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", targetPath] : [targetPath];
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
    "glossary.json": "[]\n",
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

async function buildStaticHtml(
  flowDir: string,
  outFile: string,
): Promise<{ outFile: string; errorCount: number }> {
  const workspace = await loadWorkspace(flowDir);
  const errors = (workspace.issues ?? []).filter((i) => i.severity === "error");
  const templatePath = path.join(resolvePackageRoot(), "dist", "template.html");
  const templateHtml = await fs.readFile(templatePath, "utf8");
  const outputHtml = embedWorkspaceIntoTemplate(templateHtml, workspace);
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(outFile, outputHtml, "utf8");
  return { outFile, errorCount: errors.length };
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  const { positional, flags } = parseFlags(rest);
  const asJson = Boolean(flags.json);
  const flowDir = typeof flags.dir === "string" ? path.resolve(flags.dir) : resolveFlowDir();

  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(`flow — Agent-Native Visual Requirements & Event Modeling Compiler

Commands:
  flow init [--name "<name>"] [--force]   Scaffold a new .flow/ workspace
  flow validate [--json]                  Validate .flow/ schemas, refs, and DOM bindings
  flow build [--out <file>] [--open]      Compile .flow/ into a single static HTML canvas
  flow open [--out <file>]                Compile .flow/ and open the static canvas in browser
  flow skill path                         Print bundled SKILL.md path
  flow skill install [--dir <path>]       Install Flow Agent Skill into target directory`);
    return;
  }

  if (command === "init") {
    const name = typeof flags.name === "string" ? flags.name : path.basename(process.cwd());
    await initWorkspace(flowDir, name, Boolean(flags.force));
    console.log(`Initialized Flow workspace at ${flowDir}`);
    return;
  }

  if (command === "validate") {
    const workspace = await loadWorkspace(flowDir);
    const issues = workspace.issues ?? [];
    const errors = issues.filter((i) => i.severity === "error");
    if (asJson) {
      console.log(
        JSON.stringify(
          {
            ok: errors.length === 0,
            summary: {
              project: workspace.project.name,
              screens: workspace.screens.length,
              slices: workspace.model.slices.length,
              nodes: workspace.model.nodes.length,
              hotspots: workspace.model.hotspots?.length ?? 0,
              glossary: workspace.glossary.length,
            },
            issues,
          },
          null,
          2,
        ),
      );
    } else if (issues.length === 0) {
      console.log(
        `OK: ${workspace.project.name} (${workspace.screens.length} screens · ${workspace.model.slices.length} slices · ${workspace.model.nodes.length} nodes · ${workspace.model.hotspots?.length ?? 0} hotspots)`,
      );
    } else {
      for (const issue of issues) {
        console.log(`[${issue.severity.toUpperCase()}] ${issue.file}: ${issue.message}`);
      }
    }
    if (errors.length > 0) process.exit(1);
    return;
  }

  if (command === "build" || command === "open") {
    const outFile =
      typeof flags.out === "string" ? path.resolve(flags.out) : path.join(flowDir, "index.html");
    const { errorCount } = await buildStaticHtml(flowDir, outFile);
    console.log(`Built Flow canvas at ${outFile}`);
    if (errorCount > 0) {
      console.error(
        `Completed with ${errorCount} validation error(s). Run \`flow validate\` for details.`,
      );
      process.exitCode = 1;
    }
    if (command === "open" || flags.open) {
      openFile(outFile);
    }
    return;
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

  console.error(`Unknown command: ${command}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
