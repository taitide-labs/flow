import fs from "node:fs/promises";
import path from "node:path";
import { buildPalette } from "../shared/tokens.js";
import {
  normalizeScreenMeta,
  type DesignTokens,
  type EventModel,
  type FlowComment,
  type FlowProjectConfig,
  type FlowScreen,
  type FlowWorkspace,
  type GlossaryTerm,
  type RawFlowScreenMeta,
  type ValidationIssue,
} from "../shared/types.js";
import { validateWorkspace } from "../shared/validate.js";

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

async function writeJson(flowDir: string, rel: string, data: unknown): Promise<void> {
  const full = path.join(flowDir, rel);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

interface RawProjectConfig {
  id?: string;
  name?: string;
  summary?: string;
  updatedAt?: string;
  designSystemPosition?: { x: number; y: number };
  screens?: RawFlowScreenMeta[];
}

export async function loadWorkspace(flowDir = resolveFlowDir()): Promise<FlowWorkspace> {
  const issues: ValidationIssue[] = [];

  const [rawProject, tokens, model, comments, glossary] = await Promise.all([
    readJsonSafe<RawProjectConfig>(flowDir, "project.json", { screens: [] }, issues),
    readJsonSafe<DesignTokens>(flowDir, "tokens.json", defaultTokens(), issues),
    readJsonSafe<EventModel>(
      flowDir,
      "model.json",
      { x: 80, y: 980, slices: [], nodes: [], edges: [] },
      issues,
    ),
    readJsonSafe<FlowComment[]>(flowDir, "comments.json", [], issues),
    readJsonSafe<GlossaryTerm[]>(flowDir, "glossary.json", [], issues),
  ]);

  const normalizedScreensMeta = (rawProject.screens ?? []).map(normalizeScreenMeta);

  const project: FlowProjectConfig = {
    id: rawProject.id ?? "flow-project",
    name: rawProject.name ?? "Flow Workspace",
    summary: rawProject.summary ?? "",
    updatedAt: rawProject.updatedAt ?? new Date().toISOString(),
    designSystemPosition: rawProject.designSystemPosition,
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
    comments,
    glossary,
  };

  workspace.issues = [...issues, ...validateWorkspace(workspace)];
  return workspace;
}

function sanitizeInline(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function buildFeedbackMarkdown(
  workspace: Pick<FlowWorkspace, "comments" | "screens" | "model">,
): string {
  const openComments = workspace.comments.filter((c) => c.status === "open");
  const screenById = Object.fromEntries(workspace.screens.map((s) => [s.id, s]));
  const hotspotById = Object.fromEntries((workspace.model.hotspots ?? []).map((h) => [h.id, h]));

  if (openComments.length === 0) {
    return "<!-- flow:status=clean open=0 -->\n";
  }

  const lines = openComments.map((c) => {
    const latest = c.messages[c.messages.length - 1];
    const body = sanitizeInline(latest?.body ?? "");
    const meta: string[] = [`id=${c.id}`, `kind=${c.category}`, `target=${c.targetType}`];

    if (c.targetType === "dom") {
      const screen = c.screenId ? screenById[c.screenId] : undefined;
      if (screen) meta.push(`file=.flow/${screen.file}`);
      else if (c.screenId) meta.push(`screen=${c.screenId}`);
      if (c.flowId) meta.push(`flow_id=${c.flowId}`);
      if (c.selector) meta.push(`selector=${c.selector}`);
      if (c.elementTag) meta.push(`tag=${c.elementTag}`);
    } else if (c.targetType === "hotspot") {
      meta.push("file=.flow/model.json");
      if (c.hotspotId) meta.push(`hotspot=${c.hotspotId}`);
      const hs = c.hotspotId ? hotspotById[c.hotspotId] : undefined;
      if (hs?.targetNodeId) meta.push(`node=${hs.targetNodeId}`);
    } else if (c.targetType === "event_node") {
      meta.push("file=.flow/model.json");
      if (c.eventNodeId) meta.push(`node=${c.eventNodeId}`);
    } else if (c.targetType === "design_system") {
      meta.push("file=.flow/tokens.json");
    }

    return `- ${body} <!-- flow:${meta.join(" ")} -->`;
  });

  return `${lines.join("\n")}\n`;
}

export async function saveComments(
  comments: FlowComment[],
  flowDir = resolveFlowDir(),
): Promise<FlowComment[]> {
  await writeJson(flowDir, "comments.json", comments);
  const workspace = await loadWorkspace(flowDir);
  const feedbackMd = buildFeedbackMarkdown({
    comments,
    screens: workspace.screens,
    model: workspace.model,
  });
  await fs.writeFile(path.join(flowDir, "feedback.md"), feedbackMd, "utf8");
  return comments;
}
