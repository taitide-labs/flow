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

export async function saveWorkspace(workspace: FlowWorkspace): Promise<void> {
  const projectConfig: FlowProjectConfig = {
    ...workspace.project,
    updatedAt: new Date().toISOString(),
    screens: workspace.screens.map(({ html: _html, ...meta }) => meta),
  };

  await Promise.all([
    writeJson("project.json", projectConfig),
    writeJson("tokens.json", workspace.tokens),
    writeJson("model.json", workspace.model),
    writeJson("comments.json", workspace.comments),
    writeJson("glossary.json", workspace.glossary),
    ...workspace.screens.map(async (s) => {
      const target = path.join(FLOW_DIR, s.file);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, s.html, "utf8");
    }),
  ]);
}

export function buildAgentContextMarkdown(workspace: FlowWorkspace): string {
  const openComments = workspace.comments.filter((c) => c.status === "open");
  const proposedGwt = workspace.model.nodes.flatMap((n) =>
    n.gwt.filter((g) => g.status === "proposed").map((g) => ({ node: n.title, ...g })),
  );

  const lines: string[] = [
    `# Flow Workspace Brief: ${workspace.project.name}`,
    workspace.project.summary,
    "",
    `## Shared Design System (${workspace.tokens.name})`,
    `- Mode: ${workspace.tokens.mode} · Accent: ${workspace.tokens.accent} (${workspace.tokens.accentName}) · Radius: ${workspace.tokens.radius} · Density: ${workspace.tokens.density}`,
    `- Screen HTML files in \`.flow/screens/*.html\` inherit \`--fl-*\` CSS tokens and \`.fl-btn\`, \`.fl-badge\`, \`.fl-card\`, \`.fl-input\` automatically.`,
    "",
    `## Screens (${workspace.screens.length})`,
    ...workspace.screens.map(
      (s) => `- **${s.title}** (\`${s.id}\`, \`${s.breakpoint}\`) -> \`.flow/${s.file}\``,
    ),
    "",
    `## Open Human Decisions & Comments (${openComments.length})`,
    ...(openComments.length === 0
      ? ["- None — all comments resolved."]
      : openComments.map((c) => {
          const anchor =
            c.targetType === "dom"
              ? `${c.screenId}#${c.flowId ?? c.selector} (${c.elementTag ?? "el"} "${c.elementText ?? ""}")`
              : c.targetType === "event_node"
                ? `event:${c.eventNodeId}`
                : `screen:${c.screenId}`;
          const latest = c.messages[c.messages.length - 1];
          return `- **[${c.id}]** \`${c.category}\` @ \`${anchor}\`: ${latest.body}`;
        })),
    "",
    `## Event Modeling Slices (${workspace.model.slices.length})`,
    ...workspace.model.slices
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((s) => {
        const nodes = workspace.model.nodes.filter((n) => n.sliceId === s.id);
        return `${s.order}. **${s.title}** (${s.pattern}): ${nodes.map((n) => `${n.kind}:${n.title}`).join(" -> ")}`;
      }),
    "",
    ...(proposedGwt.length > 0
      ? [
          `## Proposed GWT Specs Pending Approval (${proposedGwt.length})`,
          ...proposedGwt.map(
            (g) => `- **${g.node}** — ${g.title}: Given ${g.given.join("; ")} | When ${g.when} | Then ${g.then.join("; ")}`,
          ),
          "",
        ]
      : []),
    `## Ubiquitous Language (${workspace.glossary.length} terms)`,
    ...workspace.glossary.map((g) => `- **${g.term}** (${g.context}): ${g.definition}`),
    "",
    `## CLI Actions`,
    `- \`bun run flow comments --open\``,
    `- \`bun run flow comment resolve <id> --reply "..."\``,
  ];
  return lines.join("\n");
}
