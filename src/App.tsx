import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Hand,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MousePointer2,
  MousePointerClick,
  Palette,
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
import { buildWalkthroughSteps, collectCausalSubgraph, computeEventBoardLayout, type WalkthroughStep } from "@/canvas/eventLayout";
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
import { WalkthroughDock } from "@/components/WalkthroughDock";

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
const EMPTY_NODE_SET = new Set<string>();

export function App() {
  const { workspace, syncStatus, lastSyncSource, canUndo, canRedo, updateWorkspace, undo, redo } = useWorkspace();

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [tool, setTool] = useState<CanvasTool>("select");
  const [spacePanning, setSpacePanning] = useState(false);
  const [xray, setXray] = useState(false);
  const [layer, setLayer] = useState<CanvasLayer>("all");

  const [viewport, setViewport] = useState<Viewport>({ x: 80, y: 74, zoom: 0.62 });
  const hasFittedInitialRef = useRef(false);

  const [selectedScreenId, setSelectedScreenId] = useState<string | null>(null);
  const [interactiveScreenId, setInteractiveScreenId] = useState<string | null>(null);
  const [selectedEventNodeId, setSelectedEventNodeId] = useState<string | null>(null);
  const [hoveredEventNodeId, setHoveredEventNodeId] = useState<string | null>(null);

  const [hoveredDom, setHoveredDom] = useState<HoveredDomInfo | null>(null);
  const [flowRectsByScreen, setFlowRectsByScreen] = useState<Record<string, Record<string, IframeDomRect>>>({});
  const [selectorRectsByScreen, setSelectorRectsByScreen] = useState<Record<string, Record<string, IframeDomRect>>>({});

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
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

  const [walkthroughSteps, setWalkthroughSteps] = useState<WalkthroughStep[] | null>(null);
  const [walkthroughIndex, setWalkthroughIndex] = useState(0);
  const [walkthroughAutoPlay, setWalkthroughAutoPlay] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const iframeMapRef = useRef<Record<string, HTMLIFrameElement | null>>({});

  const showToast = useCallback((message: string, undoAction?: () => void) => {
    setToast({ message, undoAction });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), undoAction ? 4500 : 2400);
  }, []);

  const applyCursorZoom = useCallback((cursorX: number, cursorY: number, deltaY: number) => {
    setViewport((prev) => {
      const clampedDelta = Math.max(-120, Math.min(120, deltaY));
      const factor = Math.exp(-clampedDelta * 0.0085);
      const nextZoom = Math.min(2.2, Math.max(0.18, prev.zoom * factor));
      const ratio = nextZoom / prev.zoom;
      return {
        zoom: nextZoom,
        x: cursorX - (cursorX - prev.x) * ratio,
        y: cursorY - (cursorY - prev.y) * ratio,
      };
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (lastSyncSource === "fs") {
      showToast("已同步外部 Agent 对 .flow/ 的修改");
    }
  }, [lastSyncSource, workspace?.project.updatedAt, showToast]);

  const registerIframe = useCallback((screenId: string, el: HTMLIFrameElement | null) => {
    iframeMapRef.current[screenId] = el;
  }, []);

  const boardLayout = useMemo(
    () => (workspace ? computeEventBoardLayout(workspace.model) : null),
    [workspace],
  );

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

  const zoomToBounds = useCallback((minX: number, minY: number, maxX: number, maxY: number, pad = 76) => {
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
    }

    if (layer !== "screens") {
      minX = Math.min(minX, workspace.model.x);
      minY = Math.min(minY, workspace.model.y - 40);
      maxX = Math.max(maxX, workspace.model.x + boardLayout.width);
      maxY = Math.max(maxY, workspace.model.y + boardLayout.height);
    }

    if (Number.isFinite(minX)) {
      zoomToBounds(minX, minY, maxX, maxY, 76);
    }
  }, [workspace, boardLayout, layer, zoomToBounds]);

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

  const startWalkthrough = useCallback(
    (seedNodeId: string) => {
      if (!workspace) return;
      const steps = buildWalkthroughSteps(workspace.model, seedNodeId);
      if (steps.length === 0) return;
      setLayer("all");
      setWalkthroughSteps(steps);
      setWalkthroughIndex(0);
      setWalkthroughAutoPlay(false);
      setSelectedEventNodeId(null);
      setCommentsOpen(false);
      setDesignOpen(false);
    },
    [workspace],
  );

  // 可选自动步进播放（默认手动控制，不会一闪而过！）
  useEffect(() => {
    if (!walkthroughAutoPlay || !walkthroughSteps) return;
    const timer = setInterval(() => {
      setWalkthroughIndex((idx) => {
        if (idx >= walkthroughSteps.length - 1) {
          setWalkthroughAutoPlay(false);
          return idx;
        }
        return idx + 1;
      });
    }, 1800);
    return () => clearInterval(timer);
  }, [walkthroughAutoPlay, walkthroughSteps]);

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

  // 监听来自屏幕 iframe 的消息（DOM 悬停、DOM 批注点选、实时坐标、交互触发、以及转发来的双指缩放！）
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
        setDesignOpen(false);
        setSelectedEventNodeId(null);
        setActiveCommentId(null);
      } else if (msg.type === "flow:trigger" && typeof msg.commandId === "string") {
        startWalkthrough(msg.commandId);
      } else if (msg.type === "flow:wheelZoom" && typeof msg.screenId === "string") {
        const iframe = iframeMapRef.current[msg.screenId];
        const canvasEl = canvasRef.current;
        if (!iframe || !canvasEl) return;
        const iframeRect = iframe.getBoundingClientRect();
        const canvasRect = canvasEl.getBoundingClientRect();
        const scaleX = iframe.clientWidth > 0 ? iframeRect.width / iframe.clientWidth : 1;
        const scaleY = iframe.clientHeight > 0 ? iframeRect.height / iframe.clientHeight : 1;
        const cursorX = iframeRect.left - canvasRect.left + (Number(msg.clientX) || 0) * scaleX;
        const cursorY = iframeRect.top - canvasRect.top + (Number(msg.clientY) || 0) * scaleY;
        applyCursorZoom(cursorX, cursorY, Number(msg.deltaY) || 0);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [startWalkthrough, applyCursorZoom]);

  const walkthroughState = useMemo(() => {
    if (!walkthroughSteps || walkthroughSteps.length === 0) return null;
    const clampedIdx = Math.min(walkthroughIndex, walkthroughSteps.length - 1);
    const current = walkthroughSteps[clampedIdx];
    const currentNodeIds = new Set<string>(current.nodeIds);
    const currentEdgeIds = new Set<string>(current.edgeIds);
    const visitedNodeIds = new Set<string>();
    const visitedEdgeIds = new Set<string>();
    for (let i = 0; i <= clampedIdx; i++) {
      walkthroughSteps[i].nodeIds.forEach((id) => visitedNodeIds.add(id));
      walkthroughSteps[i].edgeIds.forEach((id) => visitedEdgeIds.add(id));
    }
    return {
      current,
      currentNodeIds,
      currentEdgeIds,
      visitedNodeIds,
      visitedEdgeIds,
    };
  }, [walkthroughSteps, walkthroughIndex]);

  const activeSubgraph = useMemo(() => {
    if (!workspace) return null;

    if (walkthroughState) {
      return {
        nodeIds: walkthroughState.currentNodeIds,
        edgeIds: walkthroughState.currentEdgeIds,
        visitedNodeIds: walkthroughState.visitedNodeIds,
        visitedEdgeIds: walkthroughState.visitedEdgeIds,
      };
    }

    const seeds: string[] = [];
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
    const sub = collectCausalSubgraph(workspace.model, seeds);
    return {
      ...sub,
      visitedNodeIds: null as Set<string> | null,
      visitedEdgeIds: null as Set<string> | null,
    };
  }, [workspace, walkthroughState, hoveredDom, hoveredEventNodeId, selectedEventNodeId, nodeNameByFlowIdByScreen]);

  const highlightedFlowIdsByScreen = useMemo(() => {
    const out: Record<string, string[]> = {};
    if (!workspace) return out;
    if (walkthroughState) {
      for (const b of walkthroughState.current.domBindings) {
        if (!out[b.screenId]) out[b.screenId] = [];
        if (!out[b.screenId].includes(b.flowId)) out[b.screenId].push(b.flowId);
      }
      return out;
    }
    if (!activeSubgraph) return out;
    for (const node of workspace.model.nodes) {
      if (!activeSubgraph.nodeIds.has(node.id)) continue;
      for (const b of node.domBindings) {
        if (!out[b.screenId]) out[b.screenId] = [];
        if (!out[b.screenId].includes(b.flowId)) out[b.screenId].push(b.flowId);
      }
    }
    return out;
  }, [workspace, walkthroughState, activeSubgraph]);

  const isCanvasReady = Boolean(workspace && boardLayout);

  // 双指缩放 & 触控板平移（任何模式下双指缩放始终可用，绝不会被选中或交互态拦截！）
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !isCanvasReady) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        applyCursorZoom(e.clientX - rect.left, e.clientY - rect.top, e.deltaY);
        return;
      }

      // 仅非缩放滚轮在页面交互模式下放行给内部滚动
      if (tool === "interact" || interactiveScreenId) {
        return;
      }

      e.preventDefault();
      setViewport((prev) => ({
        ...prev,
        x: prev.x - e.deltaX,
        y: prev.y - e.deltaY,
      }));
    };

    let lastGestureScale = 1;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      lastGestureScale = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const ge = e as unknown as { scale?: number; clientX?: number; clientY?: number };
      const scale = ge.scale ?? 1;
      const ratio = scale / (lastGestureScale || 1);
      lastGestureScale = scale;
      if (Math.abs(ratio - 1) < 0.001) return;
      const rect = el.getBoundingClientRect();
      const cursorX = (ge.clientX ?? rect.width / 2) - rect.left;
      const cursorY = (ge.clientY ?? rect.height / 2) - rect.top;
      setViewport((prev) => {
        const nextZoom = Math.min(2.2, Math.max(0.18, prev.zoom * ratio));
        const actualRatio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: cursorX - (cursorX - prev.x) * actualRatio,
          y: cursorY - (cursorY - prev.y) * actualRatio,
        };
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", onGestureStart, { passive: false });
    el.addEventListener("gesturechange", onGestureChange, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", onGestureStart);
      el.removeEventListener("gesturechange", onGestureChange);
    };
  }, [isCanvasReady, tool, interactiveScreenId, applyCursorZoom]);

  // 全局快捷键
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
        setDesignOpen(false);
        setWalkthroughSteps(null);
        setWalkthroughAutoPlay(false);
        if (tool !== "select") setTool("select");
        return;
      }
      if (isTyping(e.target)) return;

      if (walkthroughSteps && walkthroughSteps.length > 0) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setWalkthroughAutoPlay(false);
          setWalkthroughIndex((i) => Math.min(walkthroughSteps.length - 1, i + 1));
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setWalkthroughAutoPlay(false);
          setWalkthroughIndex((i) => Math.max(0, i - 1));
          return;
        }
      }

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
        e.preventDefault();
        zoomToFitAll();
      } else if (e.shiftKey && e.key === "@") {
        e.preventDefault();
        if (selectedScreenId) zoomToScreen(selectedScreenId);
      } else if (e.shiftKey && e.key === ")") {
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
  }, [tool, undo, redo, zoomToFitAll, zoomToScreen, selectedScreenId, walkthroughSteps]);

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
      title: `子页面 ${idx}`,
      route: `/page-${idx}`,
      file: `screens/${id}.html`,
      breakpoint: "desktop",
      deviceChrome: "desktop",
      shell: "shared",
      x: maxRight + 80,
      y: 80,
      html: `<div style="padding:36px;max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:16px;">
  <span class="fl-badge fl-badge-accent">新建页面</span>
  <h1 style="margin:0;font-size:24px;letter-spacing:-0.02em;">未命名页面</h1>
  <p style="margin:0;color:var(--fl-muted);">让外部 Agent 直接编辑 <code>.flow/screens/${id}.html</code>，或点击右侧代码图标编写语义 HTML。</p>
  <div style="display:flex;gap:8px;">
    <button class="fl-btn fl-btn-primary" data-flow-id="${id}.primary">主操作</button>
    <button class="fl-btn">次操作</button>
  </div>
</div>`,
    };
    updateWorkspace((prev) => ({ ...prev, screens: [...prev.screens, newScreen] }));
    setSelectedScreenId(id);
    showToast(`已新建「${newScreen.title}」`);
  };

  const handleAddEventNode = (sliceId: string, kind: EventNodeKind) => {
    const id = `${kind}-${Date.now().toString(36)}`;
    const nextNode: EventNode = {
      id,
      sliceId,
      kind,
      title: kind === "command" ? "新命令" : kind === "event" ? "新领域事件" : kind === "read_model" ? "新视图投影" : "新自动化",
      summary: "补充业务意图、数据结构与 Given / When / Then 验收条件。",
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
    setDesignOpen(false);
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
            messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "你", body, createdAt: now }],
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
            messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "你", body, createdAt: now }],
            createdAt: now,
            updatedAt: now,
          };

    updateWorkspace((prev) => ({ ...prev, comments: [newComment, ...prev.comments] }));
    setDraftCommentAnchor(null);
    setActiveCommentId(id);
    setTool("select");
    showToast("已钉住批注并写入 .flow/comments.json");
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
    setDesignOpen(false);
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
        正在加载工作区...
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
      {/* 无限画布世界层（极简主屏：仅呈现单一形态主界面 + 下方事件建模，不堆砌次要面板） */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          transformOrigin: "0 0",
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        }}
      >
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

        {layer !== "screens" && (
          <EventModelBoard
            model={workspace.model}
            layout={boardLayout}
            comments={workspace.comments}
            selectedNodeId={selectedEventNodeId}
            hoveredNodeId={hoveredEventNodeId}
            activeNodeIds={activeSubgraph ? activeSubgraph.nodeIds : null}
            visitedNodeIds={activeSubgraph ? activeSubgraph.visitedNodeIds : null}
            pulsingNodeIds={walkthroughState ? walkthroughState.currentNodeIds : EMPTY_NODE_SET}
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
              setDesignOpen(false);
            }}
            onHoverNode={setHoveredEventNodeId}
            onStartWalkthrough={startWalkthrough}
            onAddNode={handleAddEventNode}
          />
        )}

        {layer !== "screens" && (
          <CausalWires
            model={workspace.model}
            layout={boardLayout}
            screens={layer === "all" ? workspace.screens : []}
            flowRectsByScreen={flowRectsByScreen}
            activeNodeIds={activeSubgraph ? activeSubgraph.nodeIds : null}
            activeEdgeIds={activeSubgraph ? activeSubgraph.edgeIds : null}
            visitedEdgeIds={activeSubgraph ? activeSubgraph.visitedEdgeIds : null}
            showAllDomWires={xray && layer === "all"}
            isPulsing={Boolean(walkthroughState)}
          />
        )}
      </div>

      {/* === 极简悬浮界面层 === */}

      {/* 左上：项目名 + 实时同步灯 */}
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
          }}
        >
          F
        </div>
        <input
          value={workspace.project.name}
          onChange={(e) =>
            updateWorkspace((prev) => ({ ...prev, project: { ...prev.project, name: e.target.value } }))
          }
          aria-label="项目名称"
          style={{
            border: "none",
            background: "transparent",
            fontSize: 13.5,
            fontWeight: 600,
            letterSpacing: "-0.015em",
            color: "var(--ink)",
            width: Math.max(96, workspace.project.name.length * 9),
            maxWidth: 220,
          }}
        />
        <span
          title={
            syncStatus === "synced"
              ? "已与 .flow/ 实时同步"
              : syncStatus === "saving"
                ? "正在写入 .flow/..."
                : "正在重连本地同步服务..."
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

      {/* 顶中：渐进式视图聚焦切换 */}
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
            { id: "all", label: "全部" },
            { id: "screens", label: "界面" },
            { id: "model", label: "事件流" },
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

      {/* 右上：按需展开的边缘能力（⌘K、设计系统、统一语言、批注、Agent 同步） */}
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
            data-tip="全局搜索与命令 (⌘K)"
            data-tip-side="bottom"
            onClick={() => setPaletteOpen(true)}
          >
            <Search size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${designOpen ? "is-active" : ""}`}
            data-tip="统一设计系统"
            data-tip-side="bottom"
            onClick={() => {
              setDesignOpen((v) => !v);
              setCommentsOpen(false);
              setSelectedEventNodeId(null);
            }}
          >
            <Palette size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${glossaryOpen ? "is-active" : ""}`}
            data-tip="统一语言（领域词典）"
            data-tip-side="bottom"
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
            data-tip="决策与批注列表"
            data-tip-side="bottom"
            onClick={() => {
              setCommentsOpen((v) => !v);
              setDesignOpen(false);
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
          data-tip="复制结构化上下文给外部 Agent"
          data-tip-side="bottom"
          style={{ height: 42, padding: "0 15px", fontSize: 12.5 }}
          onClick={() => setAgentModalOpen(true)}
        >
          <Terminal size={14} />
          <span>Agent 同步</span>
        </button>
      </div>

      {/* 右侧垂直纯图标工具条（每个按钮都配即时中文 Hover 提示） */}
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
          data-tip="选择与移动 (V)"
          data-tip-side="left"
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
          data-tip="抓手平移画布 (H / 空格)"
          data-tip-side="left"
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
          data-tip="页面交互与分步推演 (I)"
          data-tip-side="left"
          onClick={() => setTool("interact")}
        >
          <MousePointerClick size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${effectiveTool === "comment" ? "is-brand" : ""}`}
          data-tip="悬停元素添加批注 (C)"
          data-tip-side="left"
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
          data-tip="透视 DOM ↔ 事件流连线 (X)"
          data-tip-side="left"
          onClick={() => setXray((v) => !v)}
        >
          <ScanEye size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          data-tip="新增子页面"
          data-tip-side="left"
          onClick={handleAddScreen}
        >
          <Plus size={16} />
        </button>
      </div>

      {/* 右下：撤销重做 · 缩放菜单 · 画布明暗 */}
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
            data-tip="撤销 (⌘Z)"
            onClick={undo}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30, opacity: canRedo ? 1 : 0.35 }}
            disabled={!canRedo}
            data-tip="重做 (⌘⇧Z)"
            onClick={redo}
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div style={{ position: "relative" }}>
          <button
            type="button"
            className="chrome-pill pill-btn tabular"
            data-tip="缩放比例与视图"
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
                width: 192,
                padding: 5,
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              {[
                { label: "放大", kbd: "+", action: () => setViewport((v) => ({ ...v, zoom: Math.min(2.2, v.zoom * 1.2) })) },
                { label: "缩小", kbd: "-", action: () => setViewport((v) => ({ ...v, zoom: Math.max(0.18, v.zoom / 1.2) })) },
                { label: "缩放至 100%", kbd: "⇧0", action: () => setViewport((v) => ({ ...v, zoom: 1 })) },
                { label: "适配全览", kbd: "⇧1", action: zoomToFitAll },
                {
                  label: "聚焦选中页面",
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
          data-tip={theme === "light" ? "切换深色画布" : "切换浅色画布"}
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        >
          {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>

      {/* === 渐进式按需面板（默认全部隐藏，不干扰主屏） === */}

      {designOpen && (
        <DesignSystemCard
          tokens={workspace.tokens}
          onClose={() => setDesignOpen(false)}
          onUpdateTokens={(nextTokens: DesignTokens) => {
            updateWorkspace((prev) => ({ ...prev, tokens: nextTokens }));
          }}
        />
      )}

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
            if (removed) showToast(`已删除「${removed.title}」`, undo);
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
          onStartWalkthrough={startWalkthrough}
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
                      messages: [...c.messages, { id: `m-${Date.now()}`, author: "human", authorName: "你", body, createdAt: now }],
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
            showToast("已删除批注", undo);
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
            setDesignOpen(false);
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
            setDesignOpen(false);
          }}
          onSelectComment={(cid) => {
            const c = workspace.comments.find((item) => item.id === cid);
            if (c) focusComment(c);
          }}
          onOpenGlossaryTerm={(term) => {
            setGlossarySearch(term);
            setGlossaryOpen(true);
          }}
          onOpenDesignSystem={() => {
            setDesignOpen(true);
            setCommentsOpen(false);
            setSelectedEventNodeId(null);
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
            showToast(`已保存 .flow/${codeEditorScreen.file}`);
          }}
        />
      )}

      {walkthroughSteps && walkthroughSteps.length > 0 && (
        <WalkthroughDock
          steps={walkthroughSteps}
          currentIndex={walkthroughIndex}
          isAutoPlaying={walkthroughAutoPlay}
          onPrev={() => {
            setWalkthroughAutoPlay(false);
            setWalkthroughIndex((i) => Math.max(0, i - 1));
          }}
          onNext={() => {
            setWalkthroughAutoPlay(false);
            setWalkthroughIndex((i) => Math.min(walkthroughSteps.length - 1, i + 1));
          }}
          onJump={(idx) => {
            setWalkthroughAutoPlay(false);
            setWalkthroughIndex(idx);
          }}
          onToggleAutoPlay={() => setWalkthroughAutoPlay((v) => !v)}
          onInspectCurrent={() => {
            const firstNode = walkthroughSteps[walkthroughIndex]?.nodeIds[0];
            if (firstNode) {
              setSelectedEventNodeId(firstNode);
              setCommentsOpen(false);
              setDesignOpen(false);
            }
          }}
          onClose={() => {
            setWalkthroughSteps(null);
            setWalkthroughAutoPlay(false);
          }}
        />
      )}

      {toast && !walkthroughSteps && (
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
              撤销
            </button>
          )}
        </div>
      )}
    </div>
  );
}
