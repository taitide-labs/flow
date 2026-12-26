import type { EventModel, EventNode } from "./types.js";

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
