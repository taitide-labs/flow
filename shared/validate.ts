import type { FlowWorkspace, ValidationIssue } from "./types.js";

function extractFlowIds(html: string): Set<string> {
  const ids = new Set<string>();
  const regex = /data-flow-id\s*=\s*["']([^"']+)["']/g;
  let match = regex.exec(html);
  while (match) {
    ids.add(match[1]);
    match = regex.exec(html);
  }
  return ids;
}

function countTag(html: string, tag: string): { open: number; close: number } {
  const open = (html.match(new RegExp(`<${tag}(\\s|>)`, "gi")) ?? []).length;
  const close = (html.match(new RegExp(`</${tag}\\s*>`, "gi")) ?? []).length;
  return { open, close };
}

export function validateWorkspace(workspace: FlowWorkspace): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const screenById = new Map(workspace.screens.map((s) => [s.id, s]));
  const flowIdsByScreen = new Map<string, Set<string>>();

  for (const screen of workspace.screens) {
    const file = `.flow/${screen.file}`;
    flowIdsByScreen.set(screen.id, extractFlowIds(screen.html));

    if (/<!doctype\s+html/i.test(screen.html) || /<html[\s>]/i.test(screen.html)) {
      issues.push({
        severity: "warning",
        file,
        message: "Screen HTML should be a fragment without <!DOCTYPE> or <html> wrapper.",
      });
    }

    const scripts = countTag(screen.html, "script");
    if (scripts.open !== scripts.close) {
      issues.push({
        severity: "error",
        file,
        message: `Unbalanced <script> tags (${scripts.open} open, ${scripts.close} close).`,
      });
    }

    const styles = countTag(screen.html, "style");
    if (styles.open !== styles.close) {
      issues.push({
        severity: "error",
        file,
        message: `Unbalanced <style> tags (${styles.open} open, ${styles.close} close).`,
      });
    }
  }

  const sliceIds = new Set(workspace.model.slices.map((s) => s.id));
  const nodeIds = new Set(workspace.model.nodes.map((n) => n.id));

  for (const slice of workspace.model.slices) {
    for (const sid of slice.screenIds) {
      if (!screenById.has(sid)) {
        issues.push({
          severity: "error",
          file: ".flow/model.json",
          message: `Slice "${slice.id}" references unknown screen "${sid}".`,
        });
      }
    }
  }

  for (const node of workspace.model.nodes) {
    if (!sliceIds.has(node.sliceId)) {
      issues.push({
        severity: "error",
        file: ".flow/model.json",
        message: `Node "${node.id}" references unknown slice "${node.sliceId}".`,
      });
    }
    for (const binding of node.domBindings) {
      const screen = screenById.get(binding.screenId);
      if (!screen) {
        issues.push({
          severity: "error",
          file: ".flow/model.json",
          message: `Node "${node.id}" binds to unknown screen "${binding.screenId}".`,
        });
        continue;
      }
      const flowIds = flowIdsByScreen.get(binding.screenId);
      if (flowIds && !flowIds.has(binding.flowId)) {
        issues.push({
          severity: "warning",
          file: `.flow/${screen.file}`,
          message: `Node "${node.id}" binds flowId "${binding.flowId}" which is missing in ${screen.file}.`,
        });
      }
    }
  }

  for (const edge of workspace.model.edges) {
    if (!nodeIds.has(edge.from)) {
      issues.push({
        severity: "error",
        file: ".flow/model.json",
        message: `Edge "${edge.id}" references unknown source node "${edge.from}".`,
      });
    }
    if (!nodeIds.has(edge.to)) {
      issues.push({
        severity: "error",
        file: ".flow/model.json",
        message: `Edge "${edge.id}" references unknown target node "${edge.to}".`,
      });
    }
  }

  for (const hotspot of workspace.model.hotspots ?? []) {
    if (!sliceIds.has(hotspot.sliceId)) {
      issues.push({
        severity: "error",
        file: ".flow/model.json",
        message: `Hotspot "${hotspot.id}" references unknown slice "${hotspot.sliceId}".`,
      });
    }
    if (!nodeIds.has(hotspot.targetNodeId)) {
      issues.push({
        severity: "error",
        file: ".flow/model.json",
        message: `Hotspot "${hotspot.id}" references unknown node "${hotspot.targetNodeId}".`,
      });
    }
  }

  return issues;
}
