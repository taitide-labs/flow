import fs from "node:fs/promises";
import path from "node:path";
import { routeWorkspaceEdges } from "./routeEdges.js";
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

function normalizeModel(raw: Partial<EventModel>): EventModel {
  const slices = Array.isArray(raw.slices)
    ? raw.slices.map((s) => ({
        id: s.id,
        order: typeof s.order === "number" ? s.order : 1,
        title: s.title ?? s.id,
        pattern: s.pattern,
        screenIds: Array.isArray(s.screenIds) ? s.screenIds : [],
      }))
    : [];

  const nodes = Array.isArray(raw.nodes)
    ? raw.nodes.map((n) => ({
        id: n.id,
        sliceId: n.sliceId,
        kind: n.kind,
        title: n.title ?? n.id,
        summary: n.summary ?? "",
        aggregate: n.aggregate,
        fields: Array.isArray(n.fields) ? n.fields : [],
        gwt: Array.isArray(n.gwt) ? n.gwt : [],
        domBindings: Array.isArray(n.domBindings) ? n.domBindings : [],
        terms: Array.isArray(n.terms) ? n.terms : [],
      }))
    : [];

  const edges = Array.isArray(raw.edges) ? raw.edges : [];
  const hotspots = Array.isArray(raw.hotspots) ? raw.hotspots : [];

  return {
    x: typeof raw.x === "number" ? raw.x : 80,
    y: typeof raw.y === "number" ? raw.y : 980,
    scale: typeof raw.scale === "number" ? raw.scale : undefined,
    slices,
    nodes,
    edges,
    hotspots,
  };
}

function normalizeGlossary(raw: unknown): GlossaryTerm[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const g = item as Partial<GlossaryTerm>;
    return {
      id: g.id ?? `term-${idx + 1}`,
      term: g.term ?? "",
      aliases: Array.isArray(g.aliases) ? g.aliases : [],
      context: g.context ?? "",
      definition: g.definition ?? "",
      linkedNodeIds: Array.isArray(g.linkedNodeIds) ? g.linkedNodeIds : [],
    };
  });
}

function normalizeTokens(raw: Partial<DesignTokens>): DesignTokens {
  const base = defaultTokens();
  const mode = raw.mode === "dark" ? "dark" : "light";
  const accent = typeof raw.accent === "string" && raw.accent ? raw.accent : base.accent;
  const neutralTint =
    raw.neutralTint === "slate" || raw.neutralTint === "stone" || raw.neutralTint === "zinc"
      ? raw.neutralTint
      : base.neutralTint;

  return {
    name: raw.name ?? base.name,
    mode,
    accent,
    accentName: raw.accentName ?? base.accentName,
    neutralTint,
    radius:
      raw.radius === "sharp" || raw.radius === "soft" || raw.radius === "balanced"
        ? raw.radius
        : base.radius,
    density:
      raw.density === "compact" || raw.density === "comfortable" ? raw.density : base.density,
    fontSans: raw.fontSans ?? base.fontSans,
    fontMono: raw.fontMono ?? base.fontMono,
    palette: raw.palette ?? buildPalette(mode, accent, neutralTint),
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

  const [rawProject, rawTokens, rawModel, rawGlossary] = await Promise.all([
    readJsonSafe<RawProjectConfig>(flowDir, "project.json", { screens: [] }, issues),
    readJsonSafe<Partial<DesignTokens>>(flowDir, "tokens.json", {}, issues),
    readJsonSafe<Partial<EventModel>>(flowDir, "model.json", {}, issues),
    readJsonSafe<unknown>(flowDir, "glossary.json", [], issues),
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

  const model = normalizeModel(rawModel);
  const routedEdgesByPlatform = await routeWorkspaceEdges(screens, model);

  const workspace: FlowWorkspace = {
    project,
    tokens: normalizeTokens(rawTokens),
    screens,
    model,
    glossary: normalizeGlossary(rawGlossary),
    routedEdgesByPlatform,
  };

  workspace.issues = [...issues, ...validateWorkspace(workspace)];
  return workspace;
}

export function embedWorkspaceIntoTemplate(templateHtml: string, workspace: FlowWorkspace): string {
  const safeJson = JSON.stringify(workspace).replace(/<\/script>/gi, "<\\/script>");
  const dataTag = `<script id="flow-workspace" type="application/json">${safeJson}</script>`;
  return templateHtml.replace("</head>", `  ${dataTag}\n  </head>`);
}
