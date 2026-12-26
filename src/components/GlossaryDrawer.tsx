import React, { useState } from "react";
import { BookOpen, Plus, Search, X } from "lucide-react";
import type { EventNode, GlossaryTerm } from "@shared/types";

interface GlossaryDrawerProps {
  terms: GlossaryTerm[];
  nodes: EventNode[];
  highlightedTerm: string | null;
  onClose: () => void;
  onAddTerm: (term: GlossaryTerm) => void;
  onSelectNode: (nodeId: string) => void;
}

export const GlossaryDrawer: React.FC<GlossaryDrawerProps> = ({
  terms,
  nodes,
  highlightedTerm,
  onClose,
  onAddTerm,
  onSelectNode,
}) => {
  const [query, setQuery] = useState(highlightedTerm ?? "");
  const [adding, setAdding] = useState(false);
  const [termName, setTermName] = useState("");
  const [context, setContext] = useState("核心运行时");
  const [definition, setDefinition] = useState("");

  const nodeMap = React.useMemo(() => {
    const m: Record<string, EventNode> = {};
    for (const n of nodes) m[n.id] = n;
    return m;
  }, [nodes]);

  const filtered = terms.filter((t) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      t.term.toLowerCase().includes(q) ||
      t.definition.toLowerCase().includes(q) ||
      t.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termName.trim() || !definition.trim()) return;
    onAddTerm({
      id: `term-${Date.now()}`,
      term: termName.trim(),
      aliases: [],
      context: context.trim() || "领域",
      definition: definition.trim(),
      linkedNodeIds: [],
    });
    setTermName("");
    setDefinition("");
    setAdding(false);
  };

  return (
    <aside
      className="chrome-surface thin-scroll"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: 64,
        left: 16,
        width: 344,
        maxHeight: "calc(100vh - 136px)",
        overflowY: "auto",
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        zIndex: 62,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 600 }}>
          <BookOpen size={15} style={{ color: "var(--brand)" }} />
          <span>统一语言（领域词典）</span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} title="新增领域词" onClick={() => setAdding((v) => !v)}>
            <Plus size={14} />
          </button>
          <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} title="关闭" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
      </div>

      <div style={{ position: "relative" }}>
        <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--ink-muted)" }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索术语或别名..."
          style={{
            width: "100%",
            border: "1px solid var(--chrome-border)",
            background: "var(--chrome-solid)",
            borderRadius: 9,
            padding: "7px 10px 7px 30px",
            fontSize: 12.5,
          }}
        />
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          style={{
            borderRadius: 10,
            border: "1px solid var(--brand)",
            background: "var(--chrome-solid)",
            padding: 10,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <input
            value={termName}
            onChange={(e) => setTermName(e.target.value)}
            placeholder="标准术语（如：工作树）"
            autoFocus
            style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12 }}
          />
          <input
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="限界上下文"
            style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12 }}
          />
          <textarea
            value={definition}
            onChange={(e) => setDefinition(e.target.value)}
            placeholder="清晰、无歧义的统一定义..."
            rows={2}
            style={{ border: "1px solid var(--chrome-border)", background: "var(--chrome-hover)", borderRadius: 6, padding: "5px 8px", fontSize: 12, resize: "none" }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
            <button type="button" className="pill-btn" style={{ height: 26, fontSize: 11 }} onClick={() => setAdding(false)}>
              取消
            </button>
            <button type="submit" className="pill-btn is-primary" style={{ height: 26, fontSize: 11 }}>
              保存
            </button>
          </div>
        </form>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {filtered.map((item) => (
          <div
            key={item.id}
            style={{
              borderRadius: 11,
              border: "1px solid var(--chrome-border)",
              background: "var(--chrome-solid)",
              padding: 11,
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
              <strong style={{ fontSize: 13.5, letterSpacing: "-0.01em" }}>{item.term}</strong>
              <span style={{ fontSize: 10, color: "var(--ink-muted)", background: "var(--chrome-hover)", padding: "2px 6px", borderRadius: 5 }}>
                {item.context}
              </span>
            </div>

            {item.aliases.length > 0 && (
              <div className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
                {item.aliases.join(" / ")}
              </div>
            )}

            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: "var(--ink-secondary)" }}>{item.definition}</p>

            {item.linkedNodeIds.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
                {item.linkedNodeIds.map((nid) => {
                  const n = nodeMap[nid];
                  if (!n) return null;
                  return (
                    <button
                      key={nid}
                      type="button"
                      onClick={() => onSelectNode(nid)}
                      style={{
                        border: "none",
                        borderRadius: 5,
                        padding: "2px 7px",
                        fontSize: 10.5,
                        fontWeight: 500,
                        cursor: "pointer",
                        background:
                          n.kind === "command"
                            ? "var(--em-cmd-bg)"
                            : n.kind === "event"
                              ? "var(--em-evt-bg)"
                              : n.kind === "read_model"
                                ? "var(--em-rm-bg)"
                                : "var(--em-auto-bg)",
                        color:
                          n.kind === "command"
                            ? "var(--em-cmd-ink)"
                            : n.kind === "event"
                              ? "var(--em-evt-ink)"
                              : n.kind === "read_model"
                                ? "var(--em-rm-ink)"
                                : "var(--em-auto-ink)",
                      }}
                    >
                      {n.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
};
