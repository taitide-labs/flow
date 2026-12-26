import React, { useEffect, useState } from "react";
import { Check, Copy, Download, FileText, X } from "lucide-react";

interface AgentSyncModalProps {
  openCommentsCount: number;
  onClose: () => void;
}

export const AgentSyncModal: React.FC<AgentSyncModalProps> = ({ openCommentsCount, onClose }) => {
  const [markdown, setMarkdown] = useState<string>("");
  const [copied, setCopied] = useState<"brief" | "path" | null>(null);

  useEffect(() => {
    fetch("/api/feedback")
      .then((r) => r.json())
      .then((d) => setMarkdown(d.markdown ?? ""))
      .catch(() => setMarkdown(""));
  }, []);

  const copyText = async (text: string, which: "brief" | "path") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 1600);
    } catch {}
  };

  const downloadMarkdown = () => {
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
              {openCommentsCount}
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
            gap: 12,
          }}
        >
          <div
            style={{
              borderRadius: 10,
              border: "1px solid var(--chrome-border)",
              background: "var(--chrome-solid)",
              padding: "8px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <span className="mono" style={{ fontSize: 12, color: "var(--ink)" }}>
              .flow/feedback.md
            </span>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 28, fontSize: 12 }}
              onClick={() => copyText("@.flow/feedback.md", "path")}
            >
              {copied === "path" ? <Check size={13} /> : <Copy size={13} />}
              {copied === "path" ? "已复制" : "复制路径"}
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-secondary)" }}>
                待处理意见
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="pill-btn is-active"
                  style={{ height: 30, fontSize: 12 }}
                  onClick={downloadMarkdown}
                >
                  <Download size={13} /> 下载
                </button>
                <button
                  type="button"
                  className="pill-btn is-primary"
                  style={{ height: 30, fontSize: 12 }}
                  onClick={() => copyText(markdown, "brief")}
                >
                  {copied === "brief" ? <Check size={13} /> : <Copy size={13} />}
                  {copied === "brief" ? "已复制" : "复制"}
                </button>
              </div>
            </div>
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
                maxHeight: 340,
                overflow: "auto",
                whiteSpace: "pre-wrap",
                color: "var(--ink)",
                userSelect: "text",
              }}
            >
              {markdown}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
