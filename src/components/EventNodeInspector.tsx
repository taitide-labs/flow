import React from "react";
import { BookOpen, Cog, Eye, Flame, Link2, MessageSquarePlus, Play, X, Zap } from "lucide-react";
import type { EventNode } from "@shared/types";

interface EventNodeInspectorProps {
  node: EventNode;
  onClose: () => void;
  onFocusDomBinding: (screenId: string, flowId: string) => void;
  onOpenTerm: (term: string) => void;
  onCreateCommentOnNode: (node: EventNode) => void;
  onStartWalkthrough: (nodeId: string) => void;
}

const KIND_STYLE = {
  command: {
    label: "命令",
    accent: "var(--em-cmd-accent)",
    bg: "var(--em-cmd-bg)",
    ink: "var(--em-cmd-ink)",
    Icon: Zap,
  },
  event: {
    label: "领域事件",
    accent: "var(--em-evt-accent)",
    bg: "var(--em-evt-bg)",
    ink: "var(--em-evt-ink)",
    Icon: Flame,
  },
  read_model: {
    label: "视图",
    accent: "var(--em-rm-accent)",
    bg: "var(--em-rm-bg)",
    ink: "var(--em-rm-ink)",
    Icon: Eye,
  },
  automation: {
    label: "自动化",
    accent: "var(--em-auto-accent)",
    bg: "var(--em-auto-bg)",
    ink: "var(--em-auto-ink)",
    Icon: Cog,
  },
} as const;

export const EventNodeInspector: React.FC<EventNodeInspectorProps> = ({
  node,
  onClose,
  onFocusDomBinding,
  onOpenTerm,
  onCreateCommentOnNode,
  onStartWalkthrough,
}) => {
  const meta = KIND_STYLE[node.kind];
  const Icon = meta.Icon;

  return (
    <aside
      className="chrome-surface thin-scroll"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: 64,
        right: 72,
        width: 364,
        maxHeight: "calc(100vh - 136px)",
        overflowY: "auto",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 15,
        zIndex: 60,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
          <span
            style={{
              alignSelf: "flex-start",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "3px 8px",
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              background: meta.bg,
              color: meta.accent,
            }}
          >
            <Icon size={11} />
            {meta.label}
          </span>
          <h3
            style={{
              margin: 0,
              fontSize: 16,
              fontWeight: 650,
              letterSpacing: "-0.015em",
              color: "var(--ink)",
            }}
          >
            {node.title}
          </h3>
        </div>

        <button
          type="button"
          className="icon-btn"
          style={{ width: 28, height: 28 }}
          data-tip="关闭 (Esc)"
          data-tip-side="bottom"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </div>

      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: "var(--ink-secondary)" }}>
        {node.summary}
      </p>

      <div style={{ display: "flex", gap: 8 }}>
        <button
          type="button"
          className="pill-btn is-primary"
          style={{ flex: 1, height: 32, justifyContent: "center", fontSize: 12 }}
          onClick={() => onStartWalkthrough(node.id)}
        >
          <Play size={13} /> 分步演示
        </button>
        <button
          type="button"
          className="pill-btn is-active"
          style={{ flex: 1, height: 32, justifyContent: "center", fontSize: 12 }}
          onClick={() => onCreateCommentOnNode(node)}
        >
          <MessageSquarePlus size={13} /> 添加批注
        </button>
      </div>

      {node.domBindings.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-muted)" }}>关联元素</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {node.domBindings.map((b) => (
              <button
                key={`${b.screenId}:${b.flowId}`}
                type="button"
                onClick={() => onFocusDomBinding(b.screenId, b.flowId)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--chrome-border)",
                  background: "var(--chrome-solid)",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                  <Link2
                    size={13}
                    style={{
                      color: b.role === "trigger" ? "var(--em-cmd-accent)" : "var(--em-rm-accent)",
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--ink)" }}>
                    {b.label ?? b.flowId}
                  </span>
                </div>
                <span className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
                  #{b.flowId}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {node.fields.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-muted)" }}>
            数据结构
          </span>
          <div
            style={{
              borderRadius: 9,
              border: "1px solid var(--chrome-border)",
              background: "var(--chrome-solid)",
              overflow: "hidden",
            }}
          >
            {node.fields.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                className="mono"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 10px",
                  fontSize: 11.5,
                  borderTop: idx === 0 ? "none" : "1px solid var(--chrome-border)",
                }}
              >
                <span style={{ color: "var(--ink)", fontWeight: 500 }}>
                  {f.name}
                  {f.required ? "" : "?"}
                </span>
                <span style={{ color: "var(--ink-muted)" }}>{f.type}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {node.gwt.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-muted)" }}>
            验收场景
          </span>
          {node.gwt.map((spec) => (
            <div
              key={spec.id}
              style={{
                borderRadius: 10,
                border: "1px solid var(--chrome-border)",
                background: "var(--chrome-solid)",
                padding: 10,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>
                {spec.title}
              </span>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  fontSize: 11.5,
                  lineHeight: 1.5,
                }}
              >
                {spec.given.map((g, i) => (
                  <div key={i}>
                    <span
                      style={{ color: "var(--em-evt-accent)", fontWeight: 600, marginRight: 6 }}
                    >
                      前置
                    </span>
                    <span style={{ color: "var(--ink-secondary)" }}>{g}</span>
                  </div>
                ))}
                <div>
                  <span style={{ color: "var(--em-cmd-accent)", fontWeight: 600, marginRight: 6 }}>
                    当执行
                  </span>
                  <span style={{ color: "var(--ink)" }}>{spec.when}</span>
                </div>
                {spec.then.map((t, i) => (
                  <div key={i}>
                    <span style={{ color: "var(--em-rm-accent)", fontWeight: 600, marginRight: 6 }}>
                      预期
                    </span>
                    <span style={{ color: "var(--ink-secondary)" }}>{t}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {node.terms.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-muted)" }}>
            领域词典
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {node.terms.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => onOpenTerm(term)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "3px 9px",
                  borderRadius: 999,
                  border: "1px solid var(--chrome-border)",
                  background: "var(--chrome-solid)",
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  color: "var(--ink)",
                }}
              >
                <BookOpen size={11} style={{ color: "var(--brand)" }} />
                {term}
              </button>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
};
