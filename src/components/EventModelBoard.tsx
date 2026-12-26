import React from "react";
import {
  CheckCircle2,
  Cog,
  Eye,
  Flame,
  Link2,
  MessageSquare,
  Play,
  Plus,
  Zap,
} from "lucide-react";
import type { EventModel, EventNode, EventNodeKind, FlowComment } from "@shared/types";
import type { EventBoardLayout } from "@/canvas/eventLayout";

interface EventModelBoardProps {
  model: EventModel;
  layout: EventBoardLayout;
  comments: FlowComment[];
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  activeNodeIds: Set<string> | null;
  visitedNodeIds?: Set<string> | null;
  pulsingNodeIds: Set<string>;
  onDragBoardStart: (e: React.PointerEvent) => void;
  onSelectNode: (nodeId: string) => void;
  onHoverNode: (nodeId: string | null) => void;
  onStartWalkthrough: (nodeId: string) => void;
  onAddNode: (sliceId: string, kind: EventNodeKind) => void;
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
  selectedNodeId,
  hoveredNodeId,
  activeNodeIds,
  visitedNodeIds,
  pulsingNodeIds,
  onDragBoardStart,
  onSelectNode,
  onHoverNode,
  onStartWalkthrough,
  onAddNode,
}) => {
  const orderedSlices = [...model.slices].sort((a, b) => a.order - b.order);

  const commentCountByNode = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of comments) {
      if (c.targetType === "event_node" && c.eventNodeId && c.status === "open") {
        map[c.eventNodeId] = (map[c.eventNodeId] ?? 0) + 1;
      }
    }
    return map;
  }, [comments]);

  const topLanes: { key: string; title: string; subtitle: string; y: number; h: number; tint?: string; accent?: string }[] = [
    {
      key: "automation",
      title: "自动化",
      subtitle: "系统处理器 ⚙",
      y: layout.laneY.automation - model.y,
      h: layout.laneHeight.automation,
      tint: "color-mix(in oklch, var(--em-auto-bg) 28%, transparent)",
      accent: "var(--em-auto-accent)",
    },
    {
      key: "command",
      title: "命令层",
      subtitle: "写入意图 · 蓝",
      y: layout.laneY.command - model.y,
      h: layout.laneHeight.command,
      accent: "var(--em-cmd-accent)",
    },
    {
      key: "read_model",
      title: "视图层",
      subtitle: "状态投影 · 绿",
      y: layout.laneY.read_model - model.y,
      h: layout.laneHeight.read_model,
      tint: "color-mix(in oklch, var(--chrome-hover) 40%, transparent)",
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
        zIndex: 3,
      }}
    >
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onDragBoardStart(e);
        }}
        style={{
          position: "absolute",
          left: 0,
          top: -34,
          height: 28,
          display: "flex",
          alignItems: "center",
          gap: 10,
          cursor: "move",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: "-0.01em", color: "var(--ink)" }}>
          标准事件建模时间轴
        </span>
        <span className="tabular" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
          {model.slices.length} 个切片 · {layout.eventStreams.length} 条事件流 · {model.nodes.length} 个节点
        </span>
      </div>

      <div
        style={{
          position: "relative",
          width: layout.width,
          height: layout.height,
          borderRadius: 16,
          background: "var(--chrome-solid)",
          border: "1px solid var(--chrome-border)",
          boxShadow: "var(--chrome-shadow)",
          overflow: "hidden",
        }}
      >
        {/* 上三层标准泳道：自动化 / 命令层 / 视图层 */}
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
                width: 124,
                height: "100%",
                padding: "10px 12px",
                borderRight: "1px solid var(--chrome-border)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 2,
              }}
            >
              <span style={{ fontSize: 11.5, fontWeight: 650, color: lane.accent ?? "var(--ink-secondary)" }}>
                {lane.title}
              </span>
              <span style={{ fontSize: 10, color: "var(--ink-muted)" }}>{lane.subtitle}</span>
            </div>
          </div>
        ))}

        {/* 底层领域事件多条水平事件流子泳道 */}
        {layout.eventStreams.map((stream, idx) => (
          <div
            key={stream.name}
            style={{
              position: "absolute",
              left: 0,
              top: stream.y - model.y,
              width: "100%",
              height: stream.height,
              borderTop: idx === 0 ? "1.5px solid var(--em-evt-border)" : "1px dashed var(--chrome-border)",
              background:
                idx % 2 === 0
                  ? "color-mix(in oklch, var(--em-evt-bg) 24%, transparent)"
                  : "color-mix(in oklch, var(--em-evt-bg) 12%, transparent)",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                width: 124,
                height: "100%",
                padding: "10px 12px",
                borderRight: "1px solid var(--chrome-border)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 2,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 650, color: "var(--em-evt-accent)" }}>
                {stream.name}
              </span>
              <span style={{ fontSize: 9.5, color: "var(--ink-muted)" }}>领域事件流 · 橙</span>
            </div>
          </div>
        ))}

        {/* 垂直时间切片列 */}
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
                borderRight: "1px dashed color-mix(in oklch, var(--chrome-border) 85%, transparent)",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  height: 44,
                  padding: "0 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  pointerEvents: "auto",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    className="mono tabular"
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: "var(--ink-muted)",
                      background: "var(--chrome-hover)",
                      padding: "2px 6px",
                      borderRadius: 5,
                    }}
                  >
                    0{slice.order}
                  </span>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>
                    {slice.title}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                  {firstCmd && (
                    <button
                      type="button"
                      className="icon-btn"
                      data-tip={`分步推演「${slice.title}」`}
                      style={{ width: 24, height: 24, color: "var(--brand)" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartWalkthrough(firstCmd.id);
                      }}
                    >
                      <Play size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    data-tip={`在「${slice.title}」新增节点`}
                    style={{ width: 24, height: 24 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddNode(slice.id, "event");
                    }}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {/* 事件建模卡片 */}
        {model.nodes.map((node: EventNode) => {
          const box = layout.nodes[node.id];
          if (!box) return null;
          const meta = KIND_META[node.kind];
          const Icon = meta.Icon;
          const isSelected = selectedNodeId === node.id;
          const isHovered = hoveredNodeId === node.id;
          const isPulsing = pulsingNodeIds.has(node.id);
          const isActive = activeNodeIds !== null && activeNodeIds.has(node.id);
          const isVisited = visitedNodeIds != null && visitedNodeIds.has(node.id);
          const isDimmed = activeNodeIds !== null && !isActive && !isVisited;
          const openComments = commentCountByNode[node.id] ?? 0;
          const approvedGwt = node.gwt.filter((g) => g.status === "approved").length;

          return (
            <button
              key={node.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectNode(node.id);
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
                cursor: "pointer",
                background: meta.bg,
                border:
                  isSelected || isPulsing
                    ? `2px solid ${meta.accent}`
                    : isHovered || isActive
                      ? `1.5px solid ${meta.accent}`
                      : `1px solid ${meta.border}`,
                boxShadow:
                  isSelected || isPulsing
                    ? `0 0 0 3px color-mix(in oklch, ${meta.accent} 24%, transparent), 0 6px 16px rgba(0,0,0,0.09)`
                    : isHovered
                      ? "0 6px 14px rgba(0,0,0,0.08)"
                      : "0 1px 2px rgba(0,0,0,0.04)",
                opacity: isDimmed ? 0.24 : isVisited && !isActive ? 0.72 : 1,
                transform: isHovered || isSelected || isPulsing ? "translateY(-1px)" : "translateY(0)",
                transition:
                  "opacity 200ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms ease, box-shadow 140ms ease",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                zIndex: isPulsing ? 8 : isSelected ? 6 : isHovered ? 5 : 2,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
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

                <div style={{ display: "flex", alignItems: "center", gap: 5, color: meta.ink, opacity: 0.74 }}>
                  {node.domBindings.length > 0 && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 10 }}>
                      <Link2 size={10} />
                    </span>
                  )}
                  {node.gwt.length > 0 && (
                    <span className="tabular" style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 10 }}>
                      <CheckCircle2 size={10} />
                      {approvedGwt}/{node.gwt.length}
                    </span>
                  )}
                  {openComments > 0 && (
                    <span className="tabular" style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 10, color: "var(--brand)" }}>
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
                  : node.aggregate ?? "领域"}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
