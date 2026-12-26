import React, { useEffect, useState } from "react";
import { Check, Copy, Terminal, X } from "lucide-react";

interface AgentSyncModalProps {
  openCommentsCount: number;
  onClose: () => void;
}

export const AgentSyncModal: React.FC<AgentSyncModalProps> = ({ openCommentsCount, onClose }) => {
  const [markdown, setMarkdown] = useState<string>("");
  const [copied, setCopied] = useState<"brief" | "cli" | null>(null);

  useEffect(() => {
    fetch("/api/context")
      .then((r) => r.json())
      .then((d) => setMarkdown(d.markdown ?? ""))
      .catch(() => setMarkdown("Unable to load context from local sync server."));
  }, []);

  const copyText = async (text: string, which: "brief" | "cli") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 1600);
    } catch {}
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
          width: 640,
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
            <Terminal size={16} style={{ color: "var(--brand)" }} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Agent Bridge (BYO-Agent)</span>
            <span className="mono tabular" style={{ fontSize: 11, color: "var(--ink-muted)", background: "var(--chrome-hover)", padding: "2px 7px", borderRadius: 999 }}>
              {openCommentsCount} open
            </span>
          </div>
          <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="thin-scroll" style={{ padding: 16, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Direct CLI Commands */}
          <div
            style={{
              borderRadius: 10,
              border: "1px solid var(--chrome-border)",
              background: "var(--chrome-solid)",
              padding: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div className="mono" style={{ fontSize: 11.5, color: "var(--ink)", lineHeight: 1.65 }}>
              <div>bun run flow comments --open</div>
              <div style={{ color: "var(--ink-muted)" }}>bun run flow context --json</div>
            </div>
            <button
              type="button"
              className="pill-btn"
              onClick={() => copyText("bun run flow comments --open && bun run flow context", "cli")}
            >
              {copied === "cli" ? <Check size={13} /> : <Copy size={13} />}
              {copied === "cli" ? "Copied" : "Copy CLI"}
            </button>
          </div>

          {/* Live Token-Efficient Agent Brief */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-secondary)" }}>
                Structured Decision Packet (.flow/ Live Snapshot)
              </span>
              <button
                type="button"
                className="pill-btn is-primary"
                style={{ height: 30, fontSize: 12 }}
                onClick={() => copyText(markdown, "brief")}
              >
                {copied === "brief" ? <Check size={13} /> : <Copy size={13} />}
                {copied === "brief" ? "Copied Brief" : "Copy Agent Brief"}
              </button>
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
                lineHeight: 1.6,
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
