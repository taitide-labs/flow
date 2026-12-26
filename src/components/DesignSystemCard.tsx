import React from "react";
import { Moon, Palette, Sun } from "lucide-react";
import { ACCENT_PRESETS, buildPalette } from "@shared/tokens";
import type { DensityScale, DesignTokens, RadiusScale } from "@shared/types";

interface DesignSystemCardProps {
  tokens: DesignTokens;
  x: number;
  y: number;
  onDragStart: (e: React.PointerEvent) => void;
  onUpdateTokens: (next: DesignTokens) => void;
}

export const DesignSystemCard: React.FC<DesignSystemCardProps> = ({
  tokens,
  x,
  y,
  onDragStart,
  onUpdateTokens,
}) => {
  const applyChange = (patch: Partial<Pick<DesignTokens, "mode" | "accent" | "accentName" | "neutralTint" | "radius" | "density">>) => {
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
    { id: "sharp", label: "Sharp" },
    { id: "balanced", label: "Balanced" },
    { id: "soft", label: "Soft" },
  ];

  const densities: { id: DensityScale; label: string }[] = [
    { id: "compact", label: "Compact" },
    { id: "comfortable", label: "Comfort" },
  ];

  const neutralTints: DesignTokens["neutralTint"][] = ["zinc", "slate", "stone"];

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 340,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Stitch-style minimal card title above */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          onDragStart(e);
        }}
        style={{
          height: 34,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingBottom: 8,
          cursor: "move",
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 500, color: "var(--ink)" }}>
          <Palette size={14} />
          <span>{tokens.name}</span>
        </div>
        <span className="mono" style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
          .flow/tokens.json
        </span>
      </div>

      {/* Stitch-inspired Design System Bento Card */}
      <div
        style={{
          borderRadius: 16,
          background: "var(--chrome-solid)",
          border: "1px solid var(--chrome-border)",
          boxShadow: "var(--frame-shadow)",
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {/* Mode + Accent Swatches */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-secondary)" }}>Palette</span>
            <div
              style={{
                display: "inline-flex",
                background: "var(--chrome-hover)",
                padding: 2,
                borderRadius: 999,
                gap: 2,
              }}
            >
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
                <Sun size={12} /> Light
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
                <Moon size={12} /> Dark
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
                    height: 36,
                    borderRadius: 9,
                    border: active ? "2px solid var(--ink)" : "1px solid var(--chrome-border)",
                    background: preset.accent,
                    cursor: "pointer",
                    position: "relative",
                    boxShadow: active ? "0 0 0 2px var(--chrome-solid) inset" : "none",
                    transition: "transform 120ms ease",
                  }}
                />
              );
            })}
          </div>

          {/* Tonal Strip Preview */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 4 }}>
            {[
              { label: "BG", color: tokens.palette.bg },
              { label: "Surf", color: tokens.palette.surface },
              { label: "Sub", color: tokens.palette.surfaceSubtle },
              { label: "Bdr", color: tokens.palette.border },
              { label: "Acc", color: tokens.palette.accent },
              { label: "Ink", color: tokens.palette.text },
            ].map((swatch) => (
              <div key={swatch.label} style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "center" }}>
                <div
                  style={{
                    width: "100%",
                    height: 20,
                    borderRadius: 5,
                    background: swatch.color,
                    border: "1px solid var(--chrome-border)",
                  }}
                />
                <span className="mono" style={{ fontSize: 9.5, color: "var(--ink-muted)" }}>
                  {swatch.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Typography Bento */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: "var(--chrome-hover)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 6,
            }}
          >
            <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>{tokens.fontSans}</span>
            <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1 }}>Aa</span>
          </div>
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              background: "var(--chrome-hover)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 6,
            }}
          >
            <span style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>{tokens.fontMono}</span>
            <span className="mono" style={{ fontSize: 24, fontWeight: 500, lineHeight: 1.1 }}>
              01
            </span>
          </div>
        </div>

        {/* Surface Tint / Radius / Density Controls */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>Radius</span>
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
                    fontSize: 11,
                    fontWeight: 500,
                    cursor: "pointer",
                    background: tokens.radius === r.id ? "var(--chrome-solid)" : "transparent",
                    color: tokens.radius === r.id ? "var(--ink)" : "var(--ink-muted)",
                    boxShadow: tokens.radius === r.id ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                  }}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>Neutral</span>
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
                    fontSize: 11,
                    fontWeight: 500,
                    textTransform: "capitalize",
                    cursor: "pointer",
                    background: tokens.neutralTint === tint ? "var(--chrome-solid)" : "transparent",
                    color: tokens.neutralTint === tint ? "var(--ink)" : "var(--ink-muted)",
                    boxShadow: tokens.neutralTint === tint ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                  }}
                >
                  {tint}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>Density</span>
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
                    fontSize: 11,
                    fontWeight: 500,
                    cursor: "pointer",
                    background: tokens.density === d.id ? "var(--chrome-solid)" : "transparent",
                    color: tokens.density === d.id ? "var(--ink)" : "var(--ink-muted)",
                    boxShadow: tokens.density === d.id ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                  }}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Primitive Preview */}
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
            Primary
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
            Secondary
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
            Token
          </span>
        </div>
      </div>
    </div>
  );
};
