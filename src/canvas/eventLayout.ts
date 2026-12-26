import type { DomBinding, EventModel, EventNode, EventNodeKind } from "@shared/types";

export interface NodeBox {
  node: EventNode;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SliceBox {
  sliceId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StreamLane {
  name: string;
  y: number;
  height: number;
}

export interface EventBoardLayout {
  width: number;
  height: number;
  scale: number;
  laneY: {
    automation: number;
    command: number;
    read_model: number;
    eventsStart: number;
  };
  laneHeight: {
    automation: number;
    command: number;
    read_model: number;
  };
  eventStreams: StreamLane[];
  slices: Record<string, SliceBox>;
  nodes: Record<string, NodeBox>;
}

const CARD_W = 188;
const CARD_H = 72;
const CARD_GAP_X = 16;
const SLICE_PAD_X = 18;
const SLICE_GAP_X = 22;
const BOARD_HEADER_H = 44;
const LANE_LABEL_W = 124;
const BOARD_PAD_RIGHT = 24;

const LANE_H_AUTOMATION = 96;
const LANE_H_COMMAND = 102;
const LANE_H_READ_MODEL = 102;
const STREAM_H = 98;

export function computeEventBoardLayout(model: EventModel): EventBoardLayout {
  const orderedSlices = model.slices.toSorted((a, b) => a.order - b.order);
  const originX = model.x;
  const originY = model.y;
  const scale = Math.min(1.85, Math.max(0.65, model.scale ?? 1));

  const cardW = Math.round(CARD_W * scale);
  const cardH = Math.round(CARD_H * scale);
  const cardGapX = Math.round(CARD_GAP_X * scale);
  const slicePadX = Math.round(SLICE_PAD_X * scale);
  const sliceGapX = Math.round(SLICE_GAP_X * scale);
  const boardHeaderH = Math.round(BOARD_HEADER_H * scale);
  const laneLabelW = Math.round(LANE_LABEL_W * scale);
  const boardPadRight = Math.round(BOARD_PAD_RIGHT * scale);
  const laneHAuto = Math.round(LANE_H_AUTOMATION * scale);
  const laneHCmd = Math.round(LANE_H_COMMAND * scale);
  const laneHRm = Math.round(LANE_H_READ_MODEL * scale);
  const streamH = Math.round(STREAM_H * scale);

  const streamNames: string[] = [];
  for (const n of model.nodes) {
    if (n.kind !== "event") continue;
    const stream = n.aggregate?.trim() || "核心事件流";
    if (!streamNames.includes(stream)) streamNames.push(stream);
  }
  if (streamNames.length === 0) streamNames.push("核心事件流");

  const laneY = {
    automation: originY + boardHeaderH,
    command: originY + boardHeaderH + laneHAuto,
    read_model: originY + boardHeaderH + laneHAuto + laneHCmd,
    eventsStart: originY + boardHeaderH + laneHAuto + laneHCmd + laneHRm,
  };

  const eventStreams: StreamLane[] = streamNames.map((name, idx) => ({
    name,
    y: laneY.eventsStart + idx * streamH,
    height: streamH,
  }));

  const streamIndexByName: Record<string, number> = {};
  streamNames.forEach((name, idx) => {
    streamIndexByName[name] = idx;
  });

  const totalHeight =
    boardHeaderH +
    laneHAuto +
    laneHCmd +
    laneHRm +
    eventStreams.length * streamH +
    Math.round(12 * scale);

  const slices: Record<string, SliceBox> = {};
  const nodes: Record<string, NodeBox> = {};

  let cursorX = originX + laneLabelW;

  for (const slice of orderedSlices) {
    const sliceNodes = model.nodes.filter((n) => n.sliceId === slice.id);
    const automations = sliceNodes.filter((n) => n.kind === "automation");
    const commands = sliceNodes.filter((n) => n.kind === "command");
    const readModels = sliceNodes.filter((n) => n.kind === "read_model");
    const eventsByStream: Record<string, EventNode[]> = {};
    for (const ev of sliceNodes.filter((n) => n.kind === "event")) {
      const sName = ev.aggregate?.trim() || "核心事件流";
      if (!eventsByStream[sName]) eventsByStream[sName] = [];
      eventsByStream[sName].push(ev);
    }

    const maxStreamCols = Math.max(1, ...Object.values(eventsByStream).map((arr) => arr.length));
    const maxCols = Math.max(
      1,
      automations.length,
      commands.length,
      readModels.length,
      maxStreamCols,
    );

    const sliceW = slicePadX * 2 + maxCols * cardW + (maxCols - 1) * cardGapX;
    slices[slice.id] = {
      sliceId: slice.id,
      x: cursorX,
      y: originY,
      width: sliceW,
      height: totalHeight,
    };

    const placeRow = (items: EventNode[], topY: number, laneH: number) => {
      if (items.length === 0) return;
      const rowW = items.length * cardW + Math.max(0, items.length - 1) * cardGapX;
      const startX = cursorX + (sliceW - rowW) / 2;
      const y = topY + (laneH - cardH) / 2;
      items.forEach((node, idx) => {
        nodes[node.id] = {
          node,
          x: startX + idx * (cardW + cardGapX),
          y,
          width: cardW,
          height: cardH,
        };
      });
    };

    placeRow(automations, laneY.automation, laneHAuto);
    placeRow(commands, laneY.command, laneHCmd);
    placeRow(readModels, laneY.read_model, laneHRm);

    for (const [sName, evList] of Object.entries(eventsByStream)) {
      const sIdx = streamIndexByName[sName] ?? 0;
      placeRow(evList, laneY.eventsStart + sIdx * streamH, streamH);
    }

    cursorX += sliceW + sliceGapX;
  }

  return {
    width: Math.max(Math.round(680 * scale), cursorX - originX - sliceGapX + boardPadRight),
    height: totalHeight,
    scale,
    laneY,
    laneHeight: {
      automation: laneHAuto,
      command: laneHCmd,
      read_model: laneHRm,
    },
    eventStreams,
    slices,
    nodes,
  };
}

export function filterModelForPlatform(
  model: EventModel,
  platformScreenIds: Set<string>,
): EventModel {
  const slices = model.slices.filter(
    (s) => s.screenIds.length === 0 || s.screenIds.some((id) => platformScreenIds.has(id)),
  );
  const sliceIds = new Set(slices.map((s) => s.id));
  const nodes = model.nodes
    .filter((n) => sliceIds.has(n.sliceId))
    .map((n) =>
      Object.assign({}, n, {
        domBindings: n.domBindings.filter((b) => platformScreenIds.has(b.screenId)),
      }),
    );
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = model.edges.filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to));
  const hotspots = (model.hotspots ?? []).filter(
    (h) => sliceIds.has(h.sliceId) && nodeIds.has(h.targetNodeId),
  );

  return {
    ...model,
    slices,
    nodes,
    edges,
    hotspots,
  };
}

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

export interface WalkthroughStep {
  index: number;
  phase: "ui_trigger" | EventNodeKind | "ui_projection";
  badge: string;
  title: string;
  description: string;
  nodeIds: string[];
  edgeIds: string[];
  domBindings: DomBinding[];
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
      domBindings: triggerBindings,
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
        domBindings: group.nodes.flatMap((n) => n.domBindings.filter((b) => b.role === "view")),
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
    const uniqueBindings: DomBinding[] = [];
    const seen = new Set<string>();
    const nodeIds: string[] = [];
    for (const item of uiViewBindingsCollected) {
      const key = `${item.binding.screenId}:${item.binding.flowId}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueBindings.push(item.binding);
        nodeIds.push(item.nodeId);
      }
    }
    const viewLabels = uniqueBindings.map((b) => `「${b.label ?? b.flowId}」`).join("、");
    pushStep({
      phase: "ui_projection",
      badge: "界面更新",
      title: `回显至 ${viewLabels}`,
      description: `视图投影实时刷新界面对应区域，完成从用户动作到状态反馈的完整闭环。`,
      nodeIds: Array.from(new Set(nodeIds)),
      edgeIds: [],
      domBindings: uniqueBindings,
    });
  }

  return steps;
}
