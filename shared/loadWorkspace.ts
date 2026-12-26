import fs from "node:fs/promises";
import path from "node:path";
import { buildPalette } from "./tokens.js";
import {
  normalizeScreenMeta,
  type DesignTokens,
  type EventModel,
  type FlowProjectConfig,
  type FlowScreen,
  type FlowScreenInput,
  type FlowWorkspace,
  type GlossaryTerm,
  type ValidationIssue,
} from "./types.js";
import { validateWorkspace } from "./validate.js";

export function resolveFlowDir(cwd = process.cwd()): string {
  return process.env.FLOW_DIR ? path.resolve(process.env.FLOW_DIR) : path.resolve(cwd, ".flow");
}

function defaultTokens(): DesignTokens {
  return {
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
  };
}

async function readJsonSafe<T>(
  flowDir: string,
  rel: string,
  fallback: T,
  issues: ValidationIssue[],
): Promise<T> {
  try {
    const content = await fs.readFile(path.join(flowDir, rel), "utf8");
    return JSON.parse(content) as T;
  } catch (err) {
    issues.push({
      severity: "error",
      file: `.flow/${rel}`,
      message: err instanceof Error ? err.message : String(err),
    });
    return fallback;
  }
}

interface RawProjectConfig {
  id?: string;
  name?: string;
  summary?: string;
  updatedAt?: string;
  screens?: FlowScreenInput[];
}

export async function loadWorkspace(flowDir = resolveFlowDir()): Promise<FlowWorkspace> {
  const issues: ValidationIssue[] = [];

  const [rawProject, tokens, model, glossary] = await Promise.all([
    readJsonSafe<RawProjectConfig>(flowDir, "project.json", { screens: [] }, issues),
    readJsonSafe<DesignTokens>(flowDir, "tokens.json", defaultTokens(), issues),
    readJsonSafe<EventModel>(
      flowDir,
      "model.json",
      { x: 80, y: 980, slices: [], nodes: [], edges: [] },
      issues,
    ),
    readJsonSafe<GlossaryTerm[]>(flowDir, "glossary.json", [], issues),
  ]);

  const normalizedScreensMeta = (rawProject.screens ?? []).map(normalizeScreenMeta);

  const project: FlowProjectConfig = {
    id: rawProject.id ?? "flow-project",
    name: rawProject.name ?? "Flow Workspace",
    summary: rawProject.summary ?? "",
    updatedAt: rawProject.updatedAt ?? new Date().toISOString(),
    screens: normalizedScreensMeta,
  };

  const screens: FlowScreen[] = await Promise.all(
    normalizedScreensMeta.map(async (meta): Promise<FlowScreen> => {
      try {
        const html = await fs.readFile(path.join(flowDir, meta.file), "utf8");
        return Object.assign({}, meta, { html });
      } catch {
        issues.push({
          severity: "error",
          file: `.flow/${meta.file}`,
          message: `Missing screen HTML file: ${meta.file}`,
        });
        return Object.assign({}, meta, {
          html: `<div class="p-8 text-muted">Missing ${meta.file}</div>`,
        });
      }
    }),
  );

  const workspace: FlowWorkspace = {
    project,
    tokens,
    screens,
    model,
    glossary,
  };

  workspace.issues = [...issues, ...validateWorkspace(workspace)];
  return workspace;
}

export function embedWorkspaceIntoTemplate(templateHtml: string, workspace: FlowWorkspace): string {
  const safeJson = JSON.stringify(workspace).replace(/<\/script>/gi, "<\\/script>");
  const dataTag = `<script id="flow-workspace" type="application/json">${safeJson}</script>`;
  return templateHtml.replace("</head>", `  ${dataTag}\n  </head>`);
}
