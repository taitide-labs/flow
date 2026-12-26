import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Eye,
  Flame,
  Laptop,
  MessageSquare,
  Palette,
  Search,
  Sparkles,
  Zap,
} from "lucide-react";
import { VIEWPORTS, type FlowWorkspace } from "@shared/types";

export interface PaletteItem {
  id: string;
  group: "操作" | "页面" | "事件模型" | "批注" | "统一语言";
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ReactNode;
  onRun: () => void;
}

interface CommandPaletteProps {
  workspace: FlowWorkspace;
  onClose: () => void;
  onSelectScreen: (screenId: string) => void;
  onSelectEventNode: (nodeId: string) => void;
  onSelectComment: (commentId: string) => void;
  onOpenGlossaryTerm: (term: string) => void;
  onOpenDesignSystem: () => void;
  onZoomFit: () => void;
  onToggleXRay: () => void;
  onOpenAgentSync: () => void;
  onToggleTheme: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  workspace,
  onClose,
  onSelectScreen,
  onSelectEventNode,
  onSelectComment,
  onOpenGlossaryTerm,
  onOpenDesignSystem,
  onZoomFit,
  onToggleXRay,
  onOpenAgentSync,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: "act-fit",
        group: "操作",
        title: "缩放适配全览",
        shortcut: "⇧1",
        icon: <Sparkles size={14} />,
        onRun: () => {
          onZoomFit();
          onClose();
        },
      },
      {
        id: "act-xray",
        group: "操作",
        title: "流程透视",
        shortcut: "X",
        icon: <Eye size={14} />,
        onRun: () => {
          onToggleXRay();
          onClose();
        },
      },
      {
        id: "act-design",
        group: "操作",
        title: "设计规范",
        icon: <Palette size={14} />,
        onRun: () => {
          onOpenDesignSystem();
          onClose();
        },
      },
      {
        id: "act-agent",
        group: "操作",
        title: "导出反馈",
        icon: <Sparkles size={14} />,
        onRun: () => {
          onOpenAgentSync();
          onClose();
        },
      },
      {
        id: "act-theme",
        group: "操作",
        title: "切换画布主题",
        icon: <Sparkles size={14} />,
        onRun: () => {
          onToggleTheme();
          onClose();
        },
      },
      ...workspace.screens.map((s) => ({
        id: `scr-${s.id}`,
        group: "页面" as const,
        title: s.title,
        subtitle: `${VIEWPORTS[s.defaultViewport].label} · ${s.file}`,
        icon: <Laptop size={14} />,
        onRun: () => {
          onSelectScreen(s.id);
          onClose();
        },
      })),
      ...workspace.model.nodes.map((n) => ({
        id: `em-${n.id}`,
        group: "事件模型" as const,
        title: n.title,
        subtitle: n.summary,
        icon:
          n.kind === "command" ? (
            <Zap size={14} />
          ) : n.kind === "event" ? (
            <Flame size={14} />
          ) : (
            <Eye size={14} />
          ),
        onRun: () => {
          onSelectEventNode(n.id);
          onClose();
        },
      })),
      ...workspace.comments
        .filter((c) => c.status === "open")
        .map((c) => ({
          id: `cmt-${c.id}`,
          group: "批注" as const,
          title: c.messages[0]?.body ?? c.id,
          subtitle: c.elementText ?? c.flowId ?? c.eventNodeId ?? c.screenId,
          icon: <MessageSquare size={14} />,
          onRun: () => {
            onSelectComment(c.id);
            onClose();
          },
        })),
      ...workspace.glossary.map((g) => ({
        id: `gl-${g.id}`,
        group: "统一语言" as const,
        title: g.term,
        subtitle: g.definition,
        icon: <BookOpen size={14} />,
        onRun: () => {
          onOpenGlossaryTerm(g.term);
          onClose();
        },
      })),
    ];

    if (!query.trim()) return list.slice(0, 14);
    const q = query.toLowerCase();
    return list.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        (i.subtitle && i.subtitle.toLowerCase().includes(q)) ||
        i.group.toLowerCase().includes(q),
    );
  }, [
    workspace,
    query,
    onClose,
    onZoomFit,
    onToggleXRay,
    onOpenDesignSystem,
    onOpenAgentSync,
    onToggleTheme,
    onSelectScreen,
    onSelectEventNode,
    onSelectComment,
    onOpenGlossaryTerm,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onRun();
    }
  };

  return (
    <div
      data-flow-overlay="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClose}
      onKeyDown={handleKeyDown}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.14 0.01 255 / 0.28)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "14vh",
        zIndex: 100,
      }}
    >
      <div
        className="chrome-surface"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 540,
          maxWidth: "calc(100vw - 32px)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 14px",
            borderBottom: "1px solid var(--chrome-border)",
          }}
        >
          <Search size={16} style={{ color: "var(--ink-muted)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索页面、事件、批注或术语..."
            style={{
              flex: 1,
              border: "none",
              background: "transparent",
              fontSize: 14,
              color: "var(--ink)",
            }}
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="thin-scroll" style={{ maxHeight: 380, overflowY: "auto", padding: 6 }}>
          {items.length === 0 ? (
            <div
              style={{ padding: 24, textAlign: "center", fontSize: 13, color: "var(--ink-muted)" }}
            >
              没有匹配的页面、事件或术语。
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onRun}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "8px 10px",
                    borderRadius: 9,
                    border: "none",
                    background: active ? "var(--chrome-hover)" : "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        color: active ? "var(--brand)" : "var(--ink-muted)",
                        display: "inline-flex",
                      }}
                    >
                      {item.icon}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 500,
                          color: "var(--ink)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div
                          style={{
                            fontSize: 11.5,
                            color: "var(--ink-muted)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>{item.group}</span>
                    {item.shortcut && <span className="kbd">{item.shortcut}</span>}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
