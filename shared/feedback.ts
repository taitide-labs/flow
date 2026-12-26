import type { FlowWorkspace, ReviewComment } from "./types.js";

function sanitizeInline(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function formatFeedbackMarkdown(
  comments: ReviewComment[],
  workspace: Pick<FlowWorkspace, "screens" | "model">,
): string {
  if (comments.length === 0) {
    return "";
  }

  const screenById = Object.fromEntries(workspace.screens.map((s) => [s.id, s]));
  const hotspotById = Object.fromEntries((workspace.model.hotspots ?? []).map((h) => [h.id, h]));

  const lines = comments.map((c) => {
    const body = sanitizeInline(c.body);
    const meta: string[] = [`kind=${c.category}`, `target=${c.targetType}`];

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
