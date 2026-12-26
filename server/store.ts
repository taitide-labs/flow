import fs from "node:fs/promises";
import path from "node:path";
import type {
  DesignTokens,
  EventModel,
  FlowComment,
  FlowProjectConfig,
  FlowScreen,
  FlowWorkspace,
  GlossaryTerm,
} from "../shared/types";

export const FLOW_DIR = path.resolve(process.cwd(), ".flow");

async function readJson<T>(rel: string): Promise<T> {
  const content = await fs.readFile(path.join(FLOW_DIR, rel), "utf8");
  return JSON.parse(content) as T;
}

async function writeJson(rel: string, data: unknown): Promise<void> {
  const full = path.join(FLOW_DIR, rel);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export async function loadWorkspace(): Promise<FlowWorkspace> {
  const [project, tokens, model, comments, glossary] = await Promise.all([
    readJson<FlowProjectConfig>("project.json"),
    readJson<DesignTokens>("tokens.json"),
    readJson<EventModel>("model.json"),
    readJson<FlowComment[]>("comments.json"),
    readJson<GlossaryTerm[]>("glossary.json"),
  ]);

  const screens: FlowScreen[] = await Promise.all(
    project.screens.map(async (meta) => {
      let html = "";
      try {
        html = await fs.readFile(path.join(FLOW_DIR, meta.file), "utf8");
      } catch {
        html = `<div style="padding:32px;color:var(--fl-muted)">Missing ${meta.file}</div>`;
      }
      return { ...meta, html };
    }),
  );

  return { project, tokens, screens, model, comments, glossary };
}

function sanitizeInline(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * 顶级 AX（Agent Experience）评审反馈格式：
 * - 人类视角：极简无序列表，只看自己写了什么意见（Markdown 渲染时注释自动隐藏）
 * - AI 视角：每条意见尾部附带高密度、机器可读的 HTML 注释锚点（文件路径 + DOM 选择器 / 节点 ID）
 */
export function buildFeedbackMarkdown(workspace: FlowWorkspace): string {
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
      meta.push(`file=.flow/model.json`);
      if (c.hotspotId) meta.push(`hotspot=${c.hotspotId}`);
      const hs = c.hotspotId ? hotspotById[c.hotspotId] : undefined;
      if (hs?.targetNodeId) meta.push(`node=${hs.targetNodeId}`);
    } else if (c.targetType === "event_node") {
      meta.push(`file=.flow/model.json`);
      if (c.eventNodeId) meta.push(`node=${c.eventNodeId}`);
    } else if (c.targetType === "design_system") {
      meta.push(`file=.flow/tokens.json`);
    }

    return `- ${body} <!-- flow:${meta.join(" ")} -->`;
  });

  return lines.join("\n") + "\n";
}

export async function saveWorkspace(workspace: FlowWorkspace): Promise<void> {
  const projectConfig: FlowProjectConfig = {
    ...workspace.project,
    updatedAt: new Date().toISOString(),
    screens: workspace.screens.map(({ html: _html, ...meta }) => meta),
  };

  const feedbackMd = buildFeedbackMarkdown(workspace);

  await Promise.all([
    writeJson("project.json", projectConfig),
    writeJson("tokens.json", workspace.tokens),
    writeJson("model.json", workspace.model),
    writeJson("comments.json", workspace.comments),
    writeJson("glossary.json", workspace.glossary),
    fs.writeFile(path.join(FLOW_DIR, "feedback.md"), feedbackMd, "utf8"),
  ]);
}
