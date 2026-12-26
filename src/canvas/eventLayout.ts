import type { EventModel, EventNode, EventNodeKind } from "@shared/types";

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

export interface EventBoardLayout {
  width: number;
  height: number;
  laneY: {
    interface: number;
    automation: number;
    event: number;
  };
  laneHeight: {
    interface: number;
    automation: number;
    event: number;
  };
  slices: Record<string, SliceBox>;
  nodes: Record<string, NodeBox>;
}

const CARD_W = 196;
const CARD_H = 74;
const CARD_GAP_X = 18;
const SLICE_PAD_X = 20;
const SLICE_GAP_X = 24;
const BOARD_HEADER_H = 44;
const LANE_LABEL_W = 112;
const BOARD_PAD_RIGHT = 24;

const LANE_H_INTERFACE = 116;
const LANE_H_AUTOMATION = 104;
const LANE_H_EVENT = 116;

function laneOf(kind: EventNodeKind): "interface" | "automation" | "event" {
  if (kind === "command" || kind === "read_model") return "interface";
  if (kind === "automation") return "automation";
  return "event";
}

/**
 * Computes exact deterministic coordinates for every slice and card in the Event Modeling board
 * in canvas world space, enabling crisp SVG connectors and DOM-to-Model causal wires.
 */
export function computeEventBoardLayout(model: EventModel): EventBoardLayout {
  const orderedSlices = [...model.slices].sort((a, b) => a.order - b.order);
  const originX = model.x;
  const originY = model.y;

  const laneY = {
    interface: originY + BOARD_HEADER_H,
    automation: originY + BOARD_HEADER_H + LANE_H_INTERFACE,
    event: originY + BOARD_HEADER_H + LANE_H_INTERFACE + LANE_H_AUTOMATION,
  };
  const totalHeight = BOARD_HEADER_H + LANE_H_INTERFACE + LANE_H_AUTOMATION + LANE_H_EVENT + 16;

  const slices: Record<string, SliceBox> = {};
  const nodes: Record<string, NodeBox> = {};

  let cursorX = originX + LANE_LABEL_W;

  for (const slice of orderedSlices) {
    const sliceNodes = model.nodes.filter((n) => n.sliceId === slice.id);
    const byLane = {
      interface: sliceNodes.filter((n) => laneOf(n.kind) === "interface"),
      automation: sliceNodes.filter((n) => laneOf(n.kind) === "automation"),
      event: sliceNodes.filter((n) => laneOf(n.kind) === "event"),
    };

    // Order interface lane nicely: commands first, then read models (matches temporal flow in slices)
    byLane.interface.sort((a, b) => {
      if (a.kind === b.kind) return 0;
      return a.kind === "command" ? -1 : 1;
    });

    const maxCols = Math.max(
      1,
      byLane.interface.length,
      byLane.automation.length,
      byLane.event.length,
    );

    const sliceW = SLICE_PAD_X * 2 + maxCols * CARD_W + (maxCols - 1) * CARD_GAP_X;
    slices[slice.id] = {
      sliceId: slice.id,
      x: cursorX,
      y: originY,
      width: sliceW,
      height: totalHeight,
    };

    const placeLane = (items: EventNode[], topY: number, laneH: number) => {
      const rowW = items.length * CARD_W + Math.max(0, items.length - 1) * CARD_GAP_X;
      const startX = cursorX + (sliceW - rowW) / 2;
      const y = topY + (laneH - CARD_H) / 2;
      items.forEach((node, idx) => {
        nodes[node.id] = {
          node,
          x: startX + idx * (CARD_W + CARD_GAP_X),
          y,
          width: CARD_W,
          height: CARD_H,
        };
      });
    };

    placeLane(byLane.interface, laneY.interface, LANE_H_INTERFACE);
    placeLane(byLane.automation, laneY.automation, LANE_H_AUTOMATION);
    placeLane(byLane.event, laneY.event, LANE_H_EVENT);

    cursorX += sliceW + SLICE_GAP_X;
  }

  return {
    width: Math.max(640, cursorX - originX - SLICE_GAP_X + BOARD_PAD_RIGHT),
    height: totalHeight,
    laneY,
    laneHeight: {
      interface: LANE_H_INTERFACE,
      automation: LANE_H_AUTOMATION,
      event: LANE_H_EVENT,
    },
    slices,
    nodes,
  };
}

/**
 * Walks upstream and downstream along Event Modeling edges to collect the full causal chain
 * connected to a given seed node ID (for progressive disclosure highlighting).
 */
export function collectCausalSubgraph(
  model: EventModel,
  seedNodeIds: string[],
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set<string>(seedNodeIds);
  const edgeIds = new Set<string>();

  // Forward BFS
  const fwdQueue = [...seedNodeIds];
  const visitedFwd = new Set<string>(seedNodeIds);
  while (fwdQueue.length > 0) {
    const cur = fwdQueue.shift()!;
    for (const e of model.edges) {
      if (e.from === cur) {
        edgeIds.add(e.id);
        nodeIds.add(e.to);
        if (!visitedFwd.has(e.to)) {
          visitedFwd.add(e.to);
          fwdQueue.push(e.to);
        }
      }
    }
  }

  // Backward BFS (1-2 hops upstream so user sees what triggered this node too)
  const bwdQueue = [...seedNodeIds];
  const visitedBwd = new Set<string>(seedNodeIds);
  while (bwdQueue.length > 0) {
    const cur = bwdQueue.shift()!;
    for (const e of model.edges) {
      if (e.to === cur) {
        edgeIds.add(e.id);
        nodeIds.add(e.from);
        if (!visitedBwd.has(e.from)) {
          visitedBwd.add(e.from);
          bwdQueue.push(e.from);
        }
      }
    }
  }

  return { nodeIds, edgeIds };
}
