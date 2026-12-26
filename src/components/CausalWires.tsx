import React from "react";
import {
  resolveDeviceChrome,
  type DomBinding,
  type EventEdge,
  type EventModel,
  type EventNode,
  type FlowScreen,
  type IframeDomRect,
  type RoutePoint,
  type ViewportId,
} from "@shared/types";
import type { EventBoardLayout } from "@/canvas/eventLayout";
import { SCREEN_CHROME_HEIGHT, SCREEN_HEADER_HEIGHT } from "./ScreenFrame";

export interface ResolvedScreenGeometry {
  screen: FlowScreen;
  x: number;
  y: number;
  viewport: ViewportId;
}

export interface FocusedDomWire {
  nodeId: string;
  binding: DomBinding;
}

interface CausalWiresProps {
  model: EventModel;
  layout: EventBoardLayout;
  routedEdges?: Record<string, RoutePoint[]>;
  screens: ResolvedScreenGeometry[];
  flowRectsByScreen: Record<string, Record<string, IframeDomRect>>;
  activeEdgeIds: Set<string> | null;
  visitedEdgeIds?: Set<string> | null;
  focusedDomWires: FocusedDomWire[];
  showRestingEdges: boolean;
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

function buildRoundedOrthogonalPath(rawPoints: RoutePoint[], radius = 10): string {
  const pts: RoutePoint[] = [];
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

function findLongestSegmentMidpoint(points: RoutePoint[]): RoutePoint | undefined {
  if (points.length < 2) return undefined;
  let bestLen = -1;
  let best: RoutePoint = {
    x: (points[0].x + points[1].x) / 2,
    y: (points[0].y + points[1].y) / 2,
  };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > bestLen) {
      bestLen = len;
      best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  }
  return best;
}

interface RenderedEdge {
  edge: EventEdge;
  palette: EdgePaletteKey;
  path: string;
  crossSlice: boolean;
  labelPoint?: RoutePoint;
}

function resolveRenderedEdges(
  model: EventModel,
  layout: EventBoardLayout,
  routedEdges?: Record<string, RoutePoint[]>,
): RenderedEdge[] {
  const results: RenderedEdge[] = [];
  const scale = layout.scale;

  for (const edge of model.edges) {
    const from = layout.nodes[edge.from];
    const to = layout.nodes[edge.to];
    if (!from || !to) continue;

    const palette = edgePaletteFor(from.node, edge);
    const crossSlice = from.node.sliceId !== to.node.sliceId;
    const basePoints = routedEdges?.[edge.id];

    const points: RoutePoint[] =
      basePoints && basePoints.length >= 2
        ? basePoints.map((pt) => ({
            x: model.x + pt.x * scale,
            y: model.y + pt.y * scale,
          }))
        : [
            { x: from.x + from.width / 2, y: from.y + from.height / 2 },
            { x: to.x + to.width / 2, y: to.y + to.height / 2 },
          ];

    results.push({
      edge,
      palette,
      path: buildRoundedOrthogonalPath(points, 9 * scale),
      crossSlice,
      labelPoint: edge.label ? findLongestSegmentMidpoint(points) : undefined,
    });
  }

  return results;
}

export const CausalWires: React.FC<CausalWiresProps> = ({
  model,
  layout,
  routedEdges,
  screens,
  flowRectsByScreen,
  activeEdgeIds,
  visitedEdgeIds,
  focusedDomWires,
  showRestingEdges,
}) => {
  const screenById = React.useMemo(() => {
    const m: Record<string, ResolvedScreenGeometry> = {};
    for (const s of screens) m[s.screen.id] = s;
    return m;
  }, [screens]);

  const renderedEdges = React.useMemo(
    () => resolveRenderedEdges(model, layout, routedEdges),
    [model, layout, routedEdges],
  );

  const domWires: {
    id: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    role: "trigger" | "view";
  }[] = [];

  const seenWire = new Set<string>();
  for (const item of focusedDomWires) {
    const nodeBox = layout.nodes[item.nodeId];
    const geom = screenById[item.binding.screenId];
    const rect = flowRectsByScreen[item.binding.screenId]?.[item.binding.flowId];
    if (!nodeBox || !geom || !rect || !rect.visible) continue;

    const id = `${item.nodeId}:${item.binding.screenId}:${item.binding.flowId}`;
    if (seenWire.has(id)) continue;
    seenWire.add(id);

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
      id,
      x1: item.binding.role === "trigger" ? domWorldX : nodeAnchorX,
      y1: item.binding.role === "trigger" ? domWorldY : nodeAnchorY,
      x2: item.binding.role === "trigger" ? nodeAnchorX : domWorldX,
      y2: item.binding.role === "trigger" ? nodeAnchorY : domWorldY,
      role: item.binding.role,
    });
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

      {(showRestingEdges || activeEdgeIds !== null) &&
        renderedEdges.map(({ edge, palette, path, crossSlice, labelPoint }) => {
          const isHighlighted = activeEdgeIds ? activeEdgeIds.has(edge.id) : false;
          const isVisited = visitedEdgeIds ? visitedEdgeIds.has(edge.id) : false;
          const isDimmed = activeEdgeIds !== null && !isHighlighted && !isVisited;

          if (!showRestingEdges && !isHighlighted && !isVisited) {
            return null;
          }

          const color = EDGE_COLOR[palette];

          return (
            <g key={edge.id}>
              <path
                d={path}
                fill="none"
                stroke={color.stroke}
                strokeWidth={isHighlighted ? 2.5 : isVisited ? 1.9 : 1.55}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={!isHighlighted && crossSlice ? "5 4" : undefined}
                strokeOpacity={
                  isHighlighted ? 0.96 : isVisited ? 0.5 : isDimmed ? 0.1 : crossSlice ? 0.36 : 0.48
                }
                markerEnd={color.marker}
                className={isHighlighted ? "causal-wire-animated" : undefined}
                style={{ transition: "stroke-opacity 160ms ease, stroke-width 160ms ease" }}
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
              strokeWidth={2.5}
              strokeOpacity={0.96}
              markerEnd={marker}
              className="causal-wire-animated"
            />
            <circle cx={w.x1} cy={w.y1} r={4.5} fill={color} stroke="#fff" strokeWidth={1.5} />
          </g>
        );
      })}
    </svg>
  );
};
