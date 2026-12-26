import React from "react";
import { Moon, Palette, Sun, X } from "lucide-react";
import { ACCENT_PRESETS, buildPalette } from "@shared/tokens";
import type { DensityScale, DesignTokens, RadiusScale } from "@shared/types";

interface DesignSystemDrawerProps {
  tokens: DesignTokens;
  onClose: () => void;
  onUpdateTokens: (next: DesignTokens) => void;
}

const TINT_LABELS: Record<DesignTokens["neutralTint"], string> = {
  zinc: "冷灰",
  slate: "岩青",
  stone: "暖石",
};

export const DesignSystemCard: React.FC<DesignSystemDrawerProps> = ({
  tokens,
  onClose,
  onUpdateTokens,
}) => {
  const applyChange = (
    patch: Partial<Pick<DesignTokens, "mode" | "accent" | "accentName" | "neutralTint" | "radius" | "density">>,
  ) => {
    const mode = patch.mode ?? tokens.mode;
    const accent = patch.accent ?? tokens.accent;
    const neutralTint = patch.neutralTint ?? tokens.neutralTint;
    onUpdateTokens({
      ...tokens,
      ...patch,
      palette: buildPalette(mode, accent, neutralTint),
    });
  };

  const radii: { id: RadiusScale; label: string }[] = [
    { id: "sharp", label: "利落" },
    { id: "balanced", label: "均衡" },
    { id: "soft", label: "柔和" },
  ];

  const densities: { id: DensityScale; label: string }[] = [
    { id: "compact", label: "紧凑" },
    { id: "comfortable", label: "舒适" },
  ];

  const neutralTints: DesignTokens["neutralTint"][] = ["zinc", "slate", "stone"];

  return (
    <aside
      className="chrome-surface thin-scroll"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: 64,
        right: 72,
        width: 332,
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
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 600 }}>
          <Palette size={15} style={{ color: "var(--brand)" }} />
          <span>统一设计系统 · {tokens.name}</span>
        </div>
        <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} title="关闭">
          <X size={15} />
        </button>
      </div>

      {/* 明暗模式与强调色 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-secondary)" }}>主题色盘</span>
          <div style={{ display: "inline-flex", background: "var(--chrome-hover)", padding: 2, borderRadius: 999, gap: 2 }}>
            <button
              type="button"
              className="pill-btn"
              style={{
                height: 24,
                padding: "0 9px",
                fontSize: 11,
                background: tokens.mode === "light" ? "var(--chrome-solid)" : "transparent",
                color: tokens.mode === "light" ? "var(--ink)" : "var(--ink-muted)",
              }}
              onClick={() => applyChange({ mode: "light" })}
            >
              <Sun size={12} /> 浅色
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{
                height: 24,
                padding: "0 9px",
                fontSize: 11,
                background: tokens.mode === "dark" ? "var(--chrome-solid)" : "transparent",
                color: tokens.mode === "dark" ? "var(--ink)" : "var(--ink-muted)",
              }}
              onClick={() => applyChange({ mode: "dark" })}
            >
              <Moon size={12} /> 深色
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 7 }}>
          {ACCENT_PRESETS.map((preset) => {
            const active = tokens.accent.toLowerCase() === preset.accent.toLowerCase();
            return (
              <button
                key={preset.name}
                type="button"
                title={preset.name}
                onClick={() => applyChange({ accent: preset.accent, accentName: preset.name })}
                style={{
                  height: 34,
                  borderRadius: 9,
                  border: active ? "2px solid var(--ink)" : "1px solid var(--chrome-border)",
                  background: preset.accent,
                  cursor: "pointer",
                  boxShadow: active ? "0 0 0 2px var(--chrome-solid) inset" : "none",
                }}
              />
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 4 }}>
          {[
            { label: "背景", color: tokens.palette.bg },
            { label: "表面", color: tokens.palette.surface },
            { label: "次级", color: tokens.palette.surfaceSubtle },
            { label: "描边", color: tokens.palette.border },
            { label: "主色", color: tokens.palette.accent },
            { label: "文字", color: tokens.palette.text },
          ].map((swatch) => (
            <div key={swatch.label} style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "center" }}>
              <div
                style={{
                  width: "100%",
                  height: 18,
                  borderRadius: 5,
                  background: swatch.color,
                  border: "1px solid var(--chrome-border)",
                }}
              />
              <span style={{ fontSize: 10, color: "var(--ink-muted)" }}>{swatch.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 圆角 / 中性色 / 密度 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ink-secondary)" }}>圆角</span>
          <div style={{ display: "inline-flex", background: "var(--chrome-hover)", padding: 2, borderRadius: 8, gap: 2 }}>
            {radii.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => applyChange({ radius: r.id })}
                style={{
                  border: "none",
                  borderRadius: 6,
                  padding: "4px 9px",
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: tokens.radius === r.id ? "var(--chrome-solid)" : "transparent",
                  color: tokens.radius === r.id ? "var(--ink)" : "var(--ink-muted)",
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ink-secondary)" }}>中性基调</span>
          <div style={{ display: "inline-flex", background: "var(--chrome-hover)", padding: 2, borderRadius: 8, gap: 2 }}>
            {neutralTints.map((tint) => (
              <button
                key={tint}
                type="button"
                onClick={() => applyChange({ neutralTint: tint })}
                style={{
                  border: "none",
                  borderRadius: 6,
                  padding: "4px 9px",
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: tokens.neutralTint === tint ? "var(--chrome-solid)" : "transparent",
                  color: tokens.neutralTint === tint ? "var(--ink)" : "var(--ink-muted)",
                }}
              >
                {TINT_LABELS[tint]}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ink-secondary)" }}>信息密度</span>
          <div style={{ display: "inline-flex", background: "var(--chrome-hover)", padding: 2, borderRadius: 8, gap: 2 }}>
            {densities.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => applyChange({ density: d.id })}
                style={{
                  border: "none",
                  borderRadius: 6,
                  padding: "4px 9px",
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: tokens.density === d.id ? "var(--chrome-solid)" : "transparent",
                  color: tokens.density === d.id ? "var(--ink)" : "var(--ink-muted)",
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 组件实时预览 */}
      <div
        style={{
          padding: 12,
          borderRadius: 10,
          background: tokens.palette.bg,
          border: `1px solid ${tokens.palette.border}`,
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
            background: tokens.palette.accent,
            color: tokens.palette.accentFg,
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
            background: tokens.palette.surface,
            border: `1px solid ${tokens.palette.border}`,
            color: tokens.palette.text,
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
            background: tokens.palette.accentSoft,
            color: tokens.palette.accent,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          令牌同步
        </span>
      </div>

      <div className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
        实时注入所有屏幕 · .flow/tokens.json
      </div>
    </aside>
  );
};
