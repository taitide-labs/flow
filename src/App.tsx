import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  FileOutput,
  Hand,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MousePointer2,
  MousePointerClick,
  Palette,
  ScanEye,
  Search,
  Sun,
} from "lucide-react";
import {
  BREAKPOINTS,
  type BreakpointId,
  type CommentCategory,
  type EventHotspot,
  type EventNode,
  type FlowComment,
  type HoveredDomInfo,
  type IframeDomRect,
} from "@shared/types";
import { useWorkspace } from "@/hooks/useWorkspace";
import { buildWalkthroughSteps, collectCausalSubgraph, computeEventBoardLayout, type WalkthroughStep } from "@/canvas/eventLayout";
import { ScreenFrame, SCREEN_CHROME_HEIGHT, SCREEN_HEADER_HEIGHT, type CanvasTool } from "@/components/ScreenFrame";
import { EventModelBoard, type ResizeCorner } from "@/components/EventModelBoard";
import { CausalWires } from "@/components/CausalWires";
import { DesignSystemCard } from "@/components/DesignSystemCard";
import { EventNodeInspector } from "@/components/EventNodeInspector";
import { CommentDrawer, type CommentDraftAnchor } from "@/components/CommentDrawer";
import { GlossaryDrawer } from "@/components/GlossaryDrawer";
import { CommandPalette } from "@/components/CommandPalette";
import { AgentSyncModal } from "@/components/AgentSyncModal";
import { WalkthroughDock } from "@/components/WalkthroughDock";

type CanvasLayer = "all" | "screens" | "model";

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const EMPTY_COMMENTS: FlowComment[] = [];
const EMPTY_STRINGS: string[] = [];
const EMPTY_RECTS: Record<string, IframeDomRect> = {};
const EMPTY_FLOW_MAP: Record<string, { title: string; kind: string; nodeId: string }> = {};
const EMPTY_NODE_SET = new Set<string>();

export function App() {
  const { workspace, syncStatus, lastSyncSource, updateWorkspace, undo } = useWorkspace();

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [tool, setTool] = useState<CanvasTool>("select");
  const [spacePanning, setSpacePanning] = useState(false);
  const [xray, setXray] = useState(false);
  const [layer, setLayer] = useState<CanvasLayer>("all");

  const [viewport, setViewport] = useState<Viewport>({ x: 80, y: 74, zoom: 0.62 });
  const hasFittedInitialRef = useRef(false);

  const [selectedScreenId, setSelectedScreenId] = useState<string | null>(null);
  const [selectedBoard, setSelectedBoard] = useState(false);
  const [interactiveScreenId, setInteractiveScreenId] = useState<string | null>(null);
  const [selectedEventNodeId, setSelectedEventNodeId] = useState<string | null>(null);
  const [hoveredEventNodeId, setHoveredEventNodeId] = useState<string | null>(null);

  const [hoveredDom, setHoveredDom] = useState<HoveredDomInfo | null>(null);
  const [flowRectsByScreen, setFlowRectsByScreen] = useState<Record<string, Record<string, IframeDomRect>>>({});
  const [selectorRectsByScreen, setSelectorRectsByScreen] = useState<Record<string, Record<string, IframeDomRect>>>({});

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [draftCommentAnchor, setDraftCommentAnchor] = useState<CommentDraftAnchor | null>(null);

  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [glossarySearch, setGlossarySearch] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);

  const [walkthroughSteps, setWalkthroughSteps] = useState<WalkthroughStep[] | null>(null);
  const [walkthroughIndex, setWalkthroughIndex] = useState(0);
  const [walkthroughAutoPlay, setWalkthroughAutoPlay] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const iframeMapRef = useRef<Record<string, HTMLIFrameElement | null>>({});

  const showToast = useCallback((message: string, action?: { label: string; onClick: () => void }) => {
    setToast({ message, actionLabel: action?.label, onAction: action?.onClick });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), action ? 4800 : 2400);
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
      showToast("已同步更新");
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

  const zoomToLayer = useCallback(
    (targetLayer: CanvasLayer) => {
      if (!workspace || !boardLayout) return;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      if (targetLayer !== "model") {
        for (const s of workspace.screens) {
          const bp = BREAKPOINTS[s.breakpoint];
          minX = Math.min(minX, s.x);
          minY = Math.min(minY, s.y);
          maxX = Math.max(maxX, s.x + bp.width);
          maxY = Math.max(maxY, s.y + bp.height + SCREEN_HEADER_HEIGHT + SCREEN_CHROME_HEIGHT[s.deviceChrome]);
        }
      }

      if (targetLayer !== "screens") {
        minX = Math.min(minX, workspace.model.x);
        minY = Math.min(minY, workspace.model.y - 40);
        maxX = Math.max(maxX, workspace.model.x + boardLayout.width);
        maxY = Math.max(maxY, workspace.model.y + boardLayout.height);
      }

      if (Number.isFinite(minX)) {
        zoomToBounds(minX, minY, maxX, maxY, 76);
      }
    },
    [workspace, boardLayout, zoomToBounds],
  );

  const zoomToFitAll = useCallback(() => {
    zoomToLayer(layer);
  }, [zoomToLayer, layer]);

  const handleSwitchLayer = useCallback(
    (nextLayer: CanvasLayer) => {
      setLayer(nextLayer);
      zoomToLayer(nextLayer);
    },
    [zoomToLayer],
  );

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

  const zoomToEventBoard = useCallback(() => {
    if (!workspace || !boardLayout) return;
    zoomToBounds(
      workspace.model.x,
      workspace.model.y - 40,
      workspace.model.x + boardLayout.width,
      workspace.model.y + boardLayout.height,
      72,
    );
  }, [workspace, boardLayout, zoomToBounds]);

  // 显式触发事件流分步推演（仅从事件建模「▶ 推演」、节点详情或 X-Ray 命令标签触发，不与页面交互冲突！）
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

  const [lastTriggeredNodeId, setLastTriggeredNodeId] = useState<string | null>(null);
  const triggerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 页面交互模式下点击原型按钮：不打断原型操作，仅柔和高亮对应事件链路并提供一键分步演示入口
  const notifyPrototypeTrigger = useCallback(
    (commandId: string) => {
      if (!workspace) return;
      const node = workspace.model.nodes.find((n) => n.id === commandId);
      if (!node) return;
      setLastTriggeredNodeId(commandId);
      if (triggerTimerRef.current) clearTimeout(triggerTimerRef.current);
      triggerTimerRef.current = setTimeout(() => setLastTriggeredNodeId(null), 4800);
      showToast(`已触发「${node.title}」`, {
        label: "分步演示",
        onClick: () => startWalkthrough(commandId),
      });
    },
    [workspace, showToast, startWalkthrough],
  );

  // 监听来自屏幕 iframe 的消息（DOM 悬停、DOM 批注点选、实时坐标、交互温和提示、双指缩放转发）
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
        notifyPrototypeTrigger(msg.commandId);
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
  }, [applyCursorZoom, notifyPrototypeTrigger]);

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
    return { current, currentNodeIds, currentEdgeIds, visitedNodeIds, visitedEdgeIds };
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
    if (lastTriggeredNodeId) seeds.push(lastTriggeredNodeId);

    if (seeds.length === 0) return null;
    const sub = collectCausalSubgraph(workspace.model, seeds);
    return {
      ...sub,
      visitedNodeIds: null as Set<string> | null,
      visitedEdgeIds: null as Set<string> | null,
    };
  }, [workspace, walkthroughState, hoveredDom, hoveredEventNodeId, selectedEventNodeId, lastTriggeredNodeId, nodeNameByFlowIdByScreen]);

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

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !isCanvasReady) return;

    const onWheel = (e: WheelEvent) => {
      // 任何悬浮面板、抽屉、弹窗、遮罩层或工具栏内部滚轮绝不穿透到底层画布
      if (e.target instanceof Element && e.target.closest(".chrome-surface, .chrome-pill, [data-flow-overlay]")) {
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        applyCursorZoom(e.clientX - rect.left, e.clientY - rect.top, e.deltaY);
        return;
      }

      if (e.target instanceof HTMLIFrameElement && (tool === "interact" || interactiveScreenId)) {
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
      if (e.target instanceof Element && e.target.closest(".chrome-surface, .chrome-pill, [data-flow-overlay]")) return;
      e.preventDefault();
      lastGestureScale = 1;
    };
    const onGestureChange = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".chrome-surface, .chrome-pill, [data-flow-overlay]")) return;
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
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setFeedbackModalOpen(false);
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
        else if (selectedBoard) zoomToEventBoard();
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
  }, [tool, zoomToFitAll, zoomToScreen, zoomToEventBoard, selectedScreenId, selectedBoard, walkthroughSteps]);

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

    const computePos = (mv: PointerEvent) => ({
      nx: Math.round((origX + (mv.clientX - startX) / z) / 10) * 10,
      ny: Math.round((origY + (mv.clientY - startY) / z) / 10) * 10,
    });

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

  const startBoardResize = (e: React.PointerEvent, corner: ResizeCorner) => {
    if (!workspace || !boardLayout) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origScale = workspace.model.scale ?? 1;
    const origWidth = boardLayout.width;
    const origHeight = boardLayout.height;
    const origX = workspace.model.x;
    const origY = workspace.model.y;
    const z = viewport.zoom;
    const isLeft = corner === "nw" || corner === "sw";
    const isTop = corner === "nw" || corner === "ne";

    const computeNext = (mv: PointerEvent) => {
      const dxWorld = ((mv.clientX - startX) / z) * (isLeft ? -1 : 1);
      const dyWorld = ((mv.clientY - startY) / z) * (isTop ? -1 : 1);
      // 综合水平与垂直拖拽增量，平滑等比缩放画板
      const ratioX = (origWidth + dxWorld) / Math.max(300, origWidth);
      const ratioY = (origHeight + dyWorld) / Math.max(240, origHeight);
      const dominantRatio = Math.abs(ratioX - 1) >= Math.abs(ratioY - 1) ? ratioX : ratioY;
      const nextScale = Math.round(Math.min(1.85, Math.max(0.65, origScale * dominantRatio)) * 100) / 100;
      const factor = nextScale / origScale;
      const nextX = isLeft ? Math.round((origX + origWidth * (1 - factor)) / 10) * 10 : origX;
      const nextY = isTop ? Math.round((origY + origHeight * (1 - factor)) / 10) * 10 : origY;
      return { nextScale, nextX, nextY };
    };

    const onMove = (mv: PointerEvent) => {
      const { nextScale, nextX, nextY } = computeNext(mv);
      updateWorkspace(
        (prev) => ({ ...prev, model: { ...prev.model, scale: nextScale, x: nextX, y: nextY } }),
        { recordHistory: false },
      );
    };
    const onUp = (mv: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const { nextScale, nextX, nextY } = computeNext(mv);
      updateWorkspace(
        (prev) => ({ ...prev, model: { ...prev.model, scale: nextScale, x: nextX, y: nextY } }),
        { recordHistory: true },
      );
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const openCommentDraft = (anchor: CommentDraftAnchor) => {
    setDraftCommentAnchor(anchor);
    setCommentsOpen(true);
    setDesignOpen(false);
    setSelectedEventNodeId(null);
    setActiveCommentId(null);
  };

  const handleCreateComment = (category: CommentCategory, body: string) => {
    if (!draftCommentAnchor) return;
    const now = new Date().toISOString();
    const id = `cmt-${Date.now().toString(36)}`;
    let newComment: FlowComment;

    if ("kind" in draftCommentAnchor) {
      if (draftCommentAnchor.kind === "hotspot") {
        newComment = {
          id,
          targetType: "hotspot",
          hotspotId: draftCommentAnchor.hotspot.id,
          eventNodeId: draftCommentAnchor.hotspot.targetNodeId,
          category,
          status: "open",
          messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "你", body, createdAt: now }],
          createdAt: now,
          updatedAt: now,
        };
      } else if (draftCommentAnchor.kind === "design_system") {
        newComment = {
          id,
          targetType: "design_system",
          category,
          status: "open",
          messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "你", body, createdAt: now }],
          createdAt: now,
          updatedAt: now,
        };
      } else {
        newComment = {
          id,
          targetType: "event_node",
          eventNodeId: draftCommentAnchor.eventNodeId,
          category,
          status: "open",
          messages: [{ id: `m-${Date.now()}`, author: "human", authorName: "你", body, createdAt: now }],
          createdAt: now,
          updatedAt: now,
        };
      }
    } else {
      newComment = {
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
    }

    updateWorkspace((prev) => ({ ...prev, comments: [newComment, ...prev.comments] }));
    setDraftCommentAnchor(null);
    setActiveCommentId(id);
    setTool("select");
    showToast("已添加批注");
  };

  const focusDomBinding = (screenId: string, flowId: string) => {
    setSelectedScreenId(screenId);
    zoomToScreen(screenId);
    iframeMapRef.current[screenId]?.contentWindow?.postMessage(
      { type: "flow:scrollTo", selector: `[data-flow-id="${flowId}"]` },
      "*",
    );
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
        setSelectedBoard(false);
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
      {/* 无限画布世界层：AI 只读投射的单一主屏 + 标准四层事件建模 */}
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
                setSelectedBoard(false);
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
              onHoverFlowNode={setHoveredEventNodeId}
              onSelectFlowNode={(nodeId) => {
                setSelectedEventNodeId(nodeId);
                setSelectedBoard(true);
                setSelectedScreenId(null);
                setCommentsOpen(false);
                setDesignOpen(false);
              }}
              onTriggerWalkthrough={startWalkthrough}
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
            isSelected={selectedBoard}
            xray={xray}
            isCommentMode={effectiveTool === "comment"}
            selectedNodeId={selectedEventNodeId}
            hoveredNodeId={hoveredEventNodeId}
            activeNodeIds={activeSubgraph ? activeSubgraph.nodeIds : null}
            visitedNodeIds={activeSubgraph ? activeSubgraph.visitedNodeIds : null}
            pulsingNodeIds={walkthroughState ? walkthroughState.currentNodeIds : EMPTY_NODE_SET}
            onSelectBoard={() => {
              setSelectedBoard(true);
              setSelectedScreenId(null);
            }}
            onDragBoardStart={(e) =>
              startEntityDrag(e, workspace.model.x, workspace.model.y, (nx, ny, isFinal) => {
                updateWorkspace(
                  (prev) => ({ ...prev, model: { ...prev.model, x: nx, y: ny } }),
                  { recordHistory: isFinal },
                );
              })
            }
            onResizeBoardStart={startBoardResize}
            onFocusBoard={zoomToEventBoard}
            onToggleXRay={() => setXray((v) => !v)}
            onSelectNode={(nodeId) => {
              setSelectedBoard(true);
              setSelectedScreenId(null);
              setSelectedEventNodeId((cur) => (cur === nodeId ? null : nodeId));
              setCommentsOpen(false);
              setDesignOpen(false);
            }}
            onCommentNode={(node: EventNode) => {
              openCommentDraft({ kind: "event_node", eventNodeId: node.id, title: node.title });
            }}
            onSelectHotspot={(hotspot: EventHotspot) => {
              openCommentDraft({ kind: "hotspot", hotspot });
            }}
            onHoverNode={setHoveredEventNodeId}
            onStartWalkthrough={startWalkthrough}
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

      {/* === 极简评审界面层（AI 编写 · 人类评审） === */}

      {/* 左上：只读项目标识 + 实时同步灯 */}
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
        <span style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: "-0.015em", color: "var(--ink)" }}>
          {workspace.project.name}
        </span>
        <span
          data-tip={
            syncStatus === "synced"
              ? "已同步"
              : syncStatus === "saving"
                ? "同步中"
                : "连接断开"
          }
          data-tip-side="bottom"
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
            onClick={() => handleSwitchLayer(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 右上：按需参考面板 + 导出评审意见给 AI */}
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
            data-tip="搜索 (⌘K)"
            data-tip-side="bottom"
            onClick={() => setPaletteOpen(true)}
          >
            <Search size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${designOpen ? "is-active" : ""}`}
            data-tip="设计规范"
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
            data-tip="领域词典"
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
            data-tip="批注"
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
          data-tip="导出反馈"
          data-tip-side="bottom"
          style={{ height: 42, padding: "0 15px", fontSize: 12.5 }}
          onClick={() => setFeedbackModalOpen(true)}
        >
          <FileOutput size={14} />
          <span>导出反馈</span>
          {openCommentsCount > 0 && (
            <span
              className="tabular"
              style={{
                background: "rgba(255,255,255,0.2)",
                padding: "1px 6px",
                borderRadius: 999,
                fontSize: 11,
              }}
            >
              {openCommentsCount}
            </span>
          )}
        </button>
      </div>

      {/* 右侧垂直工具条 */}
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
          data-tip="选择 (V)"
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
          data-tip="平移 (H)"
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
          data-tip="页面交互 (I)"
          data-tip-side="left"
          onClick={() => setTool("interact")}
        >
          <MousePointerClick size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${effectiveTool === "comment" ? "is-brand" : ""}`}
          data-tip="批注 (C)"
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
          data-tip="流程透视 (X)"
          data-tip-side="left"
          onClick={() => setXray((v) => !v)}
        >
          <ScanEye size={16} />
        </button>
      </div>

      {/* 右下：缩放 · 主题 */}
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
        <div style={{ position: "relative" }}>
          <button
            type="button"
            className="chrome-pill pill-btn tabular"
            data-tip="缩放"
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
                  label: "聚焦选中",
                  kbd: "⇧2",
                  action: () => {
                    if (selectedScreenId) zoomToScreen(selectedScreenId);
                    else if (selectedBoard) zoomToEventBoard();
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
          data-tip={theme === "light" ? "深色画布" : "浅色画布"}
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        >
          {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>

      {/* === 渐进式按需面板 === */}

      {designOpen && (
        <DesignSystemCard
          tokens={workspace.tokens}
          onClose={() => setDesignOpen(false)}
          onCommentDesignSystem={() => openCommentDraft({ kind: "design_system" })}
        />
      )}

      {selectedEventNode && (
        <EventNodeInspector
          node={selectedEventNode}
          onClose={() => setSelectedEventNodeId(null)}
          onFocusDomBinding={focusDomBinding}
          onOpenTerm={(term) => {
            setGlossarySearch(term);
            setGlossaryOpen(true);
          }}
          onCreateCommentOnNode={(node) =>
            openCommentDraft({ kind: "event_node", eventNodeId: node.id, title: node.title })
          }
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
            showToast("已删除批注", { label: "撤销", onClick: undo });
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
          onOpenAgentSync={() => setFeedbackModalOpen(true)}
          onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        />
      )}

      {feedbackModalOpen && (
        <AgentSyncModal openCommentsCount={openCommentsCount} onClose={() => setFeedbackModalOpen(false)} />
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
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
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
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
