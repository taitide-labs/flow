import type { DomBinding, EventModel, EventNode, EventNodeKind } from "@shared/types";

export {
  computeEventBoardLayout,
  filterModelForPlatform,
  type EventBoardLayout,
  type NodeBox,
  type SliceBox,
  type StreamLane,
} from "@shared/eventLayout";

export function collectForwardSubgraph(
  model: EventModel,
  seedNodeIds: string[],
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set<string>(seedNodeIds);
  const edgeIds = new Set<string>();

  const queue = [...seedNodeIds];
  const visited = new Set<string>(seedNodeIds);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const e of model.edges) {
      if (e.from === cur) {
        edgeIds.add(e.id);
        nodeIds.add(e.to);
        if (!visited.has(e.to)) {
          visited.add(e.to);
          queue.push(e.to);
        }
      }
    }
  }

  return { nodeIds, edgeIds };
}

export interface WalkthroughDomWire {
  nodeId: string;
  binding: DomBinding;
}

export interface WalkthroughStep {
  index: number;
  phase: "ui_trigger" | EventNodeKind | "ui_projection";
  badge: string;
  title: string;
  description: string;
  nodeIds: string[];
  edgeIds: string[];
  domWires: WalkthroughDomWire[];
}

const KIND_BADGE: Record<EventNodeKind, string> = {
  command: "命令",
  event: "领域事件",
  read_model: "视图",
  automation: "自动化",
};

export function buildWalkthroughSteps(model: EventModel, seedNodeId: string): WalkthroughStep[] {
  const nodeById: Record<string, EventNode> = {};
  for (const n of model.nodes) nodeById[n.id] = n;
  const seed = nodeById[seedNodeId];
  if (!seed) return [];

  const steps: WalkthroughStep[] = [];
  const pushStep = (step: Omit<WalkthroughStep, "index">) => {
    steps.push({ ...step, index: steps.length });
  };

  const triggerBindings = seed.domBindings.filter((b) => b.role === "trigger");
  if (triggerBindings.length > 0) {
    const labels = triggerBindings.map((b) => `「${b.label ?? b.flowId}」`).join(" / ");
    pushStep({
      phase: "ui_trigger",
      badge: "界面触发",
      title: `点击 ${labels}`,
      description: `用户在界面上触发操作，向系统提交「${seed.title}」命令。`,
      nodeIds: [seed.id],
      edgeIds: [],
      domWires: triggerBindings.map((binding) => ({ nodeId: seed.id, binding })),
    });
  }

  const visited = new Set<string>([seed.id]);
  let frontier: { nodeId: string; viaEdgeIds: string[] }[] = [{ nodeId: seed.id, viaEdgeIds: [] }];
  const uiViewBindingsCollected: { binding: DomBinding; nodeId: string }[] = [];

  for (let depth = 0; depth < 8 && frontier.length > 0; depth++) {
    const byKind = new Map<EventNodeKind, { nodes: EventNode[]; edgeIds: string[] }>();
    for (const item of frontier) {
      const node = nodeById[item.nodeId];
      if (!node) continue;
      if (!byKind.has(node.kind)) byKind.set(node.kind, { nodes: [], edgeIds: [] });
      const group = byKind.get(node.kind)!;
      group.nodes.push(node);
      group.edgeIds.push(...item.viaEdgeIds);

      for (const b of node.domBindings) {
        if (b.role === "view") {
          uiViewBindingsCollected.push({ binding: b, nodeId: node.id });
        }
      }
    }

    for (const [kind, group] of byKind.entries()) {
      const titles = group.nodes.map((n) => n.title).join(" · ");
      const primaryDesc =
        group.nodes.length === 1
          ? group.nodes[0].summary
          : group.nodes.map((n) => `${n.title}：${n.summary}`).join("；");

      pushStep({
        phase: kind,
        badge: KIND_BADGE[kind],
        title: titles,
        description: primaryDesc,
        nodeIds: group.nodes.map((n) => n.id),
        edgeIds: Array.from(new Set(group.edgeIds)),
        domWires: group.nodes.flatMap((n) =>
          n.domBindings
            .filter((b) => b.role === "view")
            .map((binding) => ({ nodeId: n.id, binding })),
        ),
      });
    }

    const nextMap = new Map<string, string[]>();
    for (const item of frontier) {
      for (const edge of model.edges) {
        if (edge.from !== item.nodeId) continue;
        if (visited.has(edge.to)) continue;
        if (!nextMap.has(edge.to)) nextMap.set(edge.to, []);
        nextMap.get(edge.to)!.push(edge.id);
      }
    }

    frontier = [];
    for (const [nextId, edgeIds] of nextMap.entries()) {
      visited.add(nextId);
      frontier.push({ nodeId: nextId, viaEdgeIds: edgeIds });
    }
  }

  if (uiViewBindingsCollected.length > 0) {
    const uniqueWires: WalkthroughDomWire[] = [];
    const seen = new Set<string>();
    const nodeIds: string[] = [];
    for (const item of uiViewBindingsCollected) {
      const key = `${item.nodeId}:${item.binding.screenId}:${item.binding.flowId}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueWires.push({ nodeId: item.nodeId, binding: item.binding });
        nodeIds.push(item.nodeId);
      }
    }
    const viewLabels = uniqueWires
      .map((w) => `「${w.binding.label ?? w.binding.flowId}」`)
      .join("、");
    pushStep({
      phase: "ui_projection",
      badge: "界面更新",
      title: `回显至 ${viewLabels}`,
      description: `视图投影实时刷新界面对应区域，完成从用户动作到状态反馈的完整闭环。`,
      nodeIds: Array.from(new Set(nodeIds)),
      edgeIds: [],
      domWires: uniqueWires,
    });
  }

  return steps;
}
