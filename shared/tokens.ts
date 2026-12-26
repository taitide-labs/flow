import type { DesignTokens, RadiusScale } from "./types.js";

export interface AccentPreset {
  name: string;
  accent: string;
  softLight: string;
  softDark: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { name: "钴蓝", accent: "#2563EB", softLight: "#EFF6FF", softDark: "#172554" },
  { name: "靛紫", accent: "#6D28D9", softLight: "#F5F3FF", softDark: "#2E1065" },
  { name: "翠绿", accent: "#059669", softLight: "#ECFDF5", softDark: "#064E3B" },
  { name: "琥珀", accent: "#D97706", softLight: "#FFFBEB", softDark: "#451A03" },
  { name: "曜黑", accent: "#18181B", softLight: "#F4F4F5", softDark: "#27272A" },
];

export function buildPalette(
  mode: "light" | "dark",
  accent: string,
  neutralTint: DesignTokens["neutralTint"],
): DesignTokens["palette"] {
  const preset = ACCENT_PRESETS.find((p) => p.accent.toLowerCase() === accent.toLowerCase());
  const isDark = mode === "dark";

  const neutrals = {
    zinc: isDark
      ? {
          bg: "#0B0C0E",
          surface: "#131519",
          subtle: "#1B1E24",
          border: "#262A32",
          text: "#F4F5F7",
          muted: "#8E96A4",
        }
      : {
          bg: "#FFFFFF",
          surface: "#FAFAFB",
          subtle: "#F3F4F6",
          border: "#E5E7EB",
          text: "#111318",
          muted: "#6B7280",
        },
    slate: isDark
      ? {
          bg: "#0B1120",
          surface: "#111827",
          subtle: "#1E293B",
          border: "#293548",
          text: "#F8FAFC",
          muted: "#94A3B8",
        }
      : {
          bg: "#FFFFFF",
          surface: "#F8FAFC",
          subtle: "#F1F5F9",
          border: "#E2E8F0",
          text: "#0F172A",
          muted: "#64748B",
        },
    stone: isDark
      ? {
          bg: "#100F0E",
          surface: "#1A1816",
          subtle: "#24211E",
          border: "#302C28",
          text: "#FAF9F7",
          muted: "#A19B93",
        }
      : {
          bg: "#FFFEFC",
          surface: "#FAF8F5",
          subtle: "#F3F0EA",
          border: "#E7E2DA",
          text: "#1C1917",
          muted: "#78716C",
        },
  }[neutralTint];

  const effectiveAccent = isDark && accent.toLowerCase() === "#18181b" ? "#F4F4F5" : accent;
  const effectiveAccentFg = isDark && accent.toLowerCase() === "#18181b" ? "#111318" : "#FFFFFF";

  return {
    bg: neutrals.bg,
    surface: neutrals.surface,
    surfaceSubtle: neutrals.subtle,
    border: neutrals.border,
    text: neutrals.text,
    textMuted: neutrals.muted,
    accent: effectiveAccent,
    accentSoft: preset
      ? isDark
        ? preset.softDark
        : preset.softLight
      : isDark
        ? "#1E293B"
        : "#EFF6FF",
    accentFg: effectiveAccentFg,
    success: isDark ? "#34D399" : "#059669",
    warning: isDark ? "#FBBF24" : "#D97706",
    danger: isDark ? "#F87171" : "#DC2626",
  };
}

export function radiusToPx(scale: RadiusScale): { sm: string; md: string; lg: string } {
  if (scale === "sharp") return { sm: "3px", md: "5px", lg: "8px" };
  if (scale === "soft") return { sm: "8px", md: "12px", lg: "18px" };
  return { sm: "5px", md: "8px", lg: "12px" };
}

export function compileTokensCss(tokens: DesignTokens): string {
  const r = radiusToPx(tokens.radius);
  const p = tokens.palette;
  const padScale = tokens.density === "compact" ? 0.85 : 1;

  return `
:root {
  --fl-bg: ${p.bg};
  --fl-surface: ${p.surface};
  --fl-surface-subtle: ${p.surfaceSubtle};
  --fl-border: ${p.border};
  --fl-text: ${p.text};
  --fl-muted: ${p.textMuted};
  --fl-accent: ${p.accent};
  --fl-accent-soft: ${p.accentSoft};
  --fl-accent-fg: ${p.accentFg};
  --fl-success: ${p.success};
  --fl-warning: ${p.warning};
  --fl-danger: ${p.danger};
  --fl-radius-sm: ${r.sm};
  --fl-radius-md: ${r.md};
  --fl-radius-lg: ${r.lg};
  --fl-font-sans: ${tokens.fontSans}, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --fl-font-mono: ${tokens.fontMono}, ui-monospace, SFMono-Regular, Menlo, monospace;
  --fl-pad-scale: ${padScale};
  color-scheme: ${tokens.mode};
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--fl-bg);
  color: var(--fl-text);
  font-family: var(--fl-font-sans);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
button, input, textarea, select {
  font: inherit;
  color: inherit;
}
code, pre, .fl-mono {
  font-family: var(--fl-font-mono);
  font-variant-numeric: tabular-nums;
}
.fl-num { font-variant-numeric: tabular-nums; }

.fl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: calc(30px * var(--fl-pad-scale));
  padding: 0 calc(11px * var(--fl-pad-scale));
  border-radius: var(--fl-radius-sm);
  border: 1px solid var(--fl-border);
  background: var(--fl-surface);
  color: var(--fl-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, transform 100ms ease, opacity 120ms ease;
  white-space: nowrap;
}
.fl-btn:hover { background: var(--fl-surface-subtle); }
.fl-btn:active { transform: scale(0.98); }
.fl-btn-primary {
  background: var(--fl-accent);
  border-color: var(--fl-accent);
  color: var(--fl-accent-fg);
}
.fl-btn-primary:hover { filter: brightness(1.06); background: var(--fl-accent); }
.fl-btn-success {
  background: var(--fl-success);
  border-color: var(--fl-success);
  color: #fff;
}
.fl-btn-danger-ghost {
  background: transparent;
  border-color: var(--fl-border);
  color: var(--fl-danger);
}
.fl-btn-danger-ghost:hover {
  background: color-mix(in srgb, var(--fl-danger) 10%, transparent);
  border-color: color-mix(in srgb, var(--fl-danger) 35%, transparent);
}
.fl-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  border: 1px solid var(--fl-border);
  background: var(--fl-surface-subtle);
  color: var(--fl-muted);
}
.fl-badge-accent {
  background: var(--fl-accent-soft);
  color: var(--fl-accent);
  border-color: color-mix(in srgb, var(--fl-accent) 24%, transparent);
}
.fl-badge-success {
  background: color-mix(in srgb, var(--fl-success) 12%, transparent);
  color: var(--fl-success);
  border-color: color-mix(in srgb, var(--fl-success) 25%, transparent);
}
.fl-badge-warn {
  background: color-mix(in srgb, var(--fl-warning) 14%, transparent);
  color: var(--fl-warning);
  border-color: color-mix(in srgb, var(--fl-warning) 28%, transparent);
}
.fl-card {
  background: var(--fl-surface);
  border: 1px solid var(--fl-border);
  border-radius: var(--fl-radius-md);
}
.fl-input {
  width: 100%;
  border: 1px solid var(--fl-border);
  background: var(--fl-bg);
  color: var(--fl-text);
  border-radius: var(--fl-radius-sm);
  padding: 6px 10px;
  font-size: 12.5px;
  outline: none;
}
.fl-input:focus {
  border-color: var(--fl-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--fl-accent) 18%, transparent);
}
::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--fl-muted) 28%, transparent); border-radius: 99px; }
::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--fl-muted) 48%, transparent); }
`.trim();
}

export function compileTailwindThemeCss(): string {
  return `
@theme {
  --color-bg: var(--fl-bg);
  --color-surface: var(--fl-surface);
  --color-surface-subtle: var(--fl-surface-subtle);
  --color-border: var(--fl-border);
  --color-ink: var(--fl-text);
  --color-muted: var(--fl-muted);
  --color-accent: var(--fl-accent);
  --color-accent-soft: var(--fl-accent-soft);
  --color-accent-fg: var(--fl-accent-fg);
  --color-success: var(--fl-success);
  --color-warning: var(--fl-warning);
  --color-danger: var(--fl-danger);
  --radius-sm: var(--fl-radius-sm);
  --radius-md: var(--fl-radius-md);
  --radius-lg: var(--fl-radius-lg);
  --font-sans: var(--fl-font-sans);
  --font-mono: var(--fl-font-mono);
}
`.trim();
}
