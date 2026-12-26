import React from "react";
import {
  AlertTriangle,
  Cog,
  Expand,
  Eye,
  Flame,
  Link2,
  MessageSquare,
  Play,
  ScanEye,
  Zap,
} from "lucide-react";
import type {
  EventHotspot,
  EventModel,
  EventNode,
  EventNodeKind,
  FlowComment,
} from "@shared/types";
import type { EventBoardLayout } from "@/canvas/eventLayout";

export type ResizeCorner = "nw" | "ne" | "sw" | "se";

interface EventModelBoardProps {
  model: EventModel;
  layout: EventBoardLayout;
  comments: FlowComment[];
  isSelected: boolean;
  xray: boolean;
  isCommentMode: boolean;
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  activeNodeIds: Set<string> | null;
  visitedNodeIds?: Set<string> | null;
  pulsingNodeIds: Set<string>;
  onSelectBoard: () => void;
  onDragBoardStart: (e: React.PointerEvent) => void;
  onResizeBoardStart: (e: React.PointerEvent, corner: ResizeCorner) => void;
  onFocusBoard: () => void;
  onToggleXRay: () => void;
  onSelectNode: (nodeId: string) => void;
  onCommentNode: (node: EventNode) => void;
  onSelectHotspot: (hotspot: EventHotspot) => void;
  onHoverNode: (nodeId: string | null) => void;
  onStartWalkthrough: (nodeId: string) => void;
}

const KIND_META: Record<
  EventNodeKind,
  {
    label: string;
    bg: string;
    border: string;
    accent: string;
    ink: string;
    Icon: React.ComponentType<{ size?: number }>;
  }
> = {
  command: {
    label: "命令",
    bg: "var(--em-cmd-bg)",
    border: "var(--em-cmd-border)",
    accent: "var(--em-cmd-accent)",
    ink: "var(--em-cmd-ink)",
    Icon: Zap,
  },
  event: {
    label: "事件",
    bg: "var(--em-evt-bg)",
    border: "var(--em-evt-border)",
    accent: "var(--em-evt-accent)",
    ink: "var(--em-evt-ink)",
    Icon: Flame,
  },
  read_model: {
    label: "视图",
    bg: "var(--em-rm-bg)",
    border: "var(--em-rm-border)",
    accent: "var(--em-rm-accent)",
    ink: "var(--em-rm-ink)",
    Icon: Eye,
  },
  automation: {
    label: "自动化",
    bg: "var(--em-auto-bg)",
    border: "var(--em-auto-border)",
    accent: "var(--em-auto-accent)",
    ink: "var(--em-auto-ink)",
    Icon: Cog,
  },
};

export const EventModelBoard: React.FC<EventModelBoardProps> = ({
  model,
  layout,
  comments,
  isSelected,
  xray,
  isCommentMode,
  selectedNodeId,
  hoveredNodeId,
  activeNodeIds,
  visitedNodeIds,
  pulsingNodeIds,
  onSelectBoard,
  onDragBoardStart,
  onResizeBoardStart,
  onFocusBoard,
  onToggleXRay,
  onSelectNode,
  onCommentNode,
  onSelectHotspot,
  onHoverNode,
  onStartWalkthrough,
}) => {
  const orderedSlices = model.slices.toSorted((a, b) => a.order - b.order);
  const hotspots = model.hotspots ?? [];
  const scale = layout.scale;
  const labelColW = Math.round(116 * scale);
  const headerH = Math.round(44 * scale);

  const commentCountByNode = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of comments) {
      if (c.targetType === "event_node" && c.eventNodeId && c.status === "open") {
        map[c.eventNodeId] = (map[c.eventNodeId] ?? 0) + 1;
      }
    }
    return map;
  }, [comments]);

  const commentCountByHotspot = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of comments) {
      if (c.targetType === "hotspot" && c.hotspotId && c.status === "open") {
        map[c.hotspotId] = (map[c.hotspotId] ?? 0) + 1;
      }
    }
    return map;
  }, [comments]);

  const topLanes: {
    key: string;
    title: string;
    y: number;
    h: number;
    tint?: string;
    accent?: string;
  }[] = [
    {
      key: "automation",
      title: "自动化",
      y: layout.laneY.automation - model.y,
      h: layout.laneHeight.automation,
      tint: "color-mix(in oklch, var(--em-auto-bg) 24%, transparent)",
      accent: "var(--em-auto-accent)",
    },
    {
      key: "command",
      title: "命令",
      y: layout.laneY.command - model.y,
      h: layout.laneHeight.command,
      accent: "var(--em-cmd-accent)",
    },
    {
      key: "read_model",
      title: "视图",
      y: layout.laneY.read_model - model.y,
      h: layout.laneHeight.read_model,
      tint: "color-mix(in oklch, var(--chrome-hover) 38%, transparent)",
      accent: "var(--em-rm-accent)",
    },
  ];

  return (
    <div
      style={{
        position: "absolute",
        left: model.x,
        top: model.y,
        width: layout.width,
        height: layout.height,
        isolation: "isolate",
        zIndex: isSelected ? 10 : 3,
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelectBoard();
      }}
    >
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelectBoard();
          onDragBoardStart(e);
        }}
        style={{
          position: "absolute",
          left: 0,
          top: -36,
          width: layout.width,
          height: 30,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "move",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "4px 10px",
            borderRadius: 8,
            background: isSelected ? "var(--brand)" : "transparent",
            color: isSelected ? "var(--brand-fg)" : "var(--ink)",
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            transition: "background 140ms ease, color 140ms ease",
          }}
        >
          <span>事件建模</span>
          <span className="tabular" style={{ fontSize: 11, opacity: isSelected ? 0.85 : 0.55 }}>
            {model.slices.length} 切片 · {model.nodes.length} 节点
          </span>
        </div>
      </div>

      <div
        style={{
          position: "relative",
          width: layout.width,
          height: layout.height,
          borderRadius: 14,
          background: "var(--chrome-solid)",
          border: isSelected ? "2px solid var(--brand)" : "1px solid var(--chrome-border)",
          boxShadow: isSelected
            ? "0 0 0 4px color-mix(in oklch, var(--brand) 14%, transparent), var(--frame-shadow)"
            : "var(--chrome-shadow)",
          overflow: "hidden",
          transition: "border-color 140ms ease, box-shadow 140ms ease",
        }}
      >
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onSelectBoard();
            onDragBoardStart(e);
          }}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: "100%",
            height: headerH,
            cursor: "move",
            zIndex: 0,
          }}
        />

        {topLanes.map((lane) => (
          <div
            key={lane.key}
            style={{
              position: "absolute",
              left: 0,
              top: lane.y,
              width: "100%",
              height: lane.h,
              borderTop: "1px solid var(--chrome-border)",
              background: lane.tint ?? "transparent",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                width: labelColW,
                height: "100%",
                padding: "0 14px",
                borderRight: "1px solid var(--chrome-border)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: lane.accent ?? "var(--ink-secondary)",
                }}
              >
                {lane.title}
              </span>
            </div>
          </div>
        ))}

        {layout.eventStreams.map((stream, idx) => (
          <div
            key={stream.name}
            style={{
              position: "absolute",
              left: 0,
              top: stream.y - model.y,
              width: "100%",
              height: stream.height,
              borderTop:
                idx === 0 ? "1.5px solid var(--em-evt-border)" : "1px dashed var(--chrome-border)",
              background:
                idx % 2 === 0
                  ? "color-mix(in oklch, var(--em-evt-bg) 22%, transparent)"
                  : "color-mix(in oklch, var(--em-evt-bg) 11%, transparent)",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                width: labelColW,
                height: "100%",
                padding: "0 14px",
                borderRight: "1px solid var(--chrome-border)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--em-evt-accent)" }}>
                {stream.name.replace(/流$/, "")}
              </span>
            </div>
          </div>
        ))}

        {orderedSlices.map((slice) => {
          const box = layout.slices[slice.id];
          if (!box) return null;
          const firstCmd = model.nodes.find((n) => n.sliceId === slice.id && n.kind === "command");

          return (
            <div
              key={slice.id}
              style={{
                position: "absolute",
                left: box.x - model.x,
                top: 0,
                width: box.width,
                height: box.height,
                borderRight:
                  "1px dashed color-mix(in oklch, var(--chrome-border) 85%, transparent)",
                pointerEvents: "none",
              }}
            >
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectBoard();
                  onDragBoardStart(e);
                }}
                style={{
                  position: "relative",
                  zIndex: 3,
                  height: headerH,
                  padding: "0 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  pointerEvents: "auto",
                  cursor: "move",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    className="mono tabular"
                    style={{
                      fontSize: Math.round(10.5 * Math.max(0.9, scale)),
                      fontWeight: 600,
                      color: "var(--ink-muted)",
                      background: "var(--chrome-hover)",
                      padding: "2px 6px",
                      borderRadius: 5,
                    }}
                  >
                    0{slice.order}
                  </span>
                  <span
                    style={{
                      fontSize: Math.round(12.5 * Math.max(0.92, scale)),
                      fontWeight: 600,
                      color: "var(--ink)",
                    }}
                  >
                    {slice.title}
                  </span>
                </div>

                {firstCmd && (
                  <button
                    type="button"
                    className="icon-btn"
                    data-tip="分步演示"
                    data-tip-side="bottom"
                    style={{ width: 26, height: 26, color: "var(--brand)" }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartWalkthrough(firstCmd.id);
                    }}
                  >
                    <Play size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {model.nodes.map((node: EventNode) => {
          const box = layout.nodes[node.id];
          if (!box) return null;
          const meta = KIND_META[node.kind];
          const Icon = meta.Icon;
          const isNodeSelected = selectedNodeId === node.id;
          const isHovered = hoveredNodeId === node.id;
          const isPulsing = pulsingNodeIds.has(node.id);
          const isActive = activeNodeIds !== null && activeNodeIds.has(node.id);
          const isVisited = visitedNodeIds != null && visitedNodeIds.has(node.id);
          const isDimmed = activeNodeIds !== null && !isActive && !isVisited;
          const openComments = commentCountByNode[node.id] ?? 0;

          return (
            <button
              key={node.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isCommentMode) {
                  onCommentNode(node);
                } else {
                  onSelectNode(node.id);
                }
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseEnter={() => onHoverNode(node.id)}
              onMouseLeave={() => onHoverNode(null)}
              className={isPulsing ? "em-card-pulsing" : undefined}
              style={{
                position: "absolute",
                left: box.x - model.x,
                top: box.y - model.y,
                width: box.width,
                height: box.height,
                borderRadius: 10,
                padding: "8px 10px",
                textAlign: "left",
                cursor: isCommentMode ? "crosshair" : "pointer",
                background: meta.bg,
                border:
                  isNodeSelected || isPulsing
                    ? `2px solid ${meta.accent}`
                    : isHovered || isActive
                      ? `1.5px solid ${meta.accent}`
                      : `1px solid ${meta.border}`,
                boxShadow:
                  isNodeSelected || isPulsing
                    ? `0 0 0 3px color-mix(in oklch, ${meta.accent} 24%, transparent), 0 6px 16px rgba(0,0,0,0.09)`
                    : isHovered
                      ? "0 6px 14px rgba(0,0,0,0.08)"
                      : "0 1px 2px rgba(0,0,0,0.04)",
                opacity: isDimmed ? 0.24 : isVisited && !isActive ? 0.72 : 1,
                transform:
                  isHovered || isNodeSelected || isPulsing ? "translateY(-1px)" : "translateY(0)",
                transition:
                  "opacity 200ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms ease, box-shadow 140ms ease",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                zIndex: isPulsing ? 8 : isNodeSelected ? 6 : isHovered ? 5 : 2,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.02em",
                    color: meta.accent,
                  }}
                >
                  <Icon size={11} />
                  {meta.label}
                </span>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    color: meta.ink,
                    opacity: 0.74,
                  }}
                >
                  {node.domBindings.length > 0 && (
                    <span
                      style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 10 }}
                    >
                      <Link2 size={10} />
                    </span>
                  )}
                  {openComments > 0 && (
                    <span
                      className="tabular"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 2,
                        fontSize: 10,
                        color: "var(--brand)",
                      }}
                    >
                      <MessageSquare size={10} />
                      {openComments}
                    </span>
                  )}
                </div>
              </div>

              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  letterSpacing: "-0.01em",
                  color: meta.ink,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {node.title}
              </div>

              <div
                className="mono tabular"
                style={{
                  fontSize: 10,
                  color: meta.ink,
                  opacity: 0.64,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {node.fields.length > 0
                  ? node.fields
                      .slice(0, 2)
                      .map((f) => f.name)
                      .join(" · ")
                  : (node.aggregate ?? "")}
              </div>
            </button>
          );
        })}

        {hotspots.map((hs) => {
          const targetBox = layout.nodes[hs.targetNodeId];
          if (!targetBox) return null;
          const isDimmed =
            activeNodeIds !== null &&
            !activeNodeIds.has(hs.targetNodeId) &&
            !visitedNodeIds?.has(hs.targetNodeId);
          const replyCount = commentCountByHotspot[hs.id] ?? 0;

          return (
            <button
              key={hs.id}
              type="button"
              data-tip={hs.question}
              onClick={(e) => {
                e.stopPropagation();
                onSelectHotspot(hs);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                position: "absolute",
                left: targetBox.x - model.x + targetBox.width - 116,
                top: targetBox.y - model.y - 16,
                maxWidth: 132,
                padding: "3px 8px",
                borderRadius: 7,
                border: "1.5px solid oklch(0.60 0.22 354)",
                background: "oklch(0.96 0.045 352)",
                color: "oklch(0.36 0.16 354)",
                fontSize: 10,
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                cursor: "pointer",
                transform: "rotate(-1.5deg)",
                boxShadow: "0 3px 10px oklch(0.55 0.2 354 / 0.18)",
                opacity: isDimmed ? 0.25 : 1,
                zIndex: 9,
                whiteSpace: "nowrap",
                transition: "transform 140ms ease, opacity 180ms ease",
              }}
            >
              <AlertTriangle size={11} style={{ color: "oklch(0.58 0.22 354)", flexShrink: 0 }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{hs.title}</span>
              {replyCount > 0 && (
                <span
                  className="tabular"
                  style={{
                    background: "oklch(0.58 0.22 354)",
                    color: "#fff",
                    borderRadius: 999,
                    padding: "0 4px",
                    fontSize: 9,
                  }}
                >
                  {replyCount}
                </span>
              )}
            </button>
          );
        })}

        {(
          [
            { corner: "nw", style: { left: 0, top: 0, cursor: "nwse-resize" } },
            { corner: "ne", style: { right: 0, top: 0, cursor: "nesw-resize" } },
            { corner: "sw", style: { left: 0, bottom: 0, cursor: "nesw-resize" } },
            { corner: "se", style: { right: 0, bottom: 0, cursor: "nwse-resize" } },
          ] as { corner: ResizeCorner; style: React.CSSProperties }[]
        ).map(({ corner, style }) => (
          <div
            key={corner}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelectBoard();
              onResizeBoardStart(e, corner);
            }}
            style={{
              position: "absolute",
              width: 18,
              height: 18,
              display: "grid",
              placeItems: "center",
              zIndex: 18,
              ...style,
            }}
          >
            {corner === "se" && (
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                <path
                  d="M10.5 3.5L3.5 10.5M10.5 7.5L7.5 10.5"
                  stroke="var(--ink-muted)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        ))}
      </div>

      {isSelected && (
        <div
          className="chrome-surface"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            left: layout.width + 12,
            top: 0,
            padding: 5,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            zIndex: 25,
          }}
        >
          <button
            type="button"
            className="icon-btn"
            data-tip="聚焦画板 (⇧2)"
            data-tip-side="right"
            onClick={onFocusBoard}
          >
            <Expand size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${xray ? "is-brand" : ""}`}
            data-tip="流程透视 (X)"
            data-tip-side="right"
            onClick={onToggleXRay}
          >
            <ScanEye size={16} />
          </button>
        </div>
      )}
    </div>
  );
};
