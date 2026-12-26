#!/usr/bin/env bun
import fs from "node:fs/promises";
import path from "node:path";
import type {
  DesignTokens,
  EventModel,
  EventNode,
  FlowComment,
  FlowProjectConfig,
  GlossaryTerm,
} from "../shared/types";

const FLOW_DIR = path.resolve(process.cwd(), ".flow");

async function readJson<T>(rel: string): Promise<T> {
  const raw = await fs.readFile(path.join(FLOW_DIR, rel), "utf8");
  return JSON.parse(raw) as T;
}

async function writeJson(rel: string, data: unknown): Promise<void> {
  await fs.writeFile(path.join(FLOW_DIR, rel), JSON.stringify(data, null, 2) + "\n", "utf8");
}

function parseFlags(args: string[]): { positional: string[]; flags: Record<string, string | boolean> } {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { positional, flags } = parseFlags(rest);
  const asJson = Boolean(flags.json);

  if (!command || command === "help" || command === "--help") {
    console.log(`flow — Agent-Native Visual Requirements & Event Modeling CLI

Commands:
  flow status [--json]                          Summary of screens, slices, open decisions, glossary
  flow comments [--open] [--json]               List DOM & Event Model comments
  flow comment resolve <id> --reply "..."       Reply as Agent and resolve a human comment
  flow screen list [--json]                     List live HTML screens and breakpoints
  flow screen read <id>                         Print semantic HTML fragment for a screen
  flow screen write <id> <file.html>            Update a screen's HTML fragment (live-reloads canvas)
  flow event list [--slice <id>] [--json]       List Event Modeling commands, events, read models
  flow glossary list [--json]                   List Ubiquitous Language terms
  flow context [--json]                         Emit token-efficient spec packet for AI coding agents`);
    return;
  }

  if (command === "status") {
    const [project, model, comments, glossary] = await Promise.all([
      readJson<FlowProjectConfig>("project.json"),
      readJson<EventModel>("model.json"),
      readJson<FlowComment[]>("comments.json"),
      readJson<GlossaryTerm[]>("glossary.json"),
    ]);
    const openComments = comments.filter((c) => c.status === "open");
    const proposedGwt = model.nodes.flatMap((n) => n.gwt).filter((g) => g.status === "proposed");
    const summary = {
      project: project.name,
      screens: project.screens.map((s) => ({ id: s.id, title: s.title, breakpoint: s.breakpoint, file: s.file })),
      slices: model.slices.length,
      nodes: {
        commands: model.nodes.filter((n) => n.kind === "command").length,
        events: model.nodes.filter((n) => n.kind === "event").length,
        readModels: model.nodes.filter((n) => n.kind === "read_model").length,
        automations: model.nodes.filter((n) => n.kind === "automation").length,
      },
      openComments: openComments.length,
      proposedGwt: proposedGwt.length,
      glossaryTerms: glossary.length,
    };
    if (asJson) {
      console.log(JSON.stringify(summary, null, 2));
      return;
    }
    console.log(`Flow Workspace: ${summary.project}`);
    console.log(`  Screens: ${summary.screens.map((s) => `${s.id} (${s.breakpoint})`).join(", ")}`);
    console.log(
      `  Event Model: ${summary.slices} slices · ${summary.nodes.commands} commands · ${summary.nodes.events} events · ${summary.nodes.readModels} read models · ${summary.nodes.automations} automations`,
    );
    console.log(`  Open Decisions/Comments: ${summary.openComments} · Proposed GWTs: ${summary.proposedGwt} · Glossary: ${summary.glossaryTerms} terms`);
    return;
  }

  if (command === "comments") {
    const comments = await readJson<FlowComment[]>("comments.json");
    const filtered = flags.open ? comments.filter((c) => c.status === "open") : comments;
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
            : `screen:${c.screenId}`;
      const latest = c.messages[c.messages.length - 1];
      console.log(`[${c.id}] (${c.status}/${c.category}) ${target}`);
      console.log(`  ${latest.authorName}: ${latest.body}`);
    }
    return;
  }

  if (command === "comment" && positional[0] === "resolve") {
    const id = positional[1];
    if (!id) {
      console.error("Usage: flow comment resolve <id> --reply \"...\"");
      process.exit(1);
    }
    const comments = await readJson<FlowComment[]>("comments.json");
    const target = comments.find((c) => c.id === id);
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
    await writeJson("comments.json", comments);
    console.log(`Resolved ${id}. Canvas will sync automatically.`);
    return;
  }

  if (command === "screen") {
    const sub = positional[0];
    const project = await readJson<FlowProjectConfig>("project.json");
    if (sub === "list") {
      if (asJson) {
        console.log(JSON.stringify(project.screens, null, 2));
      } else {
        for (const s of project.screens) {
          console.log(`${s.id.padEnd(20)} ${s.breakpoint.padEnd(9)} ${s.file}  — ${s.title}`);
        }
      }
      return;
    }
    if (sub === "read") {
      const screen = project.screens.find((s) => s.id === positional[1]);
      if (!screen) {
        console.error(`Screen not found: ${positional[1]}`);
        process.exit(1);
      }
      const html = await fs.readFile(path.join(FLOW_DIR, screen.file), "utf8");
      process.stdout.write(html);
      return;
    }
    if (sub === "write") {
      const screen = project.screens.find((s) => s.id === positional[1]);
      const sourcePath = positional[2];
      if (!screen || !sourcePath) {
        console.error("Usage: flow screen write <id> <file.html>");
        process.exit(1);
      }
      const html = await fs.readFile(path.resolve(sourcePath), "utf8");
      await fs.writeFile(path.join(FLOW_DIR, screen.file), html, "utf8");
      console.log(`Updated .flow/${screen.file}`);
      return;
    }
  }

  if (command === "event" && positional[0] === "list") {
    const model = await readJson<EventModel>("model.json");
    const nodes: EventNode[] =
      typeof flags.slice === "string"
        ? model.nodes.filter((n) => n.sliceId === flags.slice)
        : model.nodes;
    if (asJson) {
      console.log(JSON.stringify(nodes, null, 2));
      return;
    }
    for (const n of nodes) {
      const bindings = n.domBindings.map((b) => `${b.screenId}#${b.flowId}`).join(", ");
      console.log(`[${n.kind.padEnd(10)}] ${n.id.padEnd(22)} ${n.title}${bindings ? `  <-> ${bindings}` : ""}`);
    }
    return;
  }

  if (command === "glossary" && positional[0] === "list") {
    const glossary = await readJson<GlossaryTerm[]>("glossary.json");
    if (asJson) {
      console.log(JSON.stringify(glossary, null, 2));
      return;
    }
    for (const g of glossary) {
      console.log(`${g.term} (${g.context}): ${g.definition}`);
    }
    return;
  }

  if (command === "context") {
    const [project, tokens, model, comments, glossary] = await Promise.all([
      readJson<FlowProjectConfig>("project.json"),
      readJson<DesignTokens>("tokens.json"),
      readJson<EventModel>("model.json"),
      readJson<FlowComment[]>("comments.json"),
      readJson<GlossaryTerm[]>("glossary.json"),
    ]);
    const openComments = comments.filter((c) => c.status === "open");
    if (asJson) {
      console.log(JSON.stringify({ project, tokens, model, openComments, glossary }, null, 2));
      return;
    }
    const lines: string[] = [
      `# Flow Spec: ${project.name}`,
      `${project.summary}`,
      ``,
      `## Design Tokens (${tokens.name} · ${tokens.mode} · accent ${tokens.accent})`,
      `Write semantic HTML fragments in \`.flow/screens/*.html\` using \`--fl-*\` CSS vars and \`.fl-btn\`, \`.fl-badge\`, \`.fl-card\`, \`.fl-input\`.`,
      `Bind interactive triggers with \`data-flow-id\` + \`data-flow-command\` and projected views with \`data-flow-view\`.`,
      ``,
      `## Open Human Decisions (${openComments.length})`,
      ...openComments.map((c) => {
        const last = c.messages[c.messages.length - 1];
        const anchor = c.flowId ? `${c.screenId}#${c.flowId}` : c.eventNodeId ?? c.screenId;
        return `- [${c.id}] (${c.category}) @ ${anchor}: ${last.body}`;
      }),
      ``,
      `## Event Model Slices`,
      ...model.slices.map((s) => {
        const sliceNodes = model.nodes.filter((n) => n.sliceId === s.id);
        const chain = sliceNodes.map((n) => `${n.kind}:${n.title}`).join(" -> ");
        return `${s.order}. **${s.title}** (${s.pattern}): ${chain}`;
      }),
      ``,
      `## Ubiquitous Language`,
      ...glossary.map((g) => `- **${g.term}**: ${g.definition}`),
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
