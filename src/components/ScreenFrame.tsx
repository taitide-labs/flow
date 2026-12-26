import React, { useEffect, useMemo, useRef } from "react";
import {
  Expand,
  Globe,
  Laptop,
  MessageSquarePlus,
  Monitor,
  MousePointerClick,
  Play,
  ScanEye,
  Smartphone,
  Tablet,
} from "lucide-react";
import { compileTokensCss } from "@shared/tokens";
import {
  resolveDeviceChrome,
  VIEWPORTS,
  type DesignTokens,
  type DeviceChrome,
  type FlowScreen,
  type HoveredDomInfo,
  type IframeDomRect,
  type ReviewComment,
  type ViewportId,
} from "@shared/types";
import { buildScreenSrcDoc } from "@/runtime/iframeRuntime";

export type CanvasTool = "select" | "pan" | "interact" | "comment";

interface ScreenFrameProps {
  screen: FlowScreen;
  x: number;
  y: number;
  activeViewport: ViewportId;
  measuredContentHeight?: number;
  tokens: DesignTokens;
  tool: CanvasTool;
  xray: boolean;
  isSelected: boolean;
  isInteractive: boolean;
  zoom: number;
  comments: ReviewComment[];
  activeCommentId: string | null;
  hoveredDom: HoveredDomInfo | null;
  highlightedFlowIds: string[];
  flowRects: Record<string, IframeDomRect>;
  selectorRects: Record<string, IframeDomRect>;
  nodeNameByFlowId: Record<string, { title: string; kind: string; nodeId: string }>;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onChangeViewport: (vp: ViewportId) => void;
  onToggleInteract: () => void;
  onToggleCommentMode: () => void;
  onToggleXRay: () => void;
  onFocusScreen: () => void;
  onHoverFlowBinding: (
    binding: { screenId: string; flowId: string; nodeId: string } | null,
  ) => void;
  onSelectFlowNode: (nodeId: string) => void;
  onTriggerWalkthrough: (nodeId: string) => void;
  onSelectComment: (commentId: string) => void;
  onRegisterIframe: (screenId: string, el: HTMLIFrameElement | null) => void;
}

const VP_ICON: Record<ViewportId, React.ComponentType<{ size?: number }>> = {
  phone: Smartphone,
  tablet: Tablet,
  laptop: Laptop,
  wide: Monitor,
};

export const SCREEN_CHROME_HEIGHT: Record<DeviceChrome, number> = {
  none: 0,
  mobile: 30,
  tablet: 26,
  desktop: 32,
  browser: 36,
};

export const SCREEN_HEADER_HEIGHT = 38;

export const ScreenFrame: React.FC<ScreenFrameProps> = ({
  screen,
  x,
  y,
  activeViewport,
  measuredContentHeight,
  tokens,
  tool,
  xray,
  isSelected,
  isInteractive,
  comments,
  activeCommentId,
  hoveredDom,
  highlightedFlowIds,
  flowRects,
  selectorRects,
  nodeNameByFlowId,
  onSelect,
  onDragStart,
  onChangeViewport,
  onToggleInteract,
  onToggleCommentMode,
  onToggleXRay,
  onFocusScreen,
  onHoverFlowBinding,
  onSelectFlowNode,
  onTriggerWalkthrough,
  onSelectComment,
  onRegisterIframe,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const vp = VIEWPORTS[activeViewport];
  const chrome = resolveDeviceChrome(screen.platform, activeViewport, screen.deviceChrome);
  const chromeHeight = SCREEN_CHROME_HEIGHT[chrome];
  const frameHeight =
    screen.layout === "page" && measuredContentHeight
      ? Math.max(vp.height, Math.min(measuredContentHeight, 3600))
      : vp.height;

  const initialTokensRef = useRef(tokens);
  const srcDoc = useMemo(
    () => buildScreenSrcDoc(screen, initialTokensRef.current),
    [screen.id, screen.html, screen.shell],
  );

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || screen.shell !== "shared") return;
    win.postMessage({ type: "flow:updateTokensCss", css: compileTokensCss(tokens) }, "*");
  }, [tokens, screen.shell]);

  useEffect(() => {
    const timer = setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage({ type: "flow:measure" }, "*");
    }, 320);
    return () => clearTimeout(timer);
  }, [activeViewport, frameHeight]);

  const trackedSelectors = useMemo(
    () => comments.map((c) => c.selector).filter((s): s is string => Boolean(s)),
    [comments],
  );

  const iframeMode =
    tool === "comment" ? "comment" : isInteractive || tool === "interact" ? "interact" : "select";
  const lastConfigRef = useRef<string>("");

  const configJson = useMemo(
    () =>
      JSON.stringify({
        type: "flow:config",
        mode: iframeMode,
        xray,
        trackedSelectors,
        highlightedFlowIds,
      }),
    [iframeMode, xray, trackedSelectors, highlightedFlowIds],
  );

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || lastConfigRef.current === configJson) return;
    lastConfigRef.current = configJson;
    win.postMessage(JSON.parse(configJson), "*");
  }, [configJson]);

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    if (screen.shell === "shared") {
      win.postMessage({ type: "flow:updateTokensCss", css: compileTokensCss(tokens) }, "*");
    }
    lastConfigRef.current = configJson;
    win.postMessage(JSON.parse(configJson), "*");
  };

  const VpIcon = VP_ICON[activeViewport];
  const pointerIntoIframe = iframeMode === "interact" || iframeMode === "comment";

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: vp.width,
        isolation: "isolate",
        zIndex: isSelected ? 10 : 2,
        transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      onPointerDown={(e) => {
        if (tool === "pan") return;
        e.stopPropagation();
        onSelect();
      }}
    >
      <div
        onPointerDown={(e) => {
          if (tool === "pan") return;
          e.stopPropagation();
          onSelect();
          onDragStart(e);
        }}
        style={{
          height: SCREEN_HEADER_HEIGHT,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingBottom: 8,
          cursor: tool === "pan" ? "grab" : "move",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            padding: "4px 10px 4px 8px",
            borderRadius: 8,
            background: isSelected ? "var(--brand)" : "transparent",
            color: isSelected ? "var(--brand-fg)" : "var(--ink)",
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "-0.01em",
            transition: "background 140ms ease, color 140ms ease",
          }}
        >
          <VpIcon size={14} />
          <span>{screen.title}</span>
          <span
            className="mono tabular"
            style={{ fontSize: 11, opacity: isSelected ? 0.85 : 0.55, marginLeft: 2 }}
          >
            {vp.width}×{frameHeight}
          </span>
        </div>

        {screen.viewports.length > 1 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 2,
              padding: 2,
              borderRadius: 999,
              background: "var(--chrome-solid)",
              border: "1px solid var(--chrome-border)",
            }}
          >
            {screen.viewports.map((vpId) => {
              const Icon = VP_ICON[vpId];
              const spec = VIEWPORTS[vpId];
              const active = activeViewport === vpId;
              return (
                <button
                  key={vpId}
                  type="button"
                  data-tip={`${spec.label} ${spec.width}×${spec.height}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeViewport(vpId);
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    height: 24,
                    padding: active ? "0 8px" : "0 7px",
                    borderRadius: 999,
                    border: "none",
                    cursor: "pointer",
                    fontSize: 11,
                    fontWeight: 500,
                    background: active ? "var(--ink)" : "transparent",
                    color: active ? "var(--chrome-solid)" : "var(--ink-muted)",
                    transition: "background 120ms ease, color 120ms ease",
                  }}
                >
                  <Icon size={13} />
                  {active && vp.width >= 520 && <span>{spec.label}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div
        style={{
          position: "relative",
          width: vp.width,
          height: frameHeight + chromeHeight,
          borderRadius: chrome === "mobile" ? 30 : chrome === "tablet" ? 20 : 12,
          overflow: "hidden",
          background: tokens.palette.bg,
          border: isSelected ? "2px solid var(--brand)" : "1px solid var(--chrome-border)",
          boxShadow: isSelected
            ? "0 0 0 4px color-mix(in oklch, var(--brand) 14%, transparent), var(--frame-shadow)"
            : "var(--frame-shadow)",
          transition:
            "width 280ms cubic-bezier(0.22, 1, 0.36, 1), height 280ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms ease",
        }}
      >
        {chrome === "desktop" && (
          <div
            style={{
              height: chromeHeight,
              background: tokens.palette.surface,
              borderBottom: `1px solid ${tokens.palette.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 12px",
            }}
          >
            <div style={{ display: "flex", gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: 99, background: "#FF5F57" }} />
              <span style={{ width: 10, height: 10, borderRadius: 99, background: "#FEBC2E" }} />
              <span style={{ width: 10, height: 10, borderRadius: 99, background: "#28C840" }} />
            </div>
            <span className="mono" style={{ fontSize: 11, color: tokens.palette.textMuted }}>
              {screen.route ?? screen.file}
            </span>
            <span style={{ width: 38 }} />
          </div>
        )}

        {chrome === "browser" && (
          <div
            style={{
              height: chromeHeight,
              background: tokens.palette.surface,
              borderBottom: `1px solid ${tokens.palette.border}`,
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "0 12px",
            }}
          >
            <div style={{ display: "flex", gap: 5 }}>
              <span
                style={{ width: 9, height: 9, borderRadius: 99, background: tokens.palette.border }}
              />
              <span
                style={{ width: 9, height: 9, borderRadius: 99, background: tokens.palette.border }}
              />
              <span
                style={{ width: 9, height: 9, borderRadius: 99, background: tokens.palette.border }}
              />
            </div>
            <div
              className="mono"
              style={{
                flex: 1,
                maxWidth: 320,
                height: 22,
                borderRadius: 6,
                background: tokens.palette.surfaceSubtle,
                color: tokens.palette.textMuted,
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "0 8px",
                fontSize: 11,
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
              }}
            >
              <Globe size={11} style={{ flexShrink: 0 }} />
              <span>{screen.route ?? "/"}</span>
            </div>
          </div>
        )}

        {chrome === "mobile" && (
          <div
            style={{
              height: chromeHeight,
              background: tokens.palette.bg,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 20px",
              fontSize: 11,
              fontWeight: 600,
              color: tokens.palette.text,
            }}
          >
            <span className="tabular">9:41</span>
            <span
              style={{
                width: 82,
                height: 18,
                borderRadius: 99,
                background: tokens.mode === "dark" ? "#000" : "#111318",
              }}
            />
            <span className="tabular" style={{ fontSize: 10, color: tokens.palette.textMuted }}>
              5G · 100%
            </span>
          </div>
        )}

        {chrome === "tablet" && (
          <div
            style={{
              height: chromeHeight,
              background: tokens.palette.bg,
              borderBottom: `1px solid ${tokens.palette.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 16px",
              fontSize: 10.5,
              fontWeight: 600,
              color: tokens.palette.textMuted,
            }}
          >
            <span className="tabular">9:41</span>
            <span className="tabular">Wi-Fi · 100%</span>
          </div>
        )}

        <div
          style={{ position: "relative", width: vp.width, height: frameHeight, overflow: "hidden" }}
        >
          <iframe
            ref={(el) => {
              iframeRef.current = el;
              onRegisterIframe(screen.id, el);
            }}
            title={screen.title}
            srcDoc={srcDoc}
            onLoad={handleIframeLoad}
            sandbox="allow-scripts"
            style={{
              width: "100%",
              height: "100%",
              border: "none",
              display: "block",
              background: tokens.palette.bg,
              pointerEvents: pointerIntoIframe ? "auto" : "none",
            }}
          />

          {!pointerIntoIframe && (
            <div
              onPointerDown={(e) => {
                if (tool === "pan") return;
                e.stopPropagation();
                onSelect();
                onDragStart(e);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onToggleInteract();
              }}
              style={{
                position: "absolute",
                inset: 0,
                cursor: tool === "pan" ? "grab" : "default",
              }}
            />
          )}

          {!pointerIntoIframe &&
            !xray &&
            Object.entries(flowRects).map(([flowId, rect]) => {
              const binding = nodeNameByFlowId[flowId];
              if (!binding || !rect.visible) return null;
              const isCmd = binding.kind === "command";
              return (
                <div
                  key={`hotspot-bind-${flowId}`}
                  data-flow-bind-node={binding.nodeId}
                  onMouseEnter={() =>
                    onHoverFlowBinding({ screenId: screen.id, flowId, nodeId: binding.nodeId })
                  }
                  onMouseLeave={() => onHoverFlowBinding(null)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onToggleInteract();
                  }}
                  onPointerDown={(e) => {
                    if (tool === "pan") return;
                    e.stopPropagation();
                    const sx = e.clientX;
                    const sy = e.clientY;
                    let dragged = false;
                    const onMove = (mv: PointerEvent) => {
                      if (Math.hypot(mv.clientX - sx, mv.clientY - sy) > 5) {
                        dragged = true;
                        window.removeEventListener("pointermove", onMove);
                      }
                    };
                    const onUp = () => {
                      window.removeEventListener("pointermove", onMove);
                      window.removeEventListener("pointerup", onUp);
                      if (!dragged) {
                        onSelectFlowNode(binding.nodeId);
                      }
                    };
                    window.addEventListener("pointermove", onMove);
                    window.addEventListener("pointerup", onUp);
                    onDragStart(e);
                  }}
                  data-tip={`${isCmd ? "命令" : "视图"}：${binding.title}`}
                  style={{
                    position: "absolute",
                    left: rect.x,
                    top: rect.y,
                    width: rect.width,
                    height: rect.height,
                    borderRadius: 6,
                    cursor: "pointer",
                    zIndex: isCmd ? 7 : 4,
                    background: "transparent",
                  }}
                />
              );
            })}

          {xray &&
            Object.entries(flowRects).map(([flowId, rect]) => {
              const binding = nodeNameByFlowId[flowId];
              if (!binding || !rect.visible) return null;
              const isCmd = binding.kind === "command";
              return (
                <button
                  key={flowId}
                  type="button"
                  onMouseEnter={() =>
                    onHoverFlowBinding({ screenId: screen.id, flowId, nodeId: binding.nodeId })
                  }
                  onMouseLeave={() => onHoverFlowBinding(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCmd) onTriggerWalkthrough(binding.nodeId);
                    else onSelectFlowNode(binding.nodeId);
                  }}
                  style={{
                    position: "absolute",
                    left: Math.max(4, Math.min(vp.width - 118, rect.x)),
                    top: Math.max(4, rect.y - 22),
                    pointerEvents: "auto",
                    border: "none",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    padding: "2px 7px",
                    borderRadius: 5,
                    fontSize: 10,
                    fontWeight: 600,
                    background: isCmd ? "var(--em-cmd-accent)" : "var(--em-rm-accent)",
                    color: "#fff",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
                    whiteSpace: "nowrap",
                    zIndex: 10,
                  }}
                >
                  {isCmd && <Play size={9} />}
                  <span>{binding.title}</span>
                </button>
              );
            })}

          {tool === "comment" &&
            hoveredDom &&
            hoveredDom.screenId === screen.id &&
            hoveredDom.rect.visible && (
              <div
                style={{
                  position: "absolute",
                  left: hoveredDom.rect.x,
                  top: hoveredDom.rect.y,
                  width: hoveredDom.rect.width,
                  height: hoveredDom.rect.height,
                  border: "2px solid var(--brand)",
                  background: "color-mix(in oklch, var(--brand) 10%, transparent)",
                  borderRadius: 4,
                  pointerEvents: "none",
                  zIndex: 12,
                  transition: "all 60ms ease-out",
                }}
              >
                <div
                  className="mono"
                  style={{
                    position: "absolute",
                    left: -2,
                    top: hoveredDom.rect.y > 26 ? -24 : hoveredDom.rect.height + 4,
                    background: "var(--brand)",
                    color: "#fff",
                    fontSize: 10.5,
                    fontWeight: 500,
                    padding: "2px 7px",
                    borderRadius: 5,
                    whiteSpace: "nowrap",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>{hoveredDom.flowId ?? hoveredDom.tag}</span>
                  {hoveredDom.commandId && <span style={{ opacity: 0.85 }}>→ 命令</span>}
                  {hoveredDom.viewId && <span style={{ opacity: 0.85 }}>← 视图</span>}
                </div>
              </div>
            )}

          {comments.map((comment, idx) => {
            const selRect = comment.selector ? selectorRects[comment.selector] : undefined;
            const flowRect = comment.flowId ? flowRects[comment.flowId] : undefined;
            const rect = selRect ?? flowRect;
            if (!rect || !rect.visible) return null;

            const pinX = Math.min(vp.width - 16, Math.max(16, rect.x + rect.width - 2));
            const pinY = Math.min(frameHeight - 16, Math.max(16, rect.y + 2));

            const isActive = activeCommentId === comment.id;

            return (
              <button
                key={comment.id}
                type="button"
                aria-label={`批注 ${idx + 1}：${comment.body}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectComment(comment.id);
                }}
                className="tabular"
                style={{
                  position: "absolute",
                  left: pinX,
                  top: pinY,
                  transform: "translate(-50%, -50%)",
                  width: isActive ? 26 : 22,
                  height: isActive ? 26 : 22,
                  borderRadius: "50% 50% 50% 4px",
                  border: "2px solid #fff",
                  background:
                    comment.category === "decision" ? "var(--em-evt-accent)" : "var(--brand)",
                  color: "#fff",
                  fontSize: 10.5,
                  fontWeight: 700,
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                  boxShadow: isActive
                    ? "0 0 0 4px color-mix(in oklch, var(--brand) 28%, transparent), 0 4px 10px rgba(0,0,0,0.26)"
                    : "0 2px 8px rgba(0,0,0,0.22)",
                  zIndex: isActive ? 18 : 14,
                  transition: "width 140ms ease, height 140ms ease",
                }}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {isSelected && (
        <div
          className="chrome-surface"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            left: vp.width + 12,
            top: SCREEN_HEADER_HEIGHT,
            padding: 5,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            zIndex: 25,
          }}
        >
          <button
            type="button"
            className={`icon-btn ${isInteractive ? "is-brand" : ""}`}
            data-tip="页面交互 (I)"
            data-tip-side="right"
            onClick={onToggleInteract}
          >
            <MousePointerClick size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${tool === "comment" ? "is-brand" : ""}`}
            data-tip="批注 (C)"
            data-tip-side="right"
            onClick={onToggleCommentMode}
          >
            <MessageSquarePlus size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${xray ? "is-brand" : ""}`}
            data-tip="流程透视 (X)"
            data-tip-side="right"
            onClick={onToggleXRay}
          >
            <ScanEye size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            data-tip="聚焦页面 (⇧2)"
            data-tip-side="right"
            onClick={onFocusScreen}
          >
            <Expand size={16} />
          </button>
        </div>
      )}
    </div>
  );
};
