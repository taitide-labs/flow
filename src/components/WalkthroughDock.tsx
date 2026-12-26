import React from "react";
import { ChevronLeft, ChevronRight, FileSearch, Pause, Play, RotateCcw, X } from "lucide-react";
import type { WalkthroughStep } from "@/canvas/eventLayout";

interface WalkthroughDockProps {
  steps: WalkthroughStep[];
  currentIndex: number;
  isAutoPlaying: boolean;
  onPrev: () => void;
  onNext: () => void;
  onJump: (index: number) => void;
  onToggleAutoPlay: () => void;
  onInspectCurrent: () => void;
  onClose: () => void;
}

const PHASE_COLOR: Record<WalkthroughStep["phase"], { bg: string; color: string }> = {
  ui_trigger: { bg: "var(--brand-soft)", color: "var(--brand)" },
  command: { bg: "var(--em-cmd-bg)", color: "var(--em-cmd-accent)" },
  event: { bg: "var(--em-evt-bg)", color: "var(--em-evt-accent)" },
  read_model: { bg: "var(--em-rm-bg)", color: "var(--em-rm-accent)" },
  automation: { bg: "var(--em-auto-bg)", color: "var(--em-auto-accent)" },
  ui_projection: { bg: "var(--em-rm-bg)", color: "var(--em-rm-accent)" },
};

export const WalkthroughDock: React.FC<WalkthroughDockProps> = ({
  steps,
  currentIndex,
  isAutoPlaying,
  onPrev,
  onNext,
  onJump,
  onToggleAutoPlay,
  onInspectCurrent,
  onClose,
}) => {
  const step = steps[currentIndex];
  if (!step) return null;

  const badgeStyle = PHASE_COLOR[step.phase];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === steps.length - 1;

  return (
    <div
      className="chrome-surface"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        left: "50%",
        bottom: 18,
        transform: "translateX(-50%)",
        width: 580,
        maxWidth: "calc(100vw - 260px)",
        padding: "12px 14px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        zIndex: 85,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {steps.map((s, idx) => {
          const isCurrent = idx === currentIndex;
          const isDone = idx < currentIndex;
          return (
            <button
              key={s.index}
              type="button"
              data-tip={`第 ${idx + 1} 步：${s.title}`}
              onClick={() => onJump(idx)}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 999,
                border: "none",
                padding: 0,
                cursor: "pointer",
                background: isCurrent
                  ? "var(--brand)"
                  : isDone
                    ? "color-mix(in oklch, var(--brand) 48%, transparent)"
                    : "var(--chrome-border)",
                transition: "background 160ms ease",
              }}
            />
          );
        })}
      </div>

      <div
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: 999,
                background: badgeStyle.bg,
                color: badgeStyle.color,
                whiteSpace: "nowrap",
              }}
            >
              {step.badge}
            </span>
            <span
              style={{
                fontSize: 13.5,
                fontWeight: 650,
                color: "var(--ink)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {step.title}
            </span>
            <span
              className="mono tabular"
              style={{ fontSize: 11, color: "var(--ink-muted)", flexShrink: 0 }}
            >
              {currentIndex + 1} / {steps.length}
            </span>
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--ink-secondary)",
              lineHeight: 1.45,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {step.description}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
          {step.nodeIds.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              data-tip="节点详情"
              style={{ width: 32, height: 32 }}
              onClick={onInspectCurrent}
            >
              <FileSearch size={15} />
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            data-tip={isAutoPlaying ? "暂停" : "自动播放"}
            style={{ width: 32, height: 32 }}
            onClick={onToggleAutoPlay}
          >
            {isAutoPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            data-tip="上一步 (←)"
            disabled={isFirst}
            style={{ width: 32, height: 32, opacity: isFirst ? 0.35 : 1 }}
            onClick={onPrev}
          >
            <ChevronLeft size={16} />
          </button>

          {isLast ? (
            <button
              type="button"
              className="pill-btn is-primary"
              data-tip="重新播放"
              style={{ height: 32, padding: "0 12px", fontSize: 12 }}
              onClick={() => onJump(0)}
            >
              <RotateCcw size={13} /> 重播
            </button>
          ) : (
            <button
              type="button"
              className="pill-btn is-primary"
              data-tip="下一步 (→)"
              style={{ height: 32, padding: "0 12px", fontSize: 12 }}
              onClick={onNext}
            >
              下一步 <ChevronRight size={14} />
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            data-tip="关闭 (Esc)"
            style={{ width: 30, height: 30 }}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
