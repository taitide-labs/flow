import React from "react";
import { MessageSquarePlus, Palette, X } from "lucide-react";
import type { DesignTokens } from "@shared/types";

interface DesignSystemDrawerProps {
  tokens: DesignTokens;
  onClose: () => void;
  onCommentDesignSystem: () => void;
}

const RADIUS_LABEL: Record<DesignTokens["radius"], string> = {
  sharp: "利落小圆角",
  balanced: "均衡圆角",
  soft: "柔和圆角",
};

const DENSITY_LABEL: Record<DesignTokens["density"], string> = {
  compact: "紧凑",
  comfortable: "舒适",
};

export const DesignSystemCard: React.FC<DesignSystemDrawerProps> = ({
  tokens,
  onClose,
  onCommentDesignSystem,
}) => {
  const p = tokens.palette;
  const swatches = [
    { label: "背景", hex: p.bg },
    { label: "表面", hex: p.surface },
    { label: "次表面", hex: p.surfaceSubtle },
    { label: "描边", hex: p.border },
    { label: "主色", hex: p.accent },
    { label: "文字", hex: p.text },
  ];

  return (
    <aside
      className="chrome-surface thin-scroll"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: 64,
        right: 72,
        width: 336,
        maxHeight: "calc(100vh - 136px)",
        overflowY: "auto",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        zIndex: 62,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          <Palette size={15} style={{ color: "var(--brand)" }} />
          <span>设计规范 · {tokens.name}</span>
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

      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 11.5,
            color: "var(--ink-muted)",
          }}
        >
          <span style={{ fontWeight: 600 }}>语义色板</span>
          <span>
            {tokens.mode === "dark" ? "深色模式" : "浅色模式"} · {tokens.accentName}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 }}>
          {swatches.map((s) => (
            <div
              key={s.label}
              style={{
                borderRadius: 9,
                border: "1px solid var(--chrome-border)",
                background: "var(--chrome-solid)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: 28,
                  background: s.hex,
                  borderBottom: "1px solid var(--chrome-border)",
                }}
              />
              <div style={{ padding: "5px 7px", display: "flex", flexDirection: "column", gap: 1 }}>
                <span style={{ fontSize: 11, fontWeight: 500, color: "var(--ink)" }}>
                  {s.label}
                </span>
                <span className="mono" style={{ fontSize: 9.5, color: "var(--ink-muted)" }}>
                  {s.hex}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            background: "var(--chrome-hover)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
            正文字体 · {tokens.fontSans}
          </span>
          <span
            style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1.05 }}
          >
            Aa 永
          </span>
        </div>
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            background: "var(--chrome-hover)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
            等宽 · {tokens.fontMono}
          </span>
          <span className="mono" style={{ fontSize: 22, fontWeight: 500, lineHeight: 1.15 }}>
            01:42
          </span>
        </div>
      </section>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 10px",
          borderRadius: 9,
          border: "1px solid var(--chrome-border)",
          background: "var(--chrome-solid)",
          fontSize: 11.5,
          color: "var(--ink-secondary)",
        }}
      >
        <span>圆角：{RADIUS_LABEL[tokens.radius]}</span>
        <span>密度：{DENSITY_LABEL[tokens.density]}</span>
      </div>

      <div
        style={{
          padding: 12,
          borderRadius: 10,
          background: p.bg,
          border: `1px solid ${p.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          style={{
            padding: "5px 12px",
            borderRadius: tokens.radius === "sharp" ? 4 : tokens.radius === "soft" ? 9 : 6,
            background: p.accent,
            color: p.accentFg,
            fontSize: 11.5,
            fontWeight: 600,
          }}
        >
          主按钮
        </span>
        <span
          style={{
            padding: "5px 10px",
            borderRadius: tokens.radius === "sharp" ? 4 : tokens.radius === "soft" ? 9 : 6,
            background: p.surface,
            border: `1px solid ${p.border}`,
            color: p.text,
            fontSize: 11.5,
            fontWeight: 500,
          }}
        >
          次按钮
        </span>
        <span
          style={{
            padding: "3px 8px",
            borderRadius: 999,
            background: p.accentSoft,
            color: p.accent,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          状态标签
        </span>
      </div>

      <button
        type="button"
        className="pill-btn is-primary"
        style={{ width: "100%", height: 34, justifyContent: "center", fontSize: 12 }}
        onClick={onCommentDesignSystem}
      >
        <MessageSquarePlus size={14} /> 添加批注
      </button>
    </aside>
  );
};
