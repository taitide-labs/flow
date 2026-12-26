import React from "react";
import {
  CheckCircle2,
  Cog,
  Eye,
  Flame,
  Link2,
  MessageSquare,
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
  pulsingNodeIds: Set<string>;
  onDragBoardStart: (e: React.PointerEvent) => void;
  onSelectNode: (nodeId: string) => void;
  onHoverNode: (nodeId: string | null) => void;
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
  pulsingNodeIds,
  onDragBoardStart,
  onSelectNode,
  onHoverNode,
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

  const laneRows: { key: "interface" | "automation" | "event"; title: string; subtitle: string; y: number; h: number }[] = [
    { key: "interface", title: "命令 / 视图", subtitle: "界面交互边界", y: layout.laneY.interface - model.y, h: layout.laneHeight.interface },
    { key: "automation", title: "自动化", subtitle: "策略与执行循环", y: layout.laneY.automation - model.y, h: layout.laneHeight.automation },
    { key: "event", title: "领域事件", subtitle: "不可变事实流", y: layout.laneY.event - model.y, h: layout.laneHeight.event },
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
          事件建模时间轴
        </span>
        <span className="tabular" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
          {model.slices.length} 个切片 · {model.nodes.length} 个节点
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
        {/* 泳道标签 */}
        {laneRows.map((lane, idx) => (
          <div
            key={lane.key}
            style={{
              position: "absolute",
              left: 0,
              top: lane.y,
              width: "100%",
              height: lane.h,
              borderTop: "1px solid var(--chrome-border)",
              background:
                idx === 1 ? "color-mix(in oklch, var(--chrome-hover) 45%, transparent)" : "transparent",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                width: 112,
                height: "100%",
                padding: "12px 12px",
                borderRight: "1px solid var(--chrome-border)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 2,
              }}
            >
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-secondary)" }}>
                {lane.title}
              </span>
              <span style={{ fontSize: 10, color: "var(--ink-muted)" }}>{lane.subtitle}</span>
            </div>
          </div>
        ))}

        {/* 垂直切片列 */}
        {orderedSlices.map((slice) => {
          const box = layout.slices[slice.id];
          if (!box) return null;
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
                  padding: "0 16px",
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
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  title={`在「${slice.title}」中新增节点`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddNode(slice.id, "event");
                  }}
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          );
        })}

        {/* 事件建模便签卡片 */}
        {model.nodes.map((node: EventNode) => {
          const box = layout.nodes[node.id];
          if (!box) return null;
          const meta = KIND_META[node.kind];
          const Icon = meta.Icon;
          const isSelected = selectedNodeId === node.id;
          const isHovered = hoveredNodeId === node.id;
          const isPulsing = pulsingNodeIds.has(node.id);
          const isDimmed = activeNodeIds !== null && !activeNodeIds.has(node.id);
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
                padding: "9px 11px",
                textAlign: "left",
                cursor: "pointer",
                background: meta.bg,
                border: isSelected
                  ? `2px solid ${meta.accent}`
                  : isHovered
                    ? `1.5px solid ${meta.accent}`
                    : `1px solid ${meta.border}`,
                boxShadow: isSelected
                  ? `0 0 0 3px color-mix(in oklch, ${meta.accent} 20%, transparent), 0 6px 16px rgba(0,0,0,0.08)`
                  : isHovered
                    ? "0 6px 14px rgba(0,0,0,0.08)"
                    : "0 1px 2px rgba(0,0,0,0.04)",
                opacity: isDimmed ? 0.28 : 1,
                transform: isHovered || isSelected ? "translateY(-1px)" : "translateY(0)",
                transition:
                  "opacity 180ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms ease, box-shadow 140ms ease",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                zIndex: isSelected ? 6 : isHovered ? 5 : 2,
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
                    letterSpacing: "0.03em",
                    color: meta.accent,
                  }}
                >
                  <Icon size={11} />
                  {meta.label}
                </span>

                <div style={{ display: "flex", alignItems: "center", gap: 5, color: meta.ink, opacity: 0.72 }}>
                  {node.domBindings.length > 0 && (
                    <span title={`已绑定 ${node.domBindings.length} 个界面元素`} style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 10 }}>
                      <Link2 size={10} />
                    </span>
                  )}
                  {node.gwt.length > 0 && (
                    <span
                      className="tabular"
                      title={`已通过 ${approvedGwt}/${node.gwt.length} 条验收场景`}
                      style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 10 }}
                    >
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
                  fontSize: 13,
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
