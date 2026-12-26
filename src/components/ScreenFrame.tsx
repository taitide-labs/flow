import React, { useEffect, useMemo, useRef } from "react";
import {
  Code2,
  Expand,
  Globe,
  Laptop,
  MessageSquarePlus,
  Monitor,
  MousePointerClick,
  ScanEye,
  Smartphone,
  Tablet,
} from "lucide-react";
import { compileTokensCss } from "@shared/tokens";
import {
  BREAKPOINT_ORDER,
  BREAKPOINTS,
  type BreakpointId,
  type DesignTokens,
  type FlowComment,
  type FlowScreen,
  type HoveredDomInfo,
  type IframeDomRect,
} from "@shared/types";
import { buildScreenSrcDoc } from "@/runtime/iframeRuntime";

export type CanvasTool = "select" | "pan" | "interact" | "comment";

interface ScreenFrameProps {
  screen: FlowScreen;
  tokens: DesignTokens;
  tool: CanvasTool;
  xray: boolean;
  isSelected: boolean;
  isInteractive: boolean;
  zoom: number;
  comments: FlowComment[];
  activeCommentId: string | null;
  hoveredDom: HoveredDomInfo | null;
  highlightedFlowIds: string[];
  flowRects: Record<string, IframeDomRect>;
  selectorRects: Record<string, IframeDomRect>;
  nodeNameByFlowId: Record<string, { title: string; kind: string }>;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onChangeBreakpoint: (bp: BreakpointId) => void;
  onToggleInteract: () => void;
  onToggleCommentMode: () => void;
  onToggleXRay: () => void;
  onFocusScreen: () => void;
  onOpenCodeEditor: () => void;
  onSelectComment: (commentId: string) => void;
  onRegisterIframe: (screenId: string, el: HTMLIFrameElement | null) => void;
}

const BP_ICON: Record<BreakpointId, React.ComponentType<{ size?: number }>> = {
  mobile: Smartphone,
  tablet: Tablet,
  desktop: Laptop,
  wide: Monitor,
};

export const SCREEN_CHROME_HEIGHT: Record<FlowScreen["deviceChrome"], number> = {
  none: 0,
  mobile: 30,
  desktop: 32,
  browser: 36,
};

export const SCREEN_HEADER_HEIGHT = 34;

export const ScreenFrame: React.FC<ScreenFrameProps> = ({
  screen,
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
  onChangeBreakpoint,
  onToggleInteract,
  onToggleCommentMode,
  onToggleXRay,
  onFocusScreen,
  onOpenCodeEditor,
  onSelectComment,
  onRegisterIframe,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const bp = BREAKPOINTS[screen.breakpoint];
  const chromeHeight = SCREEN_CHROME_HEIGHT[screen.deviceChrome];

  // Keep srcDoc memoized only on screen.id, screen.html, and screen.shell so design-token changes hot-swap CSS without reloading!
  const initialTokensRef = useRef(tokens);
  const srcDoc = useMemo(
    () => buildScreenSrcDoc(screen, initialTokensRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screen.id, screen.html, screen.shell],
  );

  // Live-update Design System tokens inside iframe with zero reload & zero scroll loss
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || screen.shell !== "shared") return;
    win.postMessage({ type: "flow:updateTokensCss", css: compileTokensCss(tokens) }, "*");
  }, [tokens, screen.shell]);

  // Sync mode, xray, highlightedFlowIds, and tracked comment selectors to iframe (only when changed!)
  const trackedSelectors = useMemo(
    () => comments.map((c) => c.selector).filter((s): s is string => Boolean(s)),
    [comments],
  );

  const iframeMode = tool === "comment" ? "comment" : isInteractive || tool === "interact" ? "interact" : "select";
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

  const BpIcon = BP_ICON[screen.breakpoint];
  const pointerIntoIframe = iframeMode === "interact" || iframeMode === "comment";
  const openComments = comments.filter((c) => c.status === "open");

  return (
    <div
      style={{
        position: "absolute",
        left: screen.x,
        top: screen.y,
        width: bp.width,
        transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      onPointerDown={(e) => {
        if (tool === "pan") return;
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Stitch-style clean minimal header above frame */}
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
            fontWeight: 500,
            letterSpacing: "-0.01em",
            transition: "background 140ms ease, color 140ms ease",
          }}
        >
          <BpIcon size={14} />
          <span>{screen.title}</span>
          <span
            className="mono tabular"
            style={{
              fontSize: 11,
              opacity: isSelected ? 0.85 : 0.55,
              marginLeft: 2,
            }}
          >
            {bp.width}×{bp.height}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {isInteractive && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: "var(--brand)",
                background: "var(--brand-soft)",
                padding: "2px 8px",
                borderRadius: 999,
              }}
            >
              Live
            </span>
          )}
          {openComments.length > 0 && (
            <span
              className="tabular"
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: "var(--em-evt-ink)",
                background: "var(--em-evt-bg)",
                border: "1px solid var(--em-evt-border)",
                padding: "2px 7px",
                borderRadius: 999,
              }}
            >
              {openComments.length}
            </span>
          )}
        </div>
      </div>

      {/* Fixed-viewport Frame Body (scrollable vertically inside!) */}
      <div
        style={{
          position: "relative",
          width: bp.width,
          height: bp.height + chromeHeight,
          borderRadius: screen.deviceChrome === "mobile" ? 30 : 12,
          overflow: "hidden",
          background: tokens.palette.bg,
          border: isSelected ? "2px solid var(--brand)" : "1px solid var(--chrome-border)",
          boxShadow: isSelected
            ? "0 0 0 4px color-mix(in oklch, var(--brand) 14%, transparent), var(--frame-shadow)"
            : "var(--frame-shadow)",
          transition: "width 280ms cubic-bezier(0.22, 1, 0.36, 1), height 280ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms ease",
        }}
      >
        {/* Subtle Device Chrome */}
        {screen.deviceChrome === "desktop" && (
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

        {screen.deviceChrome === "browser" && (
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
              <span style={{ width: 9, height: 9, borderRadius: 99, background: tokens.palette.border }} />
              <span style={{ width: 9, height: 9, borderRadius: 99, background: tokens.palette.border }} />
              <span style={{ width: 9, height: 9, borderRadius: 99, background: tokens.palette.border }} />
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
              }}
            >
              <Globe size={11} />
              <span>app.harness.dev{screen.route ?? "/"}</span>
            </div>
          </div>
        )}

        {screen.deviceChrome === "mobile" && (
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

        {/* Live HTML Iframe */}
        <div style={{ position: "relative", width: bp.width, height: bp.height }}>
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

          {/* Transparent drag/select capture layer when not interacting or commenting */}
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

          {/* Flow X-Ray micro-badges directly over bound DOM elements */}
          {xray &&
            Object.entries(flowRects).map(([flowId, rect]) => {
              const binding = nodeNameByFlowId[flowId];
              if (!binding || !rect.visible) return null;
              const isCmd = binding.kind === "command";
              return (
                <div
                  key={flowId}
                  style={{
                    position: "absolute",
                    left: Math.max(4, Math.min(bp.width - 120, rect.x)),
                    top: Math.max(4, rect.y - 20),
                    pointerEvents: "none",
                    padding: "2px 6px",
                    borderRadius: 5,
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: "0.01em",
                    background: isCmd ? "var(--em-cmd-accent)" : "var(--em-rm-accent)",
                    color: "#fff",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.18)",
                    whiteSpace: "nowrap",
                    zIndex: 8,
                  }}
                >
                  {binding.title}
                </div>
              );
            })}

          {/* DOM Hover Surgical Highlight Overlay in Comment/Inspect mode */}
          {tool === "comment" && hoveredDom && hoveredDom.screenId === screen.id && hoveredDom.rect.visible && (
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
                {hoveredDom.commandId && <span style={{ opacity: 0.85 }}>→ Cmd</span>}
                {hoveredDom.viewId && <span style={{ opacity: 0.85 }}>← View</span>}
              </div>
            </div>
          )}

          {/* DOM-Anchored Numbered Comment Pins (stick accurately to scrolled DOM elements!) */}
          {comments.map((comment, idx) => {
            const selRect = comment.selector ? selectorRects[comment.selector] : undefined;
            const flowRect = comment.flowId ? flowRects[comment.flowId] : undefined;
            const rect = selRect ?? flowRect;
            if (rect && !rect.visible) return null;

            const pinX = rect
              ? Math.min(bp.width - 18, Math.max(18, rect.x + rect.width - 4))
              : (comment.anchorX ?? 0.5) * bp.width;
            const pinY = rect
              ? Math.min(bp.height - 18, Math.max(18, rect.y + 4))
              : (comment.anchorY ?? 0.5) * bp.height;

            const isActive = activeCommentId === comment.id;
            const isResolved = comment.status === "resolved";

            return (
              <button
                key={comment.id}
                type="button"
                aria-label={`Comment ${idx + 1}: ${comment.messages[0]?.body ?? ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectComment(comment.id);
                }}
                style={{
                  position: "absolute",
                  left: pinX,
                  top: pinY,
                  transform: "translate(-50%, -50%)",
                  width: isActive ? 28 : 24,
                  height: isActive ? 28 : 24,
                  borderRadius: "50% 50% 50% 4px",
                  border: "2px solid #fff",
                  background: isResolved
                    ? "var(--success)"
                    : comment.category === "decision"
                      ? "var(--em-evt-accent)"
                      : "var(--brand)",
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 700,
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                  boxShadow: isActive
                    ? "0 0 0 4px color-mix(in oklch, var(--brand) 28%, transparent), 0 4px 12px rgba(0,0,0,0.28)"
                    : "0 3px 10px rgba(0,0,0,0.22)",
                  zIndex: isActive ? 20 : 15,
                  transition: "transform 140ms cubic-bezier(0.22, 1, 0.36, 1), width 140ms ease, height 140ms ease",
                }}
                className="tabular"
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stitch-inspired Floating Node Tools right beside the selected frame */}
      {isSelected && (
        <div
          className="chrome-surface"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            left: bp.width + 12,
            top: SCREEN_HEADER_HEIGHT,
            padding: 5,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            zIndex: 30,
          }}
        >
          <button
            type="button"
            className={`icon-btn ${isInteractive ? "is-brand" : ""}`}
            title="Interact & scroll inside screen (Double-click / I)"
            onClick={onToggleInteract}
          >
            <MousePointerClick size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${tool === "comment" ? "is-brand" : ""}`}
            title="Inspect DOM & pin comment (C)"
            onClick={onToggleCommentMode}
          >
            <MessageSquarePlus size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${xray ? "is-brand" : ""}`}
            title="Toggle Event Modeling X-Ray (X)"
            onClick={onToggleXRay}
          >
            <ScanEye size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Zoom to fit screen (⇧2)"
            onClick={onFocusScreen}
          >
            <Expand size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Edit semantic HTML fragment"
            onClick={onOpenCodeEditor}
          >
            <Code2 size={16} />
          </button>

          <div style={{ height: 1, background: "var(--chrome-border)", margin: "3px 4px" }} />

          {BREAKPOINT_ORDER.map((bpId) => {
            const Icon = BP_ICON[bpId];
            const spec = BREAKPOINTS[bpId];
            const active = screen.breakpoint === bpId;
            return (
              <button
                key={bpId}
                type="button"
                className={`icon-btn ${active ? "is-active" : ""}`}
                title={`${spec.label} (${spec.width}×${spec.height})`}
                onClick={() => onChangeBreakpoint(bpId)}
              >
                <Icon size={15} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
