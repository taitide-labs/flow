import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Hand,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MousePointer2,
  MousePointerClick,
  Plus,
  Redo2,
  ScanEye,
  Search,
  Sun,
  Terminal,
  Undo2,
} from "lucide-react";
import {
  BREAKPOINTS,
  type BreakpointId,
  type CommentCategory,
  type DesignTokens,
  type EventNode,
  type EventNodeKind,
  type FlowComment,
  type FlowScreen,
  type GlossaryTerm,
  type HoveredDomInfo,
  type IframeDomRect,
} from "@shared/types";
import { useWorkspace } from "@/hooks/useWorkspace";
import { collectCausalSubgraph, computeEventBoardLayout } from "@/canvas/eventLayout";
import { ScreenFrame, SCREEN_CHROME_HEIGHT, SCREEN_HEADER_HEIGHT, type CanvasTool } from "@/components/ScreenFrame";
import { EventModelBoard } from "@/components/EventModelBoard";
import { CausalWires } from "@/components/CausalWires";
import { DesignSystemCard } from "@/components/DesignSystemCard";
import { EventNodeInspector } from "@/components/EventNodeInspector";
import { CommentDrawer } from "@/components/CommentDrawer";
import { GlossaryDrawer } from "@/components/GlossaryDrawer";
import { CommandPalette } from "@/components/CommandPalette";
import { AgentSyncModal } from "@/components/AgentSyncModal";
import { CodeEditorModal } from "@/components/CodeEditorModal";

type CanvasLayer = "all" | "screens" | "model";

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

interface ToastState {
  message: string;
  undoAction?: () => void;
}

const EMPTY_COMMENTS: FlowComment[] = [];
const EMPTY_STRINGS: string[] = [];
const EMPTY_RECTS: Record<string, IframeDomRect> = {};
const EMPTY_FLOW_MAP: Record<string, { title: string; kind: string }> = {};

export function App() {
  const { workspace, syncStatus, lastSyncSource, canUndo, canRedo, updateWorkspace, undo, redo } = useWorkspace();

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [tool, setTool] = useState<CanvasTool>("select");
  const [spacePanning, setSpacePanning] = useState(false);
  const [xray, setXray] = useState(false);
  const [layer, setLayer] = useState<CanvasLayer>("all");

  const [viewport, setViewport] = useState<Viewport>({ x: 48, y: 74, zoom: 0.56 });
  const hasFittedInitialRef = useRef(false);

  const [selectedScreenId, setSelectedScreenId] = useState<string | null>(null);
  const [interactiveScreenId, setInteractiveScreenId] = useState<string | null>(null);
  const [selectedEventNodeId, setSelectedEventNodeId] = useState<string | null>(null);
  const [hoveredEventNodeId, setHoveredEventNodeId] = useState<string | null>(null);

  const [hoveredDom, setHoveredDom] = useState<HoveredDomInfo | null>(null);
  const [flowRectsByScreen, setFlowRectsByScreen] = useState<Record<string, Record<string, IframeDomRect>>>({});
  const [selectorRectsByScreen, setSelectorRectsByScreen] = useState<Record<string, Record<string, IframeDomRect>>>({});

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [draftCommentAnchor, setDraftCommentAnchor] = useState<
    HoveredDomInfo | { eventNodeId: string; title: string } | null
  >(null);

  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [glossarySearch, setGlossarySearch] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [codeEditorScreenId, setCodeEditorScreenId] = useState<string | null>(null);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);

  const [pulsingNodeIds, setPulsingNodeIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const iframeMapRef = useRef<Record<string, HTMLIFrameElement | null>>({});

  const showToast = useCallback((message: string, undoAction?: () => void) => {
    setToast({ message, undoAction });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), undoAction ? 4500 : 2400);
  }, []);

  // Sync theme attribute on document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Subtle notice when external AI agent writes directly to .flow/
  useEffect(() => {
    if (lastSyncSource === "fs") {
      showToast("Synced external edit from .flow/");
    }
  }, [lastSyncSource, workspace?.project.updatedAt, showToast]);

  const registerIframe = useCallback((screenId: string, el: HTMLIFrameElement | null) => {
    iframeMapRef.current[screenId] = el;
  }, []);

  const boardLayout = useMemo(
    () => (workspace ? computeEventBoardLayout(workspace.model) : null),
    [workspace],
  );

  // Build quick lookup from flowId -> EventNode for X-Ray badges and hover wiring
  const nodeNameByFlowIdByScreen = useMemo(() => {
    const map: Record<string, Record<string, { title: string; kind: string; nodeId: string }>> = {};
    if (!workspace) return map;
    for (const node of workspace.model.nodes) {
      for (const b of node.domBindings) {
        if (!map[b.screenId]) map[b.screenId] = {};
        map[b.screenId][b.flowId] = { title: node.title, kind: node.kind, nodeId: node.id };
      }
    }
    return map;
  }, [workspace]);

  // Fit-to-bounds helper
  const zoomToBounds = useCallback((minX: number, minY: number, maxX: number, maxY: number, pad = 80) => {
    const el = canvasRef.current;
    const vw = el ? el.clientWidth : window.innerWidth;
    const vh = el ? el.clientHeight : window.innerHeight;
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(200, maxY - minY);
    const zoom = Math.min(1.05, Math.max(0.22, Math.min((vw - pad * 2) / contentW, (vh - pad * 2) / contentH)));
    const x = (vw - contentW * zoom) / 2 - minX * zoom;
    const y = (vh - contentH * zoom) / 2 - minY * zoom;
    setViewport({ x, y, zoom });
  }, []);

  const zoomToFitAll = useCallback(() => {
    if (!workspace || !boardLayout) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    if (layer !== "model") {
      for (const s of workspace.screens) {
        const bp = BREAKPOINTS[s.breakpoint];
        minX = Math.min(minX, s.x);
        minY = Math.min(minY, s.y);
        maxX = Math.max(maxX, s.x + bp.width);
        maxY = Math.max(maxY, s.y + bp.height + SCREEN_HEADER_HEIGHT + SCREEN_CHROME_HEIGHT[s.deviceChrome]);
      }
      const ds = workspace.project.designSystemPosition;
      minX = Math.min(minX, ds.x);
      minY = Math.min(minY, ds.y);
      maxX = Math.max(maxX, ds.x + 340);
      maxY = Math.max(maxY, ds.y + 460);
    }

    if (layer !== "screens") {
      minX = Math.min(minX, workspace.model.x);
      minY = Math.min(minY, workspace.model.y - 40);
      maxX = Math.max(maxX, workspace.model.x + boardLayout.width);
      maxY = Math.max(maxY, workspace.model.y + boardLayout.height);
    }

    if (Number.isFinite(minX)) {
      zoomToBounds(minX, minY, maxX, maxY, 84);
    }
  }, [workspace, boardLayout, layer, zoomToBounds]);

  // Auto-frame the workspace nicely on initial load
  useEffect(() => {
    if (workspace && boardLayout && !hasFittedInitialRef.current) {
      hasFittedInitialRef.current = true;
      zoomToFitAll();
    }
  }, [workspace, boardLayout, zoomToFitAll]);

  const zoomToScreen = useCallback(
    (screenId: string) => {
      if (!workspace) return;
      const s = workspace.screens.find((item) => item.id === screenId);
      if (!s) return;
      const bp = BREAKPOINTS[s.breakpoint];
      zoomToBounds(s.x, s.y, s.x + bp.width, s.y + bp.height + SCREEN_HEADER_HEIGHT + SCREEN_CHROME_HEIGHT[s.deviceChrome], 96);
    },
    [workspace, zoomToBounds],
  );

  // Trigger a live causal pulse animation across the Event Model
  const pulseCausalFlow = useCallback(
    (seedNodeId: string) => {
      if (!workspace) return;
      const { nodeIds } = collectCausalSubgraph(workspace.model, [seedNodeId]);
      setPulsingNodeIds(nodeIds);
      const seed = workspace.model.nodes.find((n) => n.id === seedNodeId);
      if (seed) {
        const downstreamNames = workspace.model.nodes
          .filter((n) => nodeIds.has(n.id) && n.id !== seedNodeId)
          .slice(0, 3)
          .map((n) => n.title);
        showToast(`${seed.title} → ${downstreamNames.join(" → ")}`);
      }
      setTimeout(() => setPulsingNodeIds(new Set()), 2400);
    },
    [workspace, showToast],
  );

  const commentsByScreen = useMemo(() => {
    const map: Record<string, FlowComment[]> = {};
    if (!workspace) return map;
    for (const c of workspace.comments) {
      if (!c.screenId) continue;
      if (!map[c.screenId]) map[c.screenId] = [];
      map[c.screenId].push(c);
    }
    return map;
  }, [workspace?.comments]);

  // Listen for iframe bridge messages (DOM hover, DOM comment pick, live rects, live trigger)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;

      if (msg.type === "flow:rects" && typeof msg.screenId === "string") {
        const nextFlow = msg.flowRects ?? {};
        const nextSel = msg.selectorRects ?? {};
        setFlowRectsByScreen((prev) => {
          if (JSON.stringify(prev[msg.screenId]) === JSON.stringify(nextFlow)) return prev;
          return { ...prev, [msg.screenId]: nextFlow };
        });
        setSelectorRectsByScreen((prev) => {
          if (JSON.stringify(prev[msg.screenId]) === JSON.stringify(nextSel)) return prev;
          return { ...prev, [msg.screenId]: nextSel };
        });
      } else if (msg.type === "flow:hover") {
        setHoveredDom(msg.info ?? null);
      } else if (msg.type === "flow:pick" && msg.info) {
        const picked = msg.info as HoveredDomInfo;
        setDraftCommentAnchor(picked);
        setCommentsOpen(true);
        setSelectedEventNodeId(null);
        setActiveCommentId(null);
      } else if (msg.type === "flow:trigger" && typeof msg.commandId === "string") {
        pulseCausalFlow(msg.commandId);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [pulseCausalFlow]);

  // Compute active causal subgraph for progressive disclosure highlighting
  const activeSubgraph = useMemo(() => {
    if (!workspace) return null;
    const seeds: string[] = [];

    if (pulsingNodeIds.size > 0) {
      return {
        nodeIds: pulsingNodeIds,
        edgeIds: new Set(
          workspace.model.edges
            .filter((e) => pulsingNodeIds.has(e.from) && pulsingNodeIds.has(e.to))
            .map((e) => e.id),
        ),
      };
    }

    if (hoveredDom) {
      if (hoveredDom.commandId) seeds.push(hoveredDom.commandId);
      if (hoveredDom.viewId) seeds.push(hoveredDom.viewId);
      if (hoveredDom.flowId) {
        const matched = nodeNameByFlowIdByScreen[hoveredDom.screenId]?.[hoveredDom.flowId];
        if (matched) seeds.push(matched.nodeId);
      }
    }
    if (hoveredEventNodeId) seeds.push(hoveredEventNodeId);
    if (selectedEventNodeId) seeds.push(selectedEventNodeId);

    if (seeds.length === 0) return null;
    return collectCausalSubgraph(workspace.model, seeds);
  }, [workspace, pulsingNodeIds, hoveredDom, hoveredEventNodeId, selectedEventNodeId, nodeNameByFlowIdByScreen]);

  // Highlighted flowIds per screen for bidirectional DOM glowing
  const highlightedFlowIdsByScreen = useMemo(() => {
    const out: Record<string, string[]> = {};
    if (!workspace || !activeSubgraph) return out;
    for (const node of workspace.model.nodes) {
      if (!activeSubgraph.nodeIds.has(node.id)) continue;
      for (const b of node.domBindings) {
        if (!out[b.screenId]) out[b.screenId] = [];
        if (!out[b.screenId].includes(b.flowId)) out[b.screenId].push(b.flowId);
      }
    }
    return out;
  }, [workspace, activeSubgraph]);

  // Wheel pan & cursor-anchored zoom (Figma/Stitch trackpad physics)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Allow native vertical scroll inside iframe when user is in interact mode over a screen
      if (tool === "interact" || interactiveScreenId) {
        return;
      }
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        setViewport((prev) => {
          const factor = Math.exp(-e.deltaY * 0.008);
          const nextZoom = Math.min(2.2, Math.max(0.18, prev.zoom * factor));
          const ratio = nextZoom / prev.zoom;
          return {
            zoom: nextZoom,
            x: cursorX - (cursorX - prev.x) * ratio,
            y: cursorY - (cursorY - prev.y) * ratio,
          };
        });
      } else {
        setViewport((prev) => ({
          ...prev,
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [tool, interactiveScreenId]);

  // Global keyboard shortcuts (Figma/Stitch muscle memory)
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (isTyping(e.target)) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setAgentModalOpen(false);
        setCodeEditorScreenId(null);
        setZoomMenuOpen(false);
        setSelectedEventNodeId(null);
        setInteractiveScreenId(null);
        setDraftCommentAnchor(null);
        if (tool !== "select") setTool("select");
        return;
      }
      if (isTyping(e.target)) return;

      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setSpacePanning(true);
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "v") {
        setTool("select");
        setInteractiveScreenId(null);
      } else if (key === "h") {
        setTool("pan");
        setInteractiveScreenId(null);
      } else if (key === "i") {
        setTool("interact");
      } else if (key === "c") {
        setTool("comment");
        setInteractiveScreenId(null);
      } else if (key === "x") {
        setXray((v) => !v);
      } else if (e.shiftKey && e.key === "!") {
        // Shift+1 -> Fit All
        e.preventDefault();
        zoomToFitAll();
      } else if (e.shiftKey && e.key === "@") {
        // Shift+2 -> Fit Selection
        e.preventDefault();
        if (selectedScreenId) zoomToScreen(selectedScreenId);
      } else if (e.shiftKey && e.key === ")") {
        // Shift+0 -> 100%
        e.preventDefault();
        setViewport((v) => ({ ...v, zoom: 1 }));
      } else if (e.key === "=" || e.key === "+") {
        setViewport((v) => ({ ...v, zoom: Math.min(2.2, v.zoom * 1.15) }));
      } else if (e.key === "-") {
        setViewport((v) => ({ ...v, zoom: Math.max(0.18, v.zoom / 1.15) }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePanning(false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [tool, undo, redo, zoomToFitAll, zoomToScreen, selectedScreenId]);

  // Canvas background drag-to-pan
  const startCanvasPan = (e: React.PointerEvent) => {
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = viewport.x;
    const origY = viewport.y;
    const onMove = (mv: PointerEvent) => {
      setViewport((prev) => ({ ...prev, x: origX + (mv.clientX - startX), y: origY + (mv.clientY - startY) }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Dragging canvas objects (screens, design system card, event board) with subtle 10px magnetic grid snap
  const startEntityDrag = (
    e: React.PointerEvent,
    origX: number,
    origY: number,
    onDrag: (nx: number, ny: number, isFinal: boolean) => void,
  ) => {
    if (spacePanning || tool === "pan") {
      startCanvasPan(e);
      return;
    }
    const startX = e.clientX;
    const startY = e.clientY;
    const z = viewport.zoom;
    let moved = false;

    const computePos = (mv: PointerEvent) => {
      const rawX = origX + (mv.clientX - startX) / z;
      const rawY = origY + (mv.clientY - startY) / z;
      return {
        nx: Math.round(rawX / 10) * 10,
        ny: Math.round(rawY / 10) * 10,
      };
    };

    const onMove = (mv: PointerEvent) => {
      if (!moved && Math.hypot(mv.clientX - startX, mv.clientY - startY) < 4) return;
      moved = true;
      const { nx, ny } = computePos(mv);
      onDrag(nx, ny, false);
    };
    const onUp = (mv: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) {
        const { nx, ny } = computePos(mv);
        onDrag(nx, ny, true);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleAddScreen = () => {
    if (!workspace) return;
    const maxRight = workspace.screens.reduce((acc, s) => Math.max(acc, s.x + BREAKPOINTS[s.breakpoint].width), 80);
    const idx = workspace.screens.length + 1;
    const id = `screen-${Date.now().toString(36)}`;
    const newScreen: FlowScreen = {
      id,
      title: `Screen ${idx}`,
      route: `/screen-${idx}`,
      file: `screens/${id}.html`,
      breakpoint: "desktop",
      deviceChrome: "browser",
      shell: "shared",
      x: maxRight + 80,
      y: 80,
      html: `<div style="padding:36px;max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
  <span class="fl-badge fl-badge-accent">New Surface</span>
  <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">Untitled Screen</h1>
  <p style="margin:0;color:var(--fl-muted);">Edit <code>.flow/screens/${id}.html</code> with your agent or click the code icon to author semantic HTML.</p>
  <div style="display:flex;gap:8px;">
    <button class="fl-btn fl-btn-primary" data-flow-id="${id}.primary">Primary Action</button>
    <button class="fl-btn">Secondary</button>
  </div>
</div>`,
    };
    updateWorkspace((prev) => ({ ...prev, screens: [...prev.screens, newScreen] }));
    setSelectedScreenId(id);
    showToast(`Added ${newScreen.title}`);
  };

  const handleAddEventNode = (sliceId: string, kind: EventNodeKind) => {
    const id = `${kind}-${Date.now().toString(36)}`;
    const nextNode: EventNode = {
      id,
      sliceId,
      kind,
      title: kind === "command" ? "NewCommand" : kind === "event" ? "NewEventOccurred" : kind === "read_model" ? "NewProjection" : "NewAutomation",
      summary: "Define domain intent, schema fields, and Given/When/Then criteria.",
      fields: [{ name: "id", type: "uuid", required: true }],
      gwt: [],
      domBindings: [],
      terms: [],
    };
    updateWorkspace((prev) => ({
      ...prev,
      model: { ...prev.model, nodes: [...prev.model.nodes, nextNode] },
    }));
    setSelectedEventNodeId(id);
    setCommentsOpen(false);
  };

  const handleCreateComment = (category: CommentCategory, body: string) => {
    if (!draftCommentAnchor) return;
    const now = new Date().toISOString();
    const id = `cmt-${Date.now().toString(36)}`;
    const newComment: FlowComment =
      "eventNodeId" in draftCommentAnchor
        ? {
            id,
            targetType: "event_node",
            eventNodeId: draftCommentAnchor.eventNodeId,
            category,
            status: "open",
            messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "You", body, createdAt: now }],
            createdAt: now,
            updatedAt: now,
          }
        : {
            id,
            targetType: "dom",
            screenId: draftCommentAnchor.screenId,
            flowId: draftCommentAnchor.flowId,
            selector: draftCommentAnchor.selector,
            elementTag: draftCommentAnchor.tag,
            elementText: draftCommentAnchor.text,
            category,
            status: "open",
            messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "You", body, createdAt: now }],
            createdAt: now,
            updatedAt: now,
          };

    updateWorkspace((prev) => ({ ...prev, comments: [newComment, ...prev.comments] }));
    setDraftCommentAnchor(null);
    setActiveCommentId(id);
    setTool("select");
    showToast("Pinned decision to .flow/comments.json");
  };

  const focusDomBinding = (screenId: string, flowId: string) => {
    setSelectedScreenId(screenId);
    zoomToScreen(screenId);
    const iframe = iframeMapRef.current[screenId];
    iframe?.contentWindow?.postMessage({ type: "flow:scrollTo", selector: `[data-flow-id="${flowId}"]` }, "*");
  };

  const focusComment = (comment: FlowComment) => {
    setActiveCommentId(comment.id);
    setCommentsOpen(true);
    setSelectedEventNodeId(null);
    if (comment.screenId) {
      setSelectedScreenId(comment.screenId);
      zoomToScreen(comment.screenId);
      if (comment.selector) {
        iframeMapRef.current[comment.screenId]?.contentWindow?.postMessage(
          { type: "flow:scrollTo", selector: comment.selector },
          "*",
        );
      }
    } else if (comment.eventNodeId) {
      setSelectedEventNodeId(comment.eventNodeId);
    }
  };

  if (!workspace || !boardLayout) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "grid",
          placeItems: "center",
          background: "var(--canvas-bg)",
          color: "var(--ink-muted)",
          fontSize: 13,
        }}
      >
        Loading workspace...
      </div>
    );
  }

  const effectiveTool = spacePanning ? "pan" : tool;
  const openCommentsCount = workspace.comments.filter((c) => c.status === "open").length;
  const selectedEventNode = selectedEventNodeId
    ? workspace.model.nodes.find((n) => n.id === selectedEventNodeId) ?? null
    : null;
  const codeEditorScreen = codeEditorScreenId
    ? workspace.screens.find((s) => s.id === codeEditorScreenId) ?? null
    : null;

  const dotStep = Math.max(12, 24 * viewport.zoom);

  return (
    <div
      ref={canvasRef}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.button !== 1) return;
        setZoomMenuOpen(false);
        if (effectiveTool === "pan" || e.button === 1) {
          startCanvasPan(e);
          return;
        }
        setSelectedScreenId(null);
        setSelectedEventNodeId(null);
        setInteractiveScreenId(null);
        setActiveCommentId(null);
        startCanvasPan(e);
      }}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        backgroundColor: "var(--canvas-bg)",
        backgroundImage: "radial-gradient(circle, var(--canvas-dot) 1px, transparent 1px)",
        backgroundSize: `${dotStep}px ${dotStep}px`,
        backgroundPosition: `${viewport.x % dotStep}px ${viewport.y % dotStep}px`,
        cursor: effectiveTool === "pan" ? "grab" : effectiveTool === "comment" ? "crosshair" : "default",
      }}
    >
      {/* Infinite Canvas World Transform Layer */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          transformOrigin: "0 0",
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
        {/* Live HTML Responsive Screens */}
        {layer !== "model" &&
          workspace.screens.map((screen) => (
            <ScreenFrame
              key={screen.id}
              screen={screen}
              tokens={workspace.tokens}
              tool={effectiveTool}
              xray={xray}
              isSelected={selectedScreenId === screen.id}
              isInteractive={interactiveScreenId === screen.id}
              zoom={viewport.zoom}
              comments={commentsByScreen[screen.id] ?? EMPTY_COMMENTS}
              activeCommentId={activeCommentId}
              hoveredDom={hoveredDom}
              highlightedFlowIds={highlightedFlowIdsByScreen[screen.id] ?? EMPTY_STRINGS}
              flowRects={flowRectsByScreen[screen.id] ?? EMPTY_RECTS}
              selectorRects={selectorRectsByScreen[screen.id] ?? EMPTY_RECTS}
              nodeNameByFlowId={nodeNameByFlowIdByScreen[screen.id] ?? EMPTY_FLOW_MAP}
              onSelect={() => {
                setSelectedScreenId(screen.id);
                setSelectedEventNodeId(null);
              }}
              onDragStart={(e) =>
                startEntityDrag(e, screen.x, screen.y, (nx, ny, isFinal) => {
                  updateWorkspace(
                    (prev) => ({
                      ...prev,
                      screens: prev.screens.map((s) => (s.id === screen.id ? { ...s, x: nx, y: ny } : s)),
                    }),
                    { recordHistory: isFinal },
                  );
                })
              }
              onChangeBreakpoint={(bp: BreakpointId) => {
                updateWorkspace((prev) => ({
                  ...prev,
                  screens: prev.screens.map((s) =>
                    s.id === screen.id ? { ...s, breakpoint: bp, deviceChrome: BREAKPOINTS[bp].defaultChrome } : s,
                  ),
                }));
              }}
              onToggleInteract={() => {
                setTool("select");
                setInteractiveScreenId((cur) => (cur === screen.id ? null : screen.id));
              }}
              onToggleCommentMode={() => {
                setInteractiveScreenId(null);
                setTool((cur) => (cur === "comment" ? "select" : "comment"));
              }}
              onToggleXRay={() => setXray((v) => !v)}
              onFocusScreen={() => zoomToScreen(screen.id)}
              onOpenCodeEditor={() => setCodeEditorScreenId(screen.id)}
              onSelectComment={(cid) => {
                const found = workspace.comments.find((c) => c.id === cid);
                if (found) focusComment(found);
              }}
              onRegisterIframe={registerIframe}
            />
          ))}

        {/* Stitch-Style Shared Design System Card directly on Canvas */}
        {layer !== "model" && (
          <DesignSystemCard
            tokens={workspace.tokens}
            x={workspace.project.designSystemPosition.x}
            y={workspace.project.designSystemPosition.y}
            onDragStart={(e) =>
              startEntityDrag(
                e,
                workspace.project.designSystemPosition.x,
                workspace.project.designSystemPosition.y,
                (nx, ny, isFinal) => {
                  updateWorkspace(
                    (prev) => ({
                      ...prev,
                      project: { ...prev.project, designSystemPosition: { x: nx, y: ny } },
                    }),
                    { recordHistory: isFinal },
                  );
                },
              )
            }
            onUpdateTokens={(nextTokens: DesignTokens) => {
              updateWorkspace((prev) => ({ ...prev, tokens: nextTokens }));
            }}
          />
        )}

        {/* Standard Event Modeling Timeline Board */}
        {layer !== "screens" && (
          <EventModelBoard
            model={workspace.model}
            layout={boardLayout}
            comments={workspace.comments}
            selectedNodeId={selectedEventNodeId}
            hoveredNodeId={hoveredEventNodeId}
            activeNodeIds={activeSubgraph ? activeSubgraph.nodeIds : null}
            pulsingNodeIds={pulsingNodeIds}
            onDragBoardStart={(e) =>
              startEntityDrag(e, workspace.model.x, workspace.model.y, (nx, ny, isFinal) => {
                updateWorkspace(
                  (prev) => ({ ...prev, model: { ...prev.model, x: nx, y: ny } }),
                  { recordHistory: isFinal },
                );
              })
            }
            onSelectNode={(nodeId) => {
              setSelectedEventNodeId((cur) => (cur === nodeId ? null : nodeId));
              setCommentsOpen(false);
            }}
            onHoverNode={setHoveredEventNodeId}
            onAddNode={handleAddEventNode}
          />
        )}

        {/* Cross-Layer Live DOM <-> Event Modeling Causal SVG Wires */}
        {layer !== "screens" && (
          <CausalWires
            model={workspace.model}
            layout={boardLayout}
            screens={layer === "all" ? workspace.screens : []}
            flowRectsByScreen={flowRectsByScreen}
            activeNodeIds={activeSubgraph ? activeSubgraph.nodeIds : null}
            activeEdgeIds={activeSubgraph ? activeSubgraph.edgeIds : null}
            showAllDomWires={xray && layer === "all"}
            isPulsing={pulsingNodeIds.size > 0}
          />
        )}
      </div>

      {/* === FLOATING STUDIO CHROME (Stitch-inspired calm restraint) === */}

      {/* Top-Left: Project Identity + Live .flow/ Sync Dot */}
      <div
        className="chrome-pill"
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          top: 14,
          left: 16,
          height: 42,
          padding: "0 14px 0 10px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          zIndex: 50,
        }}
      >
        <div
          style={{
            width: 24,
            height: 24,
            borderRadius: 999,
            background: "var(--ink)",
            color: "var(--chrome-solid)",
            display: "grid",
            placeItems: "center",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "-0.03em",
          }}
        >
          F
        </div>
        <input
          value={workspace.project.name}
          onChange={(e) =>
            updateWorkspace((prev) => ({ ...prev, project: { ...prev.project, name: e.target.value } }))
          }
          aria-label="Project title"
          style={{
            border: "none",
            background: "transparent",
            fontSize: 13.5,
            fontWeight: 600,
            letterSpacing: "-0.015em",
            color: "var(--ink)",
            width: Math.max(96, workspace.project.name.length * 8.5),
            maxWidth: 220,
          }}
        />
        <span
          title={
            syncStatus === "synced"
              ? "Live synced with .flow/"
              : syncStatus === "saving"
                ? "Writing to .flow/..."
                : "Reconnecting to local sync server..."
          }
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            background:
              syncStatus === "synced"
                ? "var(--success)"
                : syncStatus === "saving"
                  ? "var(--warn)"
                  : "var(--danger)",
          }}
        />
      </div>

      {/* Top-Center: Progressive Canvas Layer Switcher */}
      <div
        className="chrome-pill"
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          top: 14,
          left: "50%",
          transform: "translateX(-50%)",
          padding: 4,
          display: "flex",
          alignItems: "center",
          gap: 2,
          zIndex: 50,
        }}
      >
        {(
          [
            { id: "all", label: "All" },
            { id: "screens", label: "Screens" },
            { id: "model", label: "Event Model" },
          ] as { id: CanvasLayer; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`pill-btn ${layer === tab.id ? "is-active" : ""}`}
            style={{ height: 32, padding: "0 13px", fontSize: 12.5 }}
            onClick={() => setLayer(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Top-Right: Search (⌘K), Ubiquitous Language, Decisions/Comments, Agent Sync */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          top: 14,
          right: 16,
          display: "flex",
          alignItems: "center",
          gap: 8,
          zIndex: 50,
        }}
      >
        <div className="chrome-pill" style={{ padding: 4, display: "flex", alignItems: "center", gap: 2 }}>
          <button
            type="button"
            className="icon-btn"
            title="Command Palette (⌘K)"
            onClick={() => setPaletteOpen(true)}
          >
            <Search size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${glossaryOpen ? "is-active" : ""}`}
            title="Ubiquitous Language"
            onClick={() => {
              setGlossarySearch(null);
              setGlossaryOpen((v) => !v);
            }}
          >
            <BookOpen size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${commentsOpen ? "is-active" : ""}`}
            title="Decisions & Comments"
            onClick={() => {
              setCommentsOpen((v) => !v);
              setSelectedEventNodeId(null);
            }}
          >
            <MessageSquare size={16} />
            {openCommentsCount > 0 && (
              <span
                className="tabular"
                style={{
                  position: "absolute",
                  top: 3,
                  right: 3,
                  minWidth: 15,
                  height: 15,
                  padding: "0 4px",
                  borderRadius: 999,
                  background: "var(--brand)",
                  color: "#fff",
                  fontSize: 9.5,
                  fontWeight: 700,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                {openCommentsCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          className="chrome-pill pill-btn is-primary"
          style={{ height: 42, padding: "0 15px", fontSize: 12.5 }}
          onClick={() => setAgentModalOpen(true)}
        >
          <Terminal size={14} />
          <span>Agent Sync</span>
        </button>
      </div>

      {/* Right-Edge Stitch-Style Vertical Tool Pill */}
      <div
        className="chrome-pill"
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          right: 16,
          top: "50%",
          transform: "translateY(-50%)",
          padding: 5,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 4,
          zIndex: 50,
        }}
      >
        <button
          type="button"
          className={`icon-btn ${effectiveTool === "select" ? "is-active" : ""}`}
          title="Select (V)"
          onClick={() => {
            setTool("select");
            setInteractiveScreenId(null);
          }}
        >
          <MousePointer2 size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${effectiveTool === "pan" ? "is-active" : ""}`}
          title="Pan (H / Space)"
          onClick={() => {
            setTool("pan");
            setInteractiveScreenId(null);
          }}
        >
          <Hand size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${effectiveTool === "interact" ? "is-brand" : ""}`}
          title="Interact & Scroll Prototype (I)"
          onClick={() => setTool("interact")}
        >
          <MousePointerClick size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${effectiveTool === "comment" ? "is-brand" : ""}`}
          title="Inspect DOM & Pin Comment (C)"
          onClick={() => {
            setInteractiveScreenId(null);
            setTool((cur) => (cur === "comment" ? "select" : "comment"));
          }}
        >
          <MessageSquarePlus size={16} />
        </button>

        <div style={{ width: 20, height: 1, background: "var(--chrome-border)", margin: "2px 0" }} />

        <button
          type="button"
          className={`icon-btn ${xray ? "is-brand" : ""}`}
          title="Flow X-Ray: DOM ↔ Event Model Wires (X)"
          onClick={() => setXray((v) => !v)}
        >
          <ScanEye size={16} />
        </button>
        <button type="button" className="icon-btn" title="Add Responsive Screen" onClick={handleAddScreen}>
          <Plus size={16} />
        </button>
      </div>

      {/* Bottom-Right Stitch-Style Cluster: Undo/Redo · Zoom Menu · Theme */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          right: 16,
          bottom: 16,
          display: "flex",
          alignItems: "center",
          gap: 8,
          zIndex: 50,
        }}
      >
        <div className="chrome-pill" style={{ padding: 3, display: "flex", alignItems: "center", gap: 2 }}>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30, opacity: canUndo ? 1 : 0.35 }}
            disabled={!canUndo}
            title="Undo (⌘Z)"
            onClick={undo}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30, opacity: canRedo ? 1 : 0.35 }}
            disabled={!canRedo}
            title="Redo (⌘⇧Z)"
            onClick={redo}
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div style={{ position: "relative" }}>
          <button
            type="button"
            className="chrome-pill pill-btn tabular"
            style={{ height: 36, minWidth: 64, justifyContent: "center", fontSize: 12.5 }}
            onClick={() => setZoomMenuOpen((v) => !v)}
          >
            {Math.round(viewport.zoom * 100)}%
          </button>

          {zoomMenuOpen && (
            <div
              className="chrome-surface"
              style={{
                position: "absolute",
                right: 0,
                bottom: 44,
                width: 196,
                padding: 5,
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              {[
                { label: "Zoom in", kbd: "+", action: () => setViewport((v) => ({ ...v, zoom: Math.min(2.2, v.zoom * 1.2) })) },
                { label: "Zoom out", kbd: "-", action: () => setViewport((v) => ({ ...v, zoom: Math.max(0.18, v.zoom / 1.2) })) },
                { label: "Zoom to 100%", kbd: "⇧0", action: () => setViewport((v) => ({ ...v, zoom: 1 })) },
                { label: "Zoom to Fit", kbd: "⇧1", action: zoomToFitAll },
                {
                  label: "Zoom to Selection",
                  kbd: "⇧2",
                  action: () => {
                    if (selectedScreenId) zoomToScreen(selectedScreenId);
                  },
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    item.action();
                    setZoomMenuOpen(false);
                  }}
                  style={{
                    border: "none",
                    background: "transparent",
                    borderRadius: 8,
                    padding: "7px 10px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 12.5,
                    cursor: "pointer",
                    color: "var(--ink)",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--chrome-hover)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <span>{item.label}</span>
                  <span className="kbd">{item.kbd}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="chrome-pill icon-btn"
          style={{ width: 36, height: 36 }}
          title="Toggle Canvas Theme"
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        >
          {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>

      {/* === PROGRESSIVE-DISCLOSURE INSPECTORS & MODALS === */}

      {selectedEventNode && (
        <EventNodeInspector
          node={selectedEventNode}
          onClose={() => setSelectedEventNodeId(null)}
          onUpdateNode={(updated) => {
            updateWorkspace((prev) => ({
              ...prev,
              model: {
                ...prev.model,
                nodes: prev.model.nodes.map((n) => (n.id === updated.id ? updated : n)),
              },
            }));
          }}
          onDeleteNode={(nodeId) => {
            const removed = workspace.model.nodes.find((n) => n.id === nodeId);
            updateWorkspace((prev) => ({
              ...prev,
              model: {
                ...prev.model,
                nodes: prev.model.nodes.filter((n) => n.id !== nodeId),
                edges: prev.model.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
              },
            }));
            setSelectedEventNodeId(null);
            if (removed) showToast(`Removed ${removed.title}`, undo);
          }}
          onFocusDomBinding={focusDomBinding}
          onOpenTerm={(term) => {
            setGlossarySearch(term);
            setGlossaryOpen(true);
          }}
          onCreateCommentOnNode={(nodeId) => {
            setDraftCommentAnchor({ eventNodeId: nodeId, title: selectedEventNode.title });
            setSelectedEventNodeId(null);
            setCommentsOpen(true);
          }}
        />
      )}

      {commentsOpen && (
        <CommentDrawer
          comments={workspace.comments}
          activeCommentId={activeCommentId}
          draftAnchor={draftCommentAnchor}
          onClose={() => {
            setCommentsOpen(false);
            setDraftCommentAnchor(null);
          }}
          onSelectComment={focusComment}
          onCreateComment={handleCreateComment}
          onReplyComment={(cid, body) => {
            const now = new Date().toISOString();
            updateWorkspace((prev) => ({
              ...prev,
              comments: prev.comments.map((c) =>
                c.id === cid
                  ? {
                      ...c,
                      updatedAt: now,
                      messages: [...c.messages, { id: `m-${Date.now()}`, author: "human", authorName: "You", body, createdAt: now }],
                    }
                  : c,
              ),
            }));
          }}
          onToggleResolve={(cid) => {
            updateWorkspace((prev) => ({
              ...prev,
              comments: prev.comments.map((c) =>
                c.id === cid
                  ? { ...c, status: c.status === "open" ? "resolved" : "open", updatedAt: new Date().toISOString() }
                  : c,
              ),
            }));
          }}
          onDeleteComment={(cid) => {
            updateWorkspace((prev) => ({
              ...prev,
              comments: prev.comments.filter((c) => c.id !== cid),
            }));
            if (activeCommentId === cid) setActiveCommentId(null);
            showToast("Deleted comment", undo);
          }}
          onCancelDraft={() => setDraftCommentAnchor(null)}
        />
      )}

      {glossaryOpen && (
        <GlossaryDrawer
          terms={workspace.glossary}
          nodes={workspace.model.nodes}
          highlightedTerm={glossarySearch}
          onClose={() => setGlossaryOpen(false)}
          onAddTerm={(term: GlossaryTerm) => {
            updateWorkspace((prev) => ({ ...prev, glossary: [...prev.glossary, term] }));
          }}
          onSelectNode={(nodeId) => {
            setSelectedEventNodeId(nodeId);
            setCommentsOpen(false);
          }}
        />
      )}

      {paletteOpen && (
        <CommandPalette
          workspace={workspace}
          onClose={() => setPaletteOpen(false)}
          onSelectScreen={(sid) => {
            setSelectedScreenId(sid);
            zoomToScreen(sid);
          }}
          onSelectEventNode={(nid) => {
            setSelectedEventNodeId(nid);
            setCommentsOpen(false);
          }}
          onSelectComment={(cid) => {
            const c = workspace.comments.find((item) => item.id === cid);
            if (c) focusComment(c);
          }}
          onOpenGlossaryTerm={(term) => {
            setGlossarySearch(term);
            setGlossaryOpen(true);
          }}
          onZoomFit={zoomToFitAll}
          onToggleXRay={() => setXray((v) => !v)}
          onOpenAgentSync={() => setAgentModalOpen(true)}
          onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        />
      )}

      {agentModalOpen && (
        <AgentSyncModal openCommentsCount={openCommentsCount} onClose={() => setAgentModalOpen(false)} />
      )}

      {codeEditorScreen && (
        <CodeEditorModal
          screen={codeEditorScreen}
          onClose={() => setCodeEditorScreenId(null)}
          onSaveHtml={(sid, html) => {
            updateWorkspace((prev) => ({
              ...prev,
              screens: prev.screens.map((s) => (s.id === sid ? { ...s, html } : s)),
            }));
            showToast(`Saved .flow/${codeEditorScreen.file}`);
          }}
        />
      )}

      {/* Subtle Bottom-Center Live Feedback / Undo Toast */}
      {toast && (
        <div
          className="chrome-pill"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: "50%",
            bottom: 18,
            transform: "translateX(-50%)",
            padding: "7px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 12.5,
            fontWeight: 500,
            color: "var(--ink)",
            zIndex: 90,
          }}
        >
          <span>{toast.message}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={() => {
                toast.undoAction?.();
                setToast(null);
              }}
              style={{
                border: "none",
                background: "transparent",
                color: "var(--brand)",
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
