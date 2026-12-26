import React from "react";
import {
  resolveDeviceChrome,
  type EventEdge,
  type EventModel,
  type EventNode,
  type FlowScreen,
  type IframeDomRect,
  type ViewportId,
} from "@shared/types";
import type { EventBoardLayout, NodeBox } from "@/canvas/eventLayout";
import { SCREEN_CHROME_HEIGHT, SCREEN_HEADER_HEIGHT } from "./ScreenFrame";

export interface ResolvedScreenGeometry {
  screen: FlowScreen;
  x: number;
  y: number;
  viewport: ViewportId;
}

interface CausalWiresProps {
  model: EventModel;
  layout: EventBoardLayout;
  screens: ResolvedScreenGeometry[];
  flowRectsByScreen: Record<string, Record<string, IframeDomRect>>;
  activeNodeIds: Set<string> | null;
  activeEdgeIds: Set<string> | null;
  visitedEdgeIds?: Set<string> | null;
  showAllDomWires: boolean;
  isPulsing: boolean;
}

type EdgePaletteKey = "cmd" | "evt" | "rm" | "auto";

const EDGE_COLOR: Record<EdgePaletteKey, { stroke: string; marker: string }> = {
  cmd: { stroke: "var(--em-cmd-accent)", marker: "url(#em-arrow-cmd)" },
  evt: { stroke: "var(--em-evt-accent)", marker: "url(#em-arrow-evt)" },
  rm: { stroke: "var(--em-rm-accent)", marker: "url(#em-arrow-rm)" },
  auto: { stroke: "var(--em-auto-accent)", marker: "url(#em-arrow-auto)" },
};

function edgePaletteFor(fromNode: EventNode, edge: EventEdge): EdgePaletteKey {
  if (fromNode.kind === "command") return "cmd";
  if (fromNode.kind === "event") return "evt";
  if (fromNode.kind === "read_model") return "rm";
  if (fromNode.kind === "automation") return "auto";
  if (edge.kind === "emits") return "cmd";
  if (edge.kind === "projects") return "evt";
  if (edge.kind === "automates") return "rm";
  return "auto";
}

interface Point {
  x: number;
  y: number;
}

function buildRoundedOrthogonalPath(rawPoints: Point[], radius = 10): string {
  const pts: Point[] = [];
  for (const p of rawPoints) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.5) {
      pts.push(p);
    }
  }
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];

    const v1x = p1.x - p0.x;
    const v1y = p1.y - p0.y;
    const v2x = p2.x - p1.x;
    const v2y = p2.y - p1.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.5 || len2 < 0.5) {
      d += ` L ${p1.x} ${p1.y}`;
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const startX = p1.x - (v1x / len1) * r;
    const startY = p1.y - (v1y / len1) * r;
    const endX = p1.x + (v2x / len2) * r;
    const endY = p1.y + (v2y / len2) * r;

    d += ` L ${startX} ${startY} Q ${p1.x} ${p1.y} ${endX} ${endY}`;
  }

  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

interface RoutedEdge {
  edge: EventEdge;
  palette: EdgePaletteKey;
  path: string;
  crossSlice: boolean;
  labelPoint?: Point;
}

function portX(box: NodeBox, list: EventEdge[], edgeId: string): number {
  const idx = list.findIndex((e) => e.id === edgeId);
  const count = Math.max(1, list.length);
  const pad = 26;
  if (count === 1) return box.x + box.width / 2;
  const span = Math.max(20, box.width - pad * 2);
  return box.x + pad + (span * idx) / (count - 1);
}

function routeEventEdges(model: EventModel, layout: EventBoardLayout): RoutedEdge[] {
  const outByNode = new Map<string, EventEdge[]>();
  const inByNode = new Map<string, EventEdge[]>();

  const validEdges = model.edges.filter((e) => layout.nodes[e.from] && layout.nodes[e.to]);

  for (const e of validEdges) {
    if (!outByNode.has(e.from)) outByNode.set(e.from, []);
    outByNode.get(e.from)!.push(e);
    if (!inByNode.has(e.to)) inByNode.set(e.to, []);
    inByNode.get(e.to)!.push(e);
  }

  for (const [, list] of outByNode) {
    list.sort((a, b) => layout.nodes[a.to].x - layout.nodes[b.to].x);
  }
  for (const [, list] of inByNode) {
    list.sort((a, b) => layout.nodes[a.from].x - layout.nodes[b.from].x);
  }

  const channelTracks = new Map<number, number>();
  const allocateTrack = (baseY: number, dir: 1 | -1): number => {
    const bucket = Math.round(baseY / 16) * 16;
    const used = channelTracks.get(bucket) ?? 0;
    channelTracks.set(bucket, used + 1);
    const step = 6;
    const offset = Math.floor(used / 2) * step * (used % 2 === 0 ? dir : -dir);
    return baseY + offset;
  };

  const results: RoutedEdge[] = [];

  for (const edge of validEdges) {
    const from = layout.nodes[edge.from];
    const to = layout.nodes[edge.to];
    const palette = edgePaletteFor(from.node, edge);
    const crossSlice = from.node.sliceId !== to.node.sliceId;

    const goingDown = to.y > from.y + 8;
    const goingUp = to.y < from.y - 8;

    const x1 = portX(from, outByNode.get(edge.from) ?? [edge], edge.id);
    const x2 = portX(to, inByNode.get(edge.to) ?? [edge], edge.id);

    const y1 = goingDown ? from.y + from.height : goingUp ? from.y : from.y + from.height / 2;
    const y2 = goingDown ? to.y : goingUp ? to.y + to.height : to.y + to.height / 2;

    let points: Point[];

    if (Math.abs(x1 - x2) < 6 && !crossSlice) {
      points = [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
      ];
    } else if (goingDown || goingUp) {
      const rawChannelY = goingDown ? from.y + from.height + 14 : from.y - 14;
      const channelY = allocateTrack(rawChannelY, goingDown ? 1 : -1);

      if (crossSlice && Math.abs(y2 - y1) > 130) {
        const targetEntryY = allocateTrack(
          goingDown ? to.y - 14 : to.y + to.height + 14,
          goingDown ? -1 : 1,
        );
        const midX = to.x > from.x ? to.x - 11 : to.x + to.width + 11;
        points = [
          { x: x1, y: y1 },
          { x: x1, y: channelY },
          { x: midX, y: channelY },
          { x: midX, y: targetEntryY },
          { x: x2, y: targetEntryY },
          { x: x2, y: y2 },
        ];
      } else {
        points = [
          { x: x1, y: y1 },
          { x: x1, y: channelY },
          { x: x2, y: channelY },
          { x: x2, y: y2 },
        ];
      }
    } else {
      const channelY = allocateTrack(from.y - 14, -1);
      points = [
        { x: x1, y: from.y },
        { x: x1, y: channelY },
        { x: x2, y: channelY },
        { x: x2, y: to.y },
      ];
    }

    const midPoint = points[Math.floor(points.length / 2)];
    results.push({
      edge,
      palette,
      path: buildRoundedOrthogonalPath(points, 9),
      crossSlice,
      labelPoint: edge.label ? midPoint : undefined,
    });
  }

  return results;
}

export const CausalWires: React.FC<CausalWiresProps> = ({
  model,
  layout,
  screens,
  flowRectsByScreen,
  activeNodeIds,
  activeEdgeIds,
  visitedEdgeIds,
  showAllDomWires,
  isPulsing,
}) => {
  const screenById = React.useMemo(() => {
    const m: Record<string, ResolvedScreenGeometry> = {};
    for (const s of screens) m[s.screen.id] = s;
    return m;
  }, [screens]);

  const routedEdges = React.useMemo(() => routeEventEdges(model, layout), [model, layout]);

  const domWires: {
    id: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    role: "trigger" | "view";
  }[] = [];

  if (showAllDomWires || activeNodeIds) {
    for (const node of model.nodes) {
      const isActiveNode = activeNodeIds ? activeNodeIds.has(node.id) : false;
      if (!showAllDomWires && !isActiveNode) continue;

      const nodeBox = layout.nodes[node.id];
      if (!nodeBox) continue;

      for (const binding of node.domBindings) {
        const geom = screenById[binding.screenId];
        const rect = flowRectsByScreen[binding.screenId]?.[binding.flowId];
        if (!geom || !rect || !rect.visible) continue;

        const chrome = resolveDeviceChrome(
          geom.screen.platform,
          geom.viewport,
          geom.screen.deviceChrome,
        );
        const domWorldX = geom.x + rect.x + rect.width / 2;
        const domWorldY =
          geom.y + SCREEN_HEADER_HEIGHT + SCREEN_CHROME_HEIGHT[chrome] + rect.y + rect.height / 2;

        const nodeAnchorX = nodeBox.x + nodeBox.width / 2;
        const nodeAnchorY = nodeBox.y;

        domWires.push({
          id: `${node.id}:${binding.screenId}:${binding.flowId}`,
          x1: binding.role === "trigger" ? domWorldX : nodeAnchorX,
          y1: binding.role === "trigger" ? domWorldY : nodeAnchorY,
          x2: binding.role === "trigger" ? nodeAnchorX : domWorldX,
          y2: binding.role === "trigger" ? nodeAnchorY : domWorldY,
          role: binding.role,
        });
      }
    }
  }

  return (
    <svg
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: 1,
        height: 1,
        overflow: "visible",
        pointerEvents: "none",
        zIndex: 12,
      }}
    >
      <defs>
        <marker
          id="em-arrow-cmd"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--em-cmd-accent)" />
        </marker>
        <marker
          id="em-arrow-evt"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--em-evt-accent)" />
        </marker>
        <marker
          id="em-arrow-rm"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--em-rm-accent)" />
        </marker>
        <marker
          id="em-arrow-auto"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--em-auto-accent)" />
        </marker>
      </defs>

      {routedEdges.map(({ edge, palette, path, crossSlice, labelPoint }) => {
        const color = EDGE_COLOR[palette];
        const isHighlighted = activeEdgeIds ? activeEdgeIds.has(edge.id) : false;
        const isVisited = visitedEdgeIds ? visitedEdgeIds.has(edge.id) : false;
        const isDimmed = activeEdgeIds !== null && !isHighlighted && !isVisited;

        return (
          <g key={edge.id}>
            <path
              d={path}
              fill="none"
              stroke={color.stroke}
              strokeWidth={isHighlighted ? 2.6 : isVisited ? 2 : 1.55}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={crossSlice && !isHighlighted ? "5 4" : undefined}
              strokeOpacity={
                isDimmed ? 0.1 : isHighlighted ? 1 : isVisited ? 0.65 : crossSlice ? 0.5 : 0.66
              }
              markerEnd={color.marker}
              className={isHighlighted && isPulsing ? "causal-wire-animated" : undefined}
              style={{ transition: "stroke-opacity 180ms ease, stroke-width 180ms ease" }}
            />
            {edge.label && labelPoint && !isDimmed && (
              <g transform={`translate(${labelPoint.x}, ${labelPoint.y})`}>
                <rect
                  x={-24}
                  y={-9}
                  width={48}
                  height={18}
                  rx={9}
                  fill="var(--chrome-solid)"
                  stroke={color.stroke}
                  strokeWidth={1}
                  opacity={0.94}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={color.stroke}
                  fontSize={9.5}
                  fontWeight={600}
                >
                  {edge.label}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {domWires.map((w) => {
        const color = w.role === "trigger" ? "var(--em-cmd-accent)" : "var(--em-rm-accent)";
        const marker = w.role === "trigger" ? "url(#em-arrow-cmd)" : "url(#em-arrow-rm)";
        const midY = (w.y1 + w.y2) / 2;
        const d = `M ${w.x1} ${w.y1} C ${w.x1} ${midY}, ${w.x2} ${midY}, ${w.x2} ${w.y2}`;

        return (
          <g key={w.id}>
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={activeNodeIds ? 2.4 : 1.7}
              strokeOpacity={activeNodeIds ? 0.94 : 0.62}
              markerEnd={marker}
              className={isPulsing || activeNodeIds ? "causal-wire-animated" : undefined}
            />
            <circle cx={w.x1} cy={w.y1} r={4.5} fill={color} stroke="#fff" strokeWidth={1.5} />
          </g>
        );
      })}
    </svg>
  );
};
