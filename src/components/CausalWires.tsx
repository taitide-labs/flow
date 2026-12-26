import React from "react";
import type { EventModel, FlowScreen, IframeDomRect } from "@shared/types";
import type { EventBoardLayout } from "@/canvas/eventLayout";
import { SCREEN_CHROME_HEIGHT, SCREEN_HEADER_HEIGHT } from "./ScreenFrame";

interface CausalWiresProps {
  model: EventModel;
  layout: EventBoardLayout;
  screens: FlowScreen[];
  flowRectsByScreen: Record<string, Record<string, IframeDomRect>>;
  activeNodeIds: Set<string> | null;
  activeEdgeIds: Set<string> | null;
  showAllDomWires: boolean;
  isPulsing: boolean;
}

function edgePath(x1: number, y1: number, x2: number, y2: number, crossSlice: boolean): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (crossSlice) {
    // Route cross-slice edges gracefully through the horizontal lane gutter so they never collide with card labels
    const gutterOffset = dy >= 0 ? 48 : -48;
    const midY = (y1 + y2) / 2 + gutterOffset;
    return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
  }
  if (Math.abs(dy) < 24) {
    const cx = Math.max(36, Math.abs(dx) * 0.45);
    return `M ${x1} ${y1} C ${x1 + Math.sign(dx || 1) * cx} ${y1}, ${x2 - Math.sign(dx || 1) * cx} ${y2}, ${x2} ${y2}`;
  }
  const cy = Math.max(32, Math.abs(dy) * 0.5);
  return `M ${x1} ${y1} C ${x1} ${y1 + Math.sign(dy) * cy}, ${x2} ${y2 - Math.sign(dy) * cy}, ${x2} ${y2}`;
}

export const CausalWires: React.FC<CausalWiresProps> = ({
  model,
  layout,
  screens,
  flowRectsByScreen,
  activeNodeIds,
  activeEdgeIds,
  showAllDomWires,
  isPulsing,
}) => {
  const screenById = React.useMemo(() => {
    const m: Record<string, FlowScreen> = {};
    for (const s of screens) m[s.id] = s;
    return m;
  }, [screens]);

  // Compute live DOM -> Event Model wires when active or X-Ray is enabled
  const domWires: {
    id: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    role: "trigger" | "view";
    highlighted: boolean;
  }[] = [];

  if (showAllDomWires || activeNodeIds) {
    for (const node of model.nodes) {
      const isActiveNode = activeNodeIds ? activeNodeIds.has(node.id) : false;
      if (!showAllDomWires && !isActiveNode) continue;

      const nodeBox = layout.nodes[node.id];
      if (!nodeBox) continue;

      for (const binding of node.domBindings) {
        const screen = screenById[binding.screenId];
        const rect = flowRectsByScreen[binding.screenId]?.[binding.flowId];
        if (!screen || !rect || !rect.visible) continue;

        const domWorldX = screen.x + rect.x + rect.width / 2;
        const domWorldY =
          screen.y +
          SCREEN_HEADER_HEIGHT +
          SCREEN_CHROME_HEIGHT[screen.deviceChrome] +
          rect.y +
          rect.height / 2;

        const nodeAnchorX = nodeBox.x + nodeBox.width / 2;
        const nodeAnchorY = nodeBox.y;

        domWires.push({
          id: `${node.id}:${binding.screenId}:${binding.flowId}`,
          x1: binding.role === "trigger" ? domWorldX : nodeAnchorX,
          y1: binding.role === "trigger" ? domWorldY : nodeAnchorY,
          x2: binding.role === "trigger" ? nodeAnchorX : domWorldX,
          y2: binding.role === "trigger" ? nodeAnchorY : domWorldY,
          role: binding.role,
          highlighted: isActiveNode || showAllDomWires,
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
        <marker id="em-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--ink-muted)" opacity="0.55" />
        </marker>
        <marker id="em-arrow-cmd" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--em-cmd-accent)" />
        </marker>
        <marker id="em-arrow-view" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--em-rm-accent)" />
        </marker>
        <marker id="em-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--brand)" />
        </marker>
      </defs>

      {/* Intra-Event-Model edges */}
      {model.edges.map((edge) => {
        const from = layout.nodes[edge.from];
        const to = layout.nodes[edge.to];
        if (!from || !to) return null;

        const sameRow = Math.abs(from.y - to.y) < 20;
        const goingDown = to.y > from.y;

        const x1 = sameRow
          ? to.x > from.x
            ? from.x + from.width
            : from.x
          : from.x + from.width / 2;
        const y1 = sameRow
          ? from.y + from.height / 2
          : goingDown
            ? from.y + from.height
            : from.y;

        const x2 = sameRow
          ? to.x > from.x
            ? to.x
            : to.x + to.width
          : to.x + to.width / 2;
        const y2 = sameRow
          ? to.y + to.height / 2
          : goingDown
            ? to.y
            : to.y + to.height;

        const isHighlighted = activeEdgeIds ? activeEdgeIds.has(edge.id) : false;
        const isDimmed = activeEdgeIds !== null && !isHighlighted;
        const crossSlice = from.node.sliceId !== to.node.sliceId;

        const stroke = isHighlighted ? "var(--brand)" : "var(--ink-muted)";

        return (
          <g key={edge.id}>
            <path
              d={edgePath(x1, y1, x2, y2, crossSlice)}
              fill="none"
              stroke={stroke}
              strokeWidth={isHighlighted ? 2.2 : 1.25}
              strokeDasharray={crossSlice && !isHighlighted ? "4 4" : undefined}
              strokeOpacity={isDimmed ? 0.12 : isHighlighted ? 0.92 : crossSlice ? 0.34 : 0.45}
              markerEnd={isHighlighted ? "url(#em-arrow-active)" : "url(#em-arrow-muted)"}
              className={isHighlighted && isPulsing ? "causal-wire-animated" : undefined}
              style={{ transition: "stroke-opacity 180ms ease, stroke-width 180ms ease" }}
            />
          </g>
        );
      })}

      {/* Cross-Layer Live DOM <-> Event Modeling Causal Wires */}
      {domWires.map((w) => {
        const color = w.role === "trigger" ? "var(--em-cmd-accent)" : "var(--em-rm-accent)";
        const marker = w.role === "trigger" ? "url(#em-arrow-cmd)" : "url(#em-arrow-view)";
        const midY = (w.y1 + w.y2) / 2;
        const d = `M ${w.x1} ${w.y1} C ${w.x1} ${midY}, ${w.x2} ${midY}, ${w.x2} ${w.y2}`;

        return (
          <g key={w.id}>
            <path
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={activeNodeIds ? 2.2 : 1.6}
              strokeOpacity={activeNodeIds ? 0.88 : 0.55}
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
