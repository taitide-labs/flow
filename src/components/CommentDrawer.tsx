import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Palette,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { CommentCategory, EventHotspot, FlowComment, HoveredDomInfo } from "@shared/types";

export type CommentDraftAnchor =
  | HoveredDomInfo
  | { kind: "event_node"; eventNodeId: string; title: string }
  | { kind: "hotspot"; hotspot: EventHotspot }
  | { kind: "design_system" };

interface CommentDrawerProps {
  comments: FlowComment[];
  activeCommentId: string | null;
  draftAnchor: CommentDraftAnchor | null;
  onClose: () => void;
  onSelectComment: (comment: FlowComment) => void;
  onCreateComment: (category: CommentCategory, body: string) => void;
  onReplyComment: (commentId: string, body: string) => void;
  onToggleResolve: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  onCancelDraft: () => void;
}

const CATEGORIES: { id: CommentCategory; label: string }[] = [
  { id: "decision", label: "决策" },
  { id: "change", label: "修改" },
  { id: "question", label: "疑问" },
];

const CATEGORY_LABEL: Record<CommentCategory, string> = {
  decision: "决策",
  change: "修改",
  question: "疑问",
};

function renderDraftHeader(anchor: CommentDraftAnchor) {
  if ("kind" in anchor) {
    if (anchor.kind === "hotspot") {
      return (
        <span
          style={{
            fontSize: 11.5,
            color: "oklch(0.55 0.22 354)",
            fontWeight: 650,
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <AlertTriangle size={12} />
          热点：{anchor.hotspot.title}
        </span>
      );
    }
    if (anchor.kind === "design_system") {
      return (
        <span
          style={{
            fontSize: 11.5,
            color: "var(--brand)",
            fontWeight: 650,
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <Palette size={12} />
          设计规范
        </span>
      );
    }
    return (
      <span
        className="mono"
        style={{
          fontSize: 11,
          color: "var(--brand)",
          fontWeight: 600,
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
        }}
      >
        <Crosshair size={12} />
        节点：{anchor.title}
      </span>
    );
  }
  return (
    <span
      className="mono"
      style={{
        fontSize: 11,
        color: "var(--brand)",
        fontWeight: 600,
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
      }}
    >
      <Crosshair size={12} />
      {anchor.text ? `「${anchor.text.slice(0, 18)}」` : (anchor.flowId ?? anchor.tag)}
    </span>
  );
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({
  comments,
  activeCommentId,
  draftAnchor,
  onClose,
  onSelectComment,
  onCreateComment,
  onReplyComment,
  onToggleResolve,
  onDeleteComment,
  onCancelDraft,
}) => {
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [draftCategory, setDraftCategory] = useState<CommentCategory>("decision");
  const [draftBody, setDraftBody] = useState("");
  const [replyText, setReplyText] = useState("");

  const visibleComments =
    filter === "open"
      ? comments.filter((c) => c.status === "open" || c.id === activeCommentId)
      : comments;

  const submitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftBody.trim()) return;
    onCreateComment(draftCategory, draftBody.trim());
    setDraftBody("");
  };

  const submitReply = (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    onReplyComment(commentId, replyText.trim());
    setReplyText("");
  };

  return (
    <aside
      className="chrome-surface thin-scroll"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: 64,
        right: 72,
        width: 368,
        maxHeight: "calc(100vh - 136px)",
        overflowY: "auto",
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        zIndex: 62,
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>批注</span>
          <div
            style={{
              display: "inline-flex",
              background: "var(--chrome-hover)",
              padding: 2,
              borderRadius: 999,
            }}
          >
            {(
              [
                { id: "open", label: "待修改" },
                { id: "all", label: "全部" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                style={{
                  border: "none",
                  borderRadius: 999,
                  padding: "2px 8px",
                  fontSize: 11,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: filter === tab.id ? "var(--chrome-solid)" : "transparent",
                  color: filter === tab.id ? "var(--ink)" : "var(--ink-muted)",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={onClose}
          data-tip="关闭"
          data-tip-side="bottom"
        >
          <X size={15} />
        </button>
      </div>

      {draftAnchor && (
        <form
          onSubmit={submitDraft}
          style={{
            borderRadius: 12,
            border:
              "kind" in draftAnchor && draftAnchor.kind === "hotspot"
                ? "1.5px solid oklch(0.60 0.22 354)"
                : "1.5px solid var(--brand)",
            background: "var(--chrome-solid)",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 9,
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
            {renderDraftHeader(draftAnchor)}
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={onCancelDraft}
            >
              <X size={12} />
            </button>
          </div>

          {"kind" in draftAnchor && draftAnchor.kind === "hotspot" && (
            <div
              style={{
                padding: "8px 10px",
                borderRadius: 8,
                background: "oklch(0.96 0.04 352)",
                color: "oklch(0.35 0.14 354)",
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              {draftAnchor.hotspot.question}
            </div>
          )}

          <div style={{ display: "flex", gap: 4 }}>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setDraftCategory(c.id)}
                style={{
                  border: "1px solid var(--chrome-border)",
                  borderRadius: 999,
                  padding: "2px 9px",
                  fontSize: 11,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: draftCategory === c.id ? "var(--ink)" : "transparent",
                  color: draftCategory === c.id ? "var(--chrome-solid)" : "var(--ink-secondary)",
                }}
              >
                {c.label}
              </button>
            ))}
          </div>

          <textarea
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submitDraft(e);
            }}
            placeholder="写下修改意见或决策..."
            rows={3}
            autoFocus
            style={{
              width: "100%",
              border: "1px solid var(--chrome-border)",
              background: "var(--chrome-hover)",
              borderRadius: 8,
              padding: "8px 10px",
              fontSize: 12.5,
              lineHeight: 1.5,
              resize: "none",
            }}
          />

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="kbd">⌘↵</span>
            <button
              type="submit"
              className="pill-btn is-primary"
              style={{ height: 28, padding: "0 11px", fontSize: 12 }}
            >
              <Send size={12} /> 提交
            </button>
          </div>
        </form>
      )}

      {visibleComments.length === 0 ? (
        <div
          style={{
            padding: "24px 12px",
            textAlign: "center",
            fontSize: 12.5,
            color: "var(--ink-muted)",
          }}
        >
          暂无批注
        </div>
      ) : (
        visibleComments.map((comment) => {
          const isActive = activeCommentId === comment.id;
          const anchorLabel =
            comment.targetType === "dom"
              ? `界面 · ${comment.elementText || comment.flowId || comment.elementTag}`
              : comment.targetType === "hotspot"
                ? `热点 · ${comment.hotspotId}`
                : comment.targetType === "design_system"
                  ? `设计规范 · tokens.json`
                  : `事件节点 · ${comment.eventNodeId}`;

          return (
            <div
              key={comment.id}
              onClick={() => onSelectComment(comment)}
              style={{
                borderRadius: 12,
                border: isActive ? "1.5px solid var(--brand)" : "1px solid var(--chrome-border)",
                background: "var(--chrome-solid)",
                padding: 11,
                display: "flex",
                flexDirection: "column",
                gap: 8,
                cursor: "pointer",
                opacity: comment.status === "resolved" && !isActive ? 0.65 : 1,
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
                    fontSize: 11.5,
                    fontWeight: 500,
                    color: "var(--ink-muted)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {anchorLabel}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      padding: "2px 6px",
                      borderRadius: 999,
                      background:
                        comment.status === "resolved"
                          ? "color-mix(in oklch, var(--success) 16%, transparent)"
                          : comment.category === "decision"
                            ? "var(--em-evt-bg)"
                            : "var(--brand-soft)",
                      color:
                        comment.status === "resolved"
                          ? "var(--success)"
                          : comment.category === "decision"
                            ? "var(--em-evt-accent)"
                            : "var(--brand)",
                    }}
                  >
                    {comment.status === "resolved" ? "已解决" : CATEGORY_LABEL[comment.category]}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24 }}
                    data-tip={comment.status === "open" ? "标记已解决" : "重新打开"}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleResolve(comment.id);
                    }}
                  >
                    {comment.status === "open" ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <RotateCcw size={13} />
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24, color: "var(--danger)" }}
                    data-tip="删除批注"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteComment(comment.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {comment.messages.map((m) => (
                  <div key={m.id} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                      <strong
                        style={{ color: m.author === "agent" ? "var(--brand)" : "var(--ink)" }}
                      >
                        {m.authorName}
                      </strong>
                      {m.author === "agent" && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 9.5,
                            color: "var(--brand)",
                            background: "var(--brand-soft)",
                            padding: "0 5px",
                            borderRadius: 4,
                          }}
                        >
                          AI
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        lineHeight: 1.55,
                        color: "var(--ink-secondary)",
                      }}
                    >
                      {m.body}
                    </p>
                  </div>
                ))}
              </div>

              {isActive && (
                <form
                  onSubmit={(e) => submitReply(e, comment.id)}
                  onClick={(e) => e.stopPropagation()}
                  style={{ display: "flex", gap: 6, marginTop: 2 }}
                >
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="补充说明..."
                    style={{
                      flex: 1,
                      border: "1px solid var(--chrome-border)",
                      background: "var(--chrome-hover)",
                      borderRadius: 7,
                      padding: "5px 9px",
                      fontSize: 12,
                    }}
                  />
                  <button
                    type="submit"
                    className="pill-btn is-primary"
                    style={{ height: 28, padding: "0 10px", fontSize: 11.5 }}
                  >
                    回复
                  </button>
                </form>
              )}
            </div>
          );
        })
      )}
    </aside>
  );
};
