import React, { useState } from "react";
import { Check, Copy, Download, FileText, X } from "lucide-react";

interface AgentSyncModalProps {
  markdown: string;
  commentsCount: number;
  onClose: () => void;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const AgentSyncModal: React.FC<AgentSyncModalProps> = ({
  markdown,
  commentsCount,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!markdown) return;
    const ok = await writeClipboard(markdown);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const downloadMarkdown = () => {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "flow-feedback.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      data-flow-overlay="true"
      onPointerDown={(e) => e.stopPropagation()}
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
          width: 620,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "82vh",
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
            padding: "14px 16px",
            borderBottom: "1px solid var(--chrome-border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <FileText size={16} style={{ color: "var(--brand)" }} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>导出反馈</span>
            <span
              className="tabular"
              style={{
                fontSize: 11,
                color: "var(--ink-muted)",
                background: "var(--chrome-hover)",
                padding: "2px 7px",
                borderRadius: 999,
              }}
            >
              {commentsCount}
            </span>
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

        <div
          className="thin-scroll"
          style={{
            padding: 16,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-secondary)" }}>
              Markdown
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="pill-btn is-active"
                style={{ height: 30, fontSize: 12 }}
                disabled={!markdown}
                onClick={downloadMarkdown}
              >
                <Download size={13} /> 下载
              </button>
              <button
                type="button"
                className="pill-btn is-primary"
                style={{ height: 30, fontSize: 12 }}
                disabled={!markdown}
                onClick={() => {
                  void handleCopy();
                }}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "已复制" : "复制"}
              </button>
            </div>
          </div>

          {markdown ? (
            <pre
              className="mono thin-scroll"
              style={{
                margin: 0,
                padding: 12,
                borderRadius: 10,
                border: "1px solid var(--chrome-border)",
                background: "var(--chrome-hover)",
                fontSize: 11.5,
                lineHeight: 1.65,
                maxHeight: 360,
                overflow: "auto",
                whiteSpace: "pre-wrap",
                color: "var(--ink)",
                userSelect: "text",
              }}
            >
              {markdown}
            </pre>
          ) : (
            <div
              style={{
                padding: "28px 12px",
                textAlign: "center",
                fontSize: 12.5,
                color: "var(--ink-muted)",
              }}
            >
              暂无批注
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
