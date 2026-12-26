import React, { useState } from "react";
import { Code2, Save, X } from "lucide-react";
import type { FlowScreen } from "@shared/types";

interface CodeEditorModalProps {
  screen: FlowScreen;
  onClose: () => void;
  onSaveHtml: (screenId: string, html: string) => void;
}

export const CodeEditorModal: React.FC<CodeEditorModalProps> = ({ screen, onClose, onSaveHtml }) => {
  const [draft, setDraft] = useState(screen.html);

  const handleSave = () => {
    onSaveHtml(screen.id, draft);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "oklch(0.14 0.01 255 / 0.28)",
        backdropFilter: "blur(4px)",
        display: "grid",
        placeItems: "center",
        zIndex: 100,
      }}
    >
      <div
        className="chrome-surface"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 780,
          maxWidth: "calc(100vw - 32px)",
          height: "78vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 16px",
            borderBottom: "1px solid var(--chrome-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Code2 size={15} style={{ color: "var(--brand)" }} />
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>{screen.title}</span>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
              .flow/{screen.file}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button type="button" className="pill-btn is-primary" style={{ height: 30, fontSize: 12 }} onClick={handleSave}>
              <Save size={13} /> 保存
            </button>
            <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} title="关闭">
              <X size={15} />
            </button>
          </div>
        </div>

        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          className="mono thin-scroll"
          style={{
            flex: 1,
            width: "100%",
            border: "none",
            background: "var(--chrome-solid)",
            color: "var(--ink)",
            padding: 16,
            fontSize: 12,
            lineHeight: 1.65,
            resize: "none",
          }}
        />
      </div>
    </div>
  );
};
