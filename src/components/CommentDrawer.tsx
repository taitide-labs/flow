import React, { useState } from "react";
import { CheckCircle2, Crosshair, RotateCcw, Send, Trash2, X } from "lucide-react";
import type { CommentCategory, FlowComment, HoveredDomInfo } from "@shared/types";

interface CommentDrawerProps {
  comments: FlowComment[];
  activeCommentId: string | null;
  draftAnchor: HoveredDomInfo | { eventNodeId: string; title: string } | null;
  onClose: () => void;
  onSelectComment: (comment: FlowComment) => void;
  onCreateComment: (category: CommentCategory, body: string) => void;
  onReplyComment: (commentId: string, body: string) => void;
  onToggleResolve: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  onCancelDraft: () => void;
}

const CATEGORIES: { id: CommentCategory; label: string }[] = [
  { id: "decision", label: "Decision" },
  { id: "change", label: "Change" },
  { id: "question", label: "Question" },
];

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
    filter === "open" ? comments.filter((c) => c.status === "open" || c.id === activeCommentId) : comments;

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
        width: 364,
        maxHeight: "calc(100vh - 136px)",
        overflowY: "auto",
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        zIndex: 62,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>Decisions &amp; Comments</span>
          <div style={{ display: "inline-flex", background: "var(--chrome-hover)", padding: 2, borderRadius: 999 }}>
            {(["open", "all"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                style={{
                  border: "none",
                  borderRadius: 999,
                  padding: "2px 8px",
                  fontSize: 11,
                  fontWeight: 500,
                  cursor: "pointer",
                  textTransform: "capitalize",
                  background: filter === tab ? "var(--chrome-solid)" : "transparent",
                  color: filter === tab ? "var(--ink)" : "var(--ink-muted)",
                }}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} title="Close">
          <X size={15} />
        </button>
      </div>

      {/* New DOM / Event Node Draft Composer */}
      {draftAnchor && (
        <form
          onSubmit={submitDraft}
          style={{
            borderRadius: 12,
            border: "1.5px solid var(--brand)",
            background: "var(--chrome-solid)",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 9,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span className="mono" style={{ fontSize: 11, color: "var(--brand)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Crosshair size={12} />
              {"eventNodeId" in draftAnchor
                ? `node:${draftAnchor.title}`
                : `${draftAnchor.screenId}#${draftAnchor.flowId ?? draftAnchor.tag}`}
            </span>
            <button type="button" className="icon-btn" style={{ width: 22, height: 22 }} onClick={onCancelDraft}>
              <X size={12} />
            </button>
          </div>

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
            placeholder="Write a product decision or change request for your agent..."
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
            <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>Synced to .flow/comments.json</span>
            <button type="submit" className="pill-btn is-primary" style={{ height: 28, padding: "0 11px", fontSize: 12 }}>
              <Send size={12} /> Pin
            </button>
          </div>
        </form>
      )}

      {/* Comment Thread Cards */}
      {visibleComments.length === 0 ? (
        <div style={{ padding: "24px 12px", textAlign: "center", fontSize: 12.5, color: "var(--ink-muted)" }}>
          No open comments. Press <span className="kbd">C</span> and click any DOM element to pin a decision.
        </div>
      ) : (
        visibleComments.map((comment) => {
          const isActive = activeCommentId === comment.id;
          const anchorLabel =
            comment.targetType === "dom"
              ? `${comment.screenId} · #${comment.flowId ?? comment.elementTag}`
              : comment.targetType === "event_node"
                ? `event · ${comment.eventNodeId}`
                : `screen · ${comment.screenId}`;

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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <span className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {anchorLabel}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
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
                    {comment.status === "resolved" ? "Resolved" : comment.category}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24 }}
                    title={comment.status === "open" ? "Resolve" : "Reopen"}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleResolve(comment.id);
                    }}
                  >
                    {comment.status === "open" ? <CheckCircle2 size={13} /> : <RotateCcw size={13} />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24, color: "var(--danger)" }}
                    title="Delete"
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
                      <strong style={{ color: m.author === "agent" ? "var(--brand)" : "var(--ink)" }}>
                        {m.authorName}
                      </strong>
                      {m.author === "agent" && (
                        <span className="mono" style={{ fontSize: 9.5, color: "var(--brand)", background: "var(--brand-soft)", padding: "0 5px", borderRadius: 4 }}>
                          AGENT
                        </span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: "var(--ink-secondary)" }}>{m.body}</p>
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
                    placeholder="Reply..."
                    style={{
                      flex: 1,
                      border: "1px solid var(--chrome-border)",
                      background: "var(--chrome-hover)",
                      borderRadius: 7,
                      padding: "5px 9px",
                      fontSize: 12,
                    }}
                  />
                  <button type="submit" className="pill-btn is-primary" style={{ height: 28, padding: "0 10px", fontSize: 11.5 }}>
                    Reply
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
