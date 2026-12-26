import React, { useState } from "react";
import {
  BookOpen,
  Check,
  Cog,
  Eye,
  Flame,
  Link2,
  MessageSquarePlus,
  Plus,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type { EventNode, GwtSpec } from "@shared/types";

interface EventNodeInspectorProps {
  node: EventNode;
  onClose: () => void;
  onUpdateNode: (updated: EventNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onFocusDomBinding: (screenId: string, flowId: string) => void;
  onOpenTerm: (term: string) => void;
  onCreateCommentOnNode: (nodeId: string) => void;
}

const KIND_STYLE = {
  command: { label: "Command", accent: "var(--em-cmd-accent)", bg: "var(--em-cmd-bg)", ink: "var(--em-cmd-ink)", Icon: Zap },
  event: { label: "Domain Event", accent: "var(--em-evt-accent)", bg: "var(--em-evt-bg)", ink: "var(--em-evt-ink)", Icon: Flame },
  read_model: { label: "Read Model", accent: "var(--em-rm-accent)", bg: "var(--em-rm-bg)", ink: "var(--em-rm-ink)", Icon: Eye },
  automation: { label: "Automation", accent: "var(--em-auto-accent)", bg: "var(--em-auto-bg)", ink: "var(--em-auto-ink)", Icon: Cog },
} as const;

export const EventNodeInspector: React.FC<EventNodeInspectorProps> = ({
  node,
  onClose,
  onUpdateNode,
  onDeleteNode,
  onFocusDomBinding,
  onOpenTerm,
  onCreateCommentOnNode,
}) => {
  const [addingField, setAddingField] = useState(false);
  const [fieldName, setFieldName] = useState("");
  const [fieldType, setFieldType] = useState("string");

  const [addingGwt, setAddingGwt] = useState(false);
  const [gwtTitle, setGwtTitle] = useState("");
  const [gwtGiven, setGwtGiven] = useState("");
  const [gwtWhen, setGwtWhen] = useState("");
  const [gwtThen, setGwtThen] = useState("");

  const meta = KIND_STYLE[node.kind];
  const Icon = meta.Icon;

  const setGwtStatus = (gwtId: string, status: GwtSpec["status"]) => {
    onUpdateNode({
      ...node,
      gwt: node.gwt.map((g) => (g.id === gwtId ? { ...g, status } : g)),
    });
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldName.trim()) return;
    onUpdateNode({
      ...node,
      fields: [...node.fields, { name: fieldName.trim(), type: fieldType.trim() || "string", required: true }],
    });
    setFieldName("");
    setFieldType("string");
    setAddingField(false);
  };

  const handleAddGwt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gwtTitle.trim() || !gwtWhen.trim()) return;
    onUpdateNode({
      ...node,
      gwt: [
        ...node.gwt,
        {
          id: `gwt-${Date.now()}`,
          title: gwtTitle.trim(),
          given: gwtGiven
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          when: gwtWhen.trim(),
          then: gwtThen
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          status: "proposed",
        },
      ],
    });
    setGwtTitle("");
    setGwtGiven("");
    setGwtWhen("");
    setGwtThen("");
    setAddingGwt(false);
  };

  return (
    <aside
      className="chrome-surface thin-scroll"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: 64,
        right: 72,
        width: 356,
        maxHeight: "calc(100vh - 136px)",
        overflowY: "auto",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        zIndex: 60,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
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
              letterSpacing: "0.04em",
              background: meta.bg,
              color: meta.accent,
            }}
          >
            <Icon size={11} />
            {meta.label}
          </span>

          <input
            value={node.title}
            onChange={(e) => onUpdateNode({ ...node, title: e.target.value })}
            aria-label="Node title"
            style={{
              border: "none",
              background: "transparent",
              fontSize: 16,
              fontWeight: 650,
              letterSpacing: "-0.02em",
              color: "var(--ink)",
              padding: 0,
              width: "100%",
            }}
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            title="Add decision comment on this node"
            onClick={() => onCreateCommentOnNode(node.id)}
          >
            <MessageSquarePlus size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28, color: "var(--danger)" }}
            title="Delete node"
            onClick={() => onDeleteNode(node.id)}
          >
            <Trash2 size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            title="Close (Esc)"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Summary */}
      <textarea
        value={node.summary}
        onChange={(e) => onUpdateNode({ ...node, summary: e.target.value })}
        rows={2}
        style={{
          width: "100%",
          minHeight: 56,
          flexShrink: 0,
          border: "1px solid var(--chrome-border)",
          background: "var(--chrome-hover)",
          borderRadius: 8,
          padding: "8px 10px",
          fontSize: 12.5,
          lineHeight: 1.5,
          color: "var(--ink)",
          resize: "vertical",
        }}
      />

      {/* Bound UI DOM Elements */}
      {node.domBindings.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Bound UI Elements
          </div>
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
                  <Link2 size={13} style={{ color: b.role === "trigger" ? "var(--em-cmd-accent)" : "var(--em-rm-accent)", flexShrink: 0 }} />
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

      {/* Schema / Payload Fields */}
      <section style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Payload Schema
          </span>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 22, padding: "0 7px", fontSize: 11 }}
            onClick={() => setAddingField((v) => !v)}
          >
            <Plus size={12} /> Field
          </button>
        </div>

        <div
          style={{
            borderRadius: 9,
            border: "1px solid var(--chrome-border)",
            background: "var(--chrome-solid)",
            overflow: "hidden",
          }}
        >
          {node.fields.length === 0 ? (
            <div style={{ padding: "10px 12px", fontSize: 12, color: "var(--ink-muted)" }}>No fields defined</div>
          ) : (
            node.fields.map((f, idx) => (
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
            ))
          )}
        </div>

        {addingField && (
          <form onSubmit={handleAddField} style={{ display: "flex", gap: 6 }}>
            <input
              value={fieldName}
              onChange={(e) => setFieldName(e.target.value)}
              placeholder="fieldName"
              autoFocus
              className="mono"
              style={{
                flex: 1,
                border: "1px solid var(--chrome-border)",
                background: "var(--chrome-solid)",
                borderRadius: 7,
                padding: "5px 8px",
                fontSize: 11.5,
              }}
            />
            <input
              value={fieldType}
              onChange={(e) => setFieldType(e.target.value)}
              placeholder="type"
              className="mono"
              style={{
                width: 90,
                border: "1px solid var(--chrome-border)",
                background: "var(--chrome-solid)",
                borderRadius: 7,
                padding: "5px 8px",
                fontSize: 11.5,
              }}
            />
            <button type="submit" className="pill-btn is-primary" style={{ height: 28, padding: "0 10px", fontSize: 11.5 }}>
              Add
            </button>
          </form>
        )}
      </section>

      {/* Given / When / Then Specifications */}
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Given / When / Then
          </span>
          <button
            type="button"
            className="pill-btn"
            style={{ height: 22, padding: "0 7px", fontSize: 11 }}
            onClick={() => setAddingGwt((v) => !v)}
          >
            <Plus size={12} /> Spec
          </button>
        </div>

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
              gap: 7,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>{spec.title}</span>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  type="button"
                  onClick={() => setGwtStatus(spec.id, "approved")}
                  title="Approve scenario"
                  style={{
                    border: "none",
                    borderRadius: 999,
                    padding: "2px 8px",
                    fontSize: 10.5,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 3,
                    background: spec.status === "approved" ? "var(--success)" : "var(--chrome-hover)",
                    color: spec.status === "approved" ? "#fff" : "var(--ink-muted)",
                  }}
                >
                  <Check size={10} />
                  {spec.status === "approved" ? "Approved" : "Approve"}
                </button>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, lineHeight: 1.45 }}>
              {spec.given.map((g, i) => (
                <div key={i}>
                  <span className="mono" style={{ color: "var(--em-evt-accent)", fontWeight: 600, marginRight: 6 }}>GIVEN</span>
                  <span style={{ color: "var(--ink-secondary)" }}>{g}</span>
                </div>
              ))}
              <div>
                <span className="mono" style={{ color: "var(--em-cmd-accent)", fontWeight: 600, marginRight: 6 }}>WHEN</span>
                <span style={{ color: "var(--ink)" }}>{spec.when}</span>
              </div>
              {spec.then.map((t, i) => (
                <div key={i}>
                  <span className="mono" style={{ color: "var(--em-rm-accent)", fontWeight: 600, marginRight: 6 }}>THEN</span>
                  <span style={{ color: "var(--ink-secondary)" }}>{t}</span>
                </div>
              ))}
            </div>
          </div>
        ))}

        {addingGwt && (
          <form
            onSubmit={handleAddGwt}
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
            <input
              value={gwtTitle}
              onChange={(e) => setGwtTitle(e.target.value)}
              placeholder="Scenario title"
              autoFocus
              style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12 }}
            />
            <input
              value={gwtGiven}
              onChange={(e) => setGwtGiven(e.target.value)}
              placeholder="Given (initial state)"
              style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12 }}
            />
            <input
              value={gwtWhen}
              onChange={(e) => setGwtWhen(e.target.value)}
              placeholder="When (command / action)"
              style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12 }}
            />
            <input
              value={gwtThen}
              onChange={(e) => setGwtThen(e.target.value)}
              placeholder="Then (expected event / state)"
              style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12 }}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
              <button type="button" className="pill-btn" style={{ height: 26, fontSize: 11 }} onClick={() => setAddingGwt(false)}>
                Cancel
              </button>
              <button type="submit" className="pill-btn is-primary" style={{ height: 26, fontSize: 11 }}>
                Save Spec
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Ubiquitous Language Terms */}
      {node.terms.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Ubiquitous Language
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
