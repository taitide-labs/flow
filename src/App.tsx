import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  FileOutput,
  Globe,
  Hand,
  Laptop,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MousePointer2,
  MousePointerClick,
  Palette,
  ScanEye,
  Search,
  Smartphone,
  Sun,
} from "lucide-react";
import { formatFeedbackMarkdown } from "@shared/feedback";
import {
  resolveDeviceChrome,
  VIEWPORTS,
  type CommentCategory,
  type EventHotspot,
  type EventModel,
  type EventNode,
  type HoveredDomInfo,
  type IframeDomRect,
  type PlatformId,
  type ReviewComment,
  type ViewportId,
} from "@shared/types";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  buildWalkthroughSteps,
  collectForwardSubgraph,
  computeEventBoardLayout,
  filterModelForPlatform,
  type WalkthroughStep,
} from "@/canvas/eventLayout";
import {
  ScreenFrame,
  SCREEN_CHROME_HEIGHT,
  SCREEN_HEADER_HEIGHT,
  type CanvasTool,
} from "@/components/ScreenFrame";
import { EventModelBoard, type ResizeCorner } from "@/components/EventModelBoard";
import {
  CausalWires,
  type FocusedDomWire,
  type ResolvedScreenGeometry,
} from "@/components/CausalWires";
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

interface HoveredFlowBinding {
  screenId: string;
  flowId: string;
  nodeId: string;
}

const PLATFORM_ORDER: PlatformId[] = ["web", "mobile", "desktop"];

const PLATFORM_META: Record<
  PlatformId,
  { label: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  web: { label: "Web", Icon: Globe },
  mobile: { label: "移动端", Icon: Smartphone },
  desktop: { label: "桌面端", Icon: Laptop },
};

const EMPTY_COMMENTS: ReviewComment[] = [];
const EMPTY_STRINGS: string[] = [];
const EMPTY_RECTS: Record<string, IframeDomRect> = {};
const EMPTY_FLOW_MAP: Record<string, { title: string; kind: string; nodeId: string }> = {};
const EMPTY_NODE_SET = new Set<string>();

export function App() {
  const {
    workspace,
    comments,
    viewState,
    setActivePlatform,
    setScreenPosition,
    setScreenViewport,
    setBoardTransform,
    addComment,
    deleteComment,
    clearComments,
    undoComments,
  } = useWorkspace();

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
  const [hoveredFlowBinding, setHoveredFlowBinding] = useState<HoveredFlowBinding | null>(null);
  const hoverNodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverBindingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleHoverEventNode = useCallback((nodeId: string | null) => {
    if (hoverNodeTimerRef.current) clearTimeout(hoverNodeTimerRef.current);
    hoverNodeTimerRef.current = setTimeout(() => setHoveredEventNodeId(nodeId), nodeId ? 65 : 90);
  }, []);

  const scheduleHoverFlowBinding = useCallback((binding: HoveredFlowBinding | null) => {
    if (hoverBindingTimerRef.current) clearTimeout(hoverBindingTimerRef.current);
    hoverBindingTimerRef.current = setTimeout(
      () => setHoveredFlowBinding(binding),
      binding ? 65 : 90,
    );
  }, []);

  useEffect(
    () => () => {
      if (hoverNodeTimerRef.current) clearTimeout(hoverNodeTimerRef.current);
      if (hoverBindingTimerRef.current) clearTimeout(hoverBindingTimerRef.current);
    },
    [],
  );

  const [hoveredDom, setHoveredDom] = useState<HoveredDomInfo | null>(null);
  const [flowRectsByScreen, setFlowRectsByScreen] = useState<
    Record<string, Record<string, IframeDomRect>>
  >({});
  const [selectorRectsByScreen, setSelectorRectsByScreen] = useState<
    Record<string, Record<string, IframeDomRect>>
  >({});
  const [contentHeightByScreen, setContentHeightByScreen] = useState<Record<string, number>>({});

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

  const showToast = useCallback(
    (message: string, action?: { label: string; onClick: () => void }) => {
      setToast({ message, actionLabel: action?.label, onAction: action?.onClick });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), action ? 4800 : 2400);
    },
    [],
  );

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

  const registerIframe = useCallback((screenId: string, el: HTMLIFrameElement | null) => {
    iframeMapRef.current[screenId] = el;
  }, []);

  const availablePlatforms = useMemo<PlatformId[]>(() => {
    if (!workspace) return [];
    const present = new Set(workspace.screens.map((s) => s.platform));
    return PLATFORM_ORDER.filter((p) => present.has(p));
  }, [workspace]);

  const activePlatform = useMemo<PlatformId>(() => {
    if (viewState.activePlatform && availablePlatforms.includes(viewState.activePlatform)) {
      return viewState.activePlatform;
    }
    return availablePlatforms[0] ?? "web";
  }, [viewState.activePlatform, availablePlatforms]);

  const activeScreens = useMemo(() => {
    if (!workspace) return [];
    return workspace.screens.filter((s) => s.platform === activePlatform);
  }, [workspace, activePlatform]);

  const activeScreenIds = useMemo(() => new Set(activeScreens.map((s) => s.id)), [activeScreens]);

  const effectiveModel = useMemo<EventModel | null>(() => {
    if (!workspace) return null;
    const filtered = filterModelForPlatform(workspace.model, activeScreenIds);
    if (!viewState.board) return filtered;
    return {
      ...filtered,
      x: viewState.board.x,
      y: viewState.board.y,
      scale: viewState.board.scale,
    };
  }, [workspace, activeScreenIds, viewState.board]);

  const boardLayout = useMemo(
    () => (effectiveModel ? computeEventBoardLayout(effectiveModel) : null),
    [effectiveModel],
  );

  const resolvedScreens = useMemo<ResolvedScreenGeometry[]>(() => {
    return activeScreens.map((screen) => {
      const pos = viewState.screenPositions[screen.id];
      const storedVp = viewState.screenViewports[screen.id];
      const viewportId: ViewportId =
        storedVp && screen.viewports.includes(storedVp) ? storedVp : screen.defaultViewport;
      return {
        screen,
        x: pos ? pos.x : screen.x,
        y: pos ? pos.y : screen.y,
        viewport: viewportId,
      };
    });
  }, [activeScreens, viewState.screenPositions, viewState.screenViewports]);

  const nodeNameByFlowIdByScreen = useMemo(() => {
    const map: Record<string, Record<string, { title: string; kind: string; nodeId: string }>> = {};
    if (!effectiveModel) return map;
    for (const node of effectiveModel.nodes) {
      for (const b of node.domBindings) {
        if (!map[b.screenId]) map[b.screenId] = {};
        map[b.screenId][b.flowId] = { title: node.title, kind: node.kind, nodeId: node.id };
      }
    }
    return map;
  }, [effectiveModel]);

  const feedbackMarkdown = useMemo(
    () => (workspace ? formatFeedbackMarkdown(comments, workspace) : ""),
    [comments, workspace],
  );

  const zoomToBounds = useCallback(
    (minX: number, minY: number, maxX: number, maxY: number, pad = 76) => {
      const el = canvasRef.current;
      const vw = el ? el.clientWidth : window.innerWidth;
      const vh = el ? el.clientHeight : window.innerHeight;
      const contentW = Math.max(200, maxX - minX);
      const contentH = Math.max(200, maxY - minY);
      const zoom = Math.min(
        1.05,
        Math.max(0.22, Math.min((vw - pad * 2) / contentW, (vh - pad * 2) / contentH)),
      );
      const x = (vw - contentW * zoom) / 2 - minX * zoom;
      const y = (vh - contentH * zoom) / 2 - minY * zoom;
      setViewport({ x, y, zoom });
    },
    [],
  );

  const screenBoxHeight = useCallback(
    (geom: ResolvedScreenGeometry) => {
      const vp = VIEWPORTS[geom.viewport];
      const chrome = resolveDeviceChrome(
        geom.screen.platform,
        geom.viewport,
        geom.screen.deviceChrome,
      );
      const measured = contentHeightByScreen[geom.screen.id];
      const bodyH =
        geom.screen.layout === "page" && measured
          ? Math.max(vp.height, Math.min(measured, 3600))
          : vp.height;
      return SCREEN_HEADER_HEIGHT + SCREEN_CHROME_HEIGHT[chrome] + bodyH;
    },
    [contentHeightByScreen],
  );

  const zoomToLayer = useCallback(
    (targetLayer: CanvasLayer) => {
      if (!effectiveModel || !boardLayout) return;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      if (targetLayer !== "model") {
        for (const geom of resolvedScreens) {
          const vp = VIEWPORTS[geom.viewport];
          minX = Math.min(minX, geom.x);
          minY = Math.min(minY, geom.y);
          maxX = Math.max(maxX, geom.x + vp.width);
          maxY = Math.max(maxY, geom.y + screenBoxHeight(geom));
        }
      }

      if (targetLayer !== "screens" && effectiveModel.slices.length > 0) {
        minX = Math.min(minX, effectiveModel.x);
        minY = Math.min(minY, effectiveModel.y - 40);
        maxX = Math.max(maxX, effectiveModel.x + boardLayout.width);
        maxY = Math.max(maxY, effectiveModel.y + boardLayout.height);
      }

      if (Number.isFinite(minX)) {
        zoomToBounds(minX, minY, maxX, maxY, 76);
      }
    },
    [effectiveModel, boardLayout, resolvedScreens, screenBoxHeight, zoomToBounds],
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

  const lastFittedPlatformRef = useRef<PlatformId | null>(null);

  useEffect(() => {
    if (
      workspace &&
      boardLayout &&
      (!hasFittedInitialRef.current || lastFittedPlatformRef.current !== activePlatform)
    ) {
      hasFittedInitialRef.current = true;
      lastFittedPlatformRef.current = activePlatform;
      zoomToFitAll();
    }
  }, [workspace, boardLayout, activePlatform, zoomToFitAll]);

  const handleSwitchPlatform = useCallback(
    (nextPlatform: PlatformId) => {
      if (nextPlatform === activePlatform) return;
      setSelectedScreenId(null);
      setSelectedBoard(false);
      setSelectedEventNodeId(null);
      setHoveredEventNodeId(null);
      setHoveredFlowBinding(null);
      setInteractiveScreenId(null);
      setWalkthroughSteps(null);
      setWalkthroughAutoPlay(false);
      setActivePlatform(nextPlatform);
    },
    [activePlatform, setActivePlatform],
  );

  const zoomToScreen = useCallback(
    (screenId: string) => {
      const geom = resolvedScreens.find((item) => item.screen.id === screenId);
      if (!geom) return;
      const vp = VIEWPORTS[geom.viewport];
      zoomToBounds(geom.x, geom.y, geom.x + vp.width, geom.y + screenBoxHeight(geom), 96);
    },
    [resolvedScreens, screenBoxHeight, zoomToBounds],
  );

  const zoomToEventBoard = useCallback(() => {
    if (!effectiveModel || !boardLayout) return;
    zoomToBounds(
      effectiveModel.x,
      effectiveModel.y - 40,
      effectiveModel.x + boardLayout.width,
      effectiveModel.y + boardLayout.height,
      72,
    );
  }, [effectiveModel, boardLayout, zoomToBounds]);

  const startWalkthrough = useCallback(
    (seedNodeId: string) => {
      if (!effectiveModel) return;
      const steps = buildWalkthroughSteps(effectiveModel, seedNodeId);
      if (steps.length === 0) return;
      setLayer("all");
      setWalkthroughSteps(steps);
      setWalkthroughIndex(0);
      setWalkthroughAutoPlay(false);
      setSelectedEventNodeId(null);
      setCommentsOpen(false);
      setDesignOpen(false);
    },
    [effectiveModel],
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
    const map: Record<string, ReviewComment[]> = {};
    for (const c of comments) {
      if (!c.screenId) continue;
      if (!map[c.screenId]) map[c.screenId] = [];
      map[c.screenId].push(c);
    }
    return map;
  }, [comments]);

  const [lastTriggeredNodeId, setLastTriggeredNodeId] = useState<string | null>(null);
  const triggerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (
        !msg ||
        typeof msg !== "object" ||
        typeof msg.type !== "string" ||
        typeof msg.screenId !== "string"
      ) {
        return;
      }

      const expectedIframe = iframeMapRef.current[msg.screenId];
      if (!expectedIframe || event.source !== expectedIframe.contentWindow) {
        return;
      }

      if (msg.type === "flow:rects") {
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
      } else if (msg.type === "flow:contentHeight" && typeof msg.height === "number") {
        const h = Math.round(msg.height);
        setContentHeightByScreen((prev) =>
          prev[msg.screenId] === h ? prev : { ...prev, [msg.screenId]: h },
        );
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
      } else if (msg.type === "flow:wheelZoom") {
        const canvasEl = canvasRef.current;
        if (!canvasEl) return;
        const iframeRect = expectedIframe.getBoundingClientRect();
        const canvasRect = canvasEl.getBoundingClientRect();
        const scaleX =
          expectedIframe.clientWidth > 0 ? iframeRect.width / expectedIframe.clientWidth : 1;
        const scaleY =
          expectedIframe.clientHeight > 0 ? iframeRect.height / expectedIframe.clientHeight : 1;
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
    if (tool !== "comment") {
      if (hoveredFlowBinding) {
        seeds.push(hoveredFlowBinding.nodeId);
      } else if (hoveredEventNodeId) {
        seeds.push(hoveredEventNodeId);
      } else if (selectedEventNodeId) {
        seeds.push(selectedEventNodeId);
      } else if (lastTriggeredNodeId) {
        seeds.push(lastTriggeredNodeId);
      }
    }

    if (seeds.length === 0 || !effectiveModel) return null;
    const sub = collectForwardSubgraph(effectiveModel, seeds);
    return {
      ...sub,
      visitedNodeIds: null as Set<string> | null,
      visitedEdgeIds: null as Set<string> | null,
    };
  }, [
    effectiveModel,
    tool,
    walkthroughState,
    hoveredFlowBinding,
    hoveredEventNodeId,
    selectedEventNodeId,
    lastTriggeredNodeId,
  ]);

  const focusedDomWires = useMemo<FocusedDomWire[]>(() => {
    if (!effectiveModel || layer !== "all" || tool === "comment") return [];

    if (walkthroughState) {
      return walkthroughState.current.domWires;
    }

    const wires: FocusedDomWire[] = [];

    if (hoveredFlowBinding) {
      const node = effectiveModel.nodes.find((n) => n.id === hoveredFlowBinding.nodeId);
      const binding = node?.domBindings.find(
        (b) => b.screenId === hoveredFlowBinding.screenId && b.flowId === hoveredFlowBinding.flowId,
      );
      if (binding) wires.push({ nodeId: hoveredFlowBinding.nodeId, binding });
    } else {
      const focusNodeId = hoveredEventNodeId ?? selectedEventNodeId ?? lastTriggeredNodeId;
      if (focusNodeId) {
        const node = effectiveModel.nodes.find((n) => n.id === focusNodeId);
        if (node) {
          for (const binding of node.domBindings) {
            wires.push({ nodeId: node.id, binding });
          }
        }
      }
    }

    if (activeSubgraph) {
      for (const node of effectiveModel.nodes) {
        if (!activeSubgraph.nodeIds.has(node.id)) continue;
        for (const binding of node.domBindings) {
          if (binding.role === "view") {
            wires.push({ nodeId: node.id, binding });
          }
        }
      }
    }

    return wires;
  }, [
    effectiveModel,
    layer,
    tool,
    walkthroughState,
    hoveredFlowBinding,
    hoveredEventNodeId,
    selectedEventNodeId,
    lastTriggeredNodeId,
    activeSubgraph,
  ]);

  const highlightedFlowIdsByScreen = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const item of focusedDomWires) {
      if (!out[item.binding.screenId]) out[item.binding.screenId] = [];
      if (!out[item.binding.screenId].includes(item.binding.flowId)) {
        out[item.binding.screenId].push(item.binding.flowId);
      }
    }
    return out;
  }, [focusedDomWires]);

  const isCanvasReady = Boolean(workspace && boardLayout);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !isCanvasReady) return;

    const onWheel = (e: WheelEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest(".chrome-surface, .chrome-pill, [data-flow-overlay]")
      ) {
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
      if (
        e.target instanceof Element &&
        e.target.closest(".chrome-surface, .chrome-pill, [data-flow-overlay]")
      ) {
        return;
      }
      e.preventDefault();
      lastGestureScale = 1;
    };
    const onGestureChange = (e: Event) => {
      if (
        e.target instanceof Element &&
        e.target.closest(".chrome-surface, .chrome-pill, [data-flow-overlay]")
      ) {
        return;
      }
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
        if (paletteOpen || feedbackModalOpen || zoomMenuOpen) {
          setPaletteOpen(false);
          setFeedbackModalOpen(false);
          setZoomMenuOpen(false);
          return;
        }
        if (walkthroughSteps) {
          setWalkthroughSteps(null);
          setWalkthroughAutoPlay(false);
          return;
        }
        if (draftCommentAnchor) {
          setDraftCommentAnchor(null);
          return;
        }
        if (selectedEventNodeId || designOpen || commentsOpen || glossaryOpen) {
          setSelectedEventNodeId(null);
          setDesignOpen(false);
          setCommentsOpen(false);
          setGlossaryOpen(false);
          return;
        }
        setInteractiveScreenId(null);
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
  }, [
    tool,
    paletteOpen,
    feedbackModalOpen,
    zoomMenuOpen,
    draftCommentAnchor,
    selectedEventNodeId,
    designOpen,
    commentsOpen,
    glossaryOpen,
    zoomToFitAll,
    zoomToScreen,
    zoomToEventBoard,
    selectedScreenId,
    selectedBoard,
    walkthroughSteps,
  ]);

  const startCanvasPan = (e: React.PointerEvent) => {
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = viewport.x;
    const origY = viewport.y;
    const onMove = (mv: PointerEvent) => {
      setViewport((prev) => ({
        ...prev,
        x: origX + (mv.clientX - startX),
        y: origY + (mv.clientY - startY),
      }));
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
    onDrag: (nx: number, ny: number) => void,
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
      onDrag(nx, ny);
    };
    const onUp = (mv: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) {
        const { nx, ny } = computePos(mv);
        onDrag(nx, ny);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startBoardResize = (e: React.PointerEvent, corner: ResizeCorner) => {
    if (!effectiveModel || !boardLayout) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origScale = effectiveModel.scale ?? 1;
    const origWidth = boardLayout.width;
    const origHeight = boardLayout.height;
    const origX = effectiveModel.x;
    const origY = effectiveModel.y;
    const z = viewport.zoom;
    const isLeft = corner === "nw" || corner === "sw";
    const isTop = corner === "nw" || corner === "ne";

    const computeNext = (mv: PointerEvent) => {
      const dxWorld = ((mv.clientX - startX) / z) * (isLeft ? -1 : 1);
      const dyWorld = ((mv.clientY - startY) / z) * (isTop ? -1 : 1);
      const ratioX = (origWidth + dxWorld) / Math.max(300, origWidth);
      const ratioY = (origHeight + dyWorld) / Math.max(240, origHeight);
      const dominantRatio = Math.abs(ratioX - 1) >= Math.abs(ratioY - 1) ? ratioX : ratioY;
      const nextScale =
        Math.round(Math.min(1.85, Math.max(0.65, origScale * dominantRatio)) * 100) / 100;
      const factor = nextScale / origScale;
      const nextX = isLeft ? Math.round((origX + origWidth * (1 - factor)) / 10) * 10 : origX;
      const nextY = isTop ? Math.round((origY + origHeight * (1 - factor)) / 10) * 10 : origY;
      return { nextScale, nextX, nextY };
    };

    const onMove = (mv: PointerEvent) => {
      const { nextScale, nextX, nextY } = computeNext(mv);
      setBoardTransform(nextX, nextY, nextScale);
    };
    const onUp = (mv: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const { nextScale, nextX, nextY } = computeNext(mv);
      setBoardTransform(nextX, nextY, nextScale);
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
    let nextComment: ReviewComment;

    if ("kind" in draftCommentAnchor) {
      if (draftCommentAnchor.kind === "hotspot") {
        nextComment = {
          id,
          targetType: "hotspot",
          hotspotId: draftCommentAnchor.hotspot.id,
          eventNodeId: draftCommentAnchor.hotspot.targetNodeId,
          category,
          body,
          createdAt: now,
        };
      } else if (draftCommentAnchor.kind === "design_system") {
        nextComment = {
          id,
          targetType: "design_system",
          category,
          body,
          createdAt: now,
        };
      } else {
        nextComment = {
          id,
          targetType: "event_node",
          eventNodeId: draftCommentAnchor.eventNodeId,
          category,
          body,
          createdAt: now,
        };
      }
    } else {
      nextComment = {
        id,
        targetType: "dom",
        screenId: draftCommentAnchor.screenId,
        flowId: draftCommentAnchor.flowId,
        selector: draftCommentAnchor.selector,
        elementTag: draftCommentAnchor.tag,
        elementText: draftCommentAnchor.text,
        category,
        body,
        createdAt: now,
      };
    }

    addComment(nextComment);
    setDraftCommentAnchor(null);
    setActiveCommentId(id);
    setTool("select");
    showToast("已添加批注");
  };

  const focusDomBinding = (screenId: string, flowId: string) => {
    const targetScreen = workspace?.screens.find((s) => s.id === screenId);
    if (targetScreen && targetScreen.platform !== activePlatform) {
      handleSwitchPlatform(targetScreen.platform);
    }
    setSelectedScreenId(screenId);
    zoomToScreen(screenId);
    iframeMapRef.current[screenId]?.contentWindow?.postMessage(
      { type: "flow:scrollTo", selector: `[data-flow-id="${flowId}"]` },
      "*",
    );
  };

  const focusComment = (comment: ReviewComment) => {
    setActiveCommentId(comment.id);
    setCommentsOpen(true);
    setDesignOpen(false);
    setSelectedEventNodeId(null);
    if (comment.screenId) {
      const targetScreen = workspace?.screens.find((s) => s.id === comment.screenId);
      if (targetScreen && targetScreen.platform !== activePlatform) {
        handleSwitchPlatform(targetScreen.platform);
      }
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

  if (!workspace || !effectiveModel || !boardLayout) {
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
  const errorIssues = (workspace.issues ?? []).filter((i) => i.severity === "error");
  const selectedEventNode = selectedEventNodeId
    ? (workspace.model.nodes.find((n) => n.id === selectedEventNodeId) ?? null)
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
        cursor:
          effectiveTool === "pan" ? "grab" : effectiveTool === "comment" ? "crosshair" : "default",
      }}
    >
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
          resolvedScreens.map((geom) => (
            <ScreenFrame
              key={geom.screen.id}
              screen={geom.screen}
              x={geom.x}
              y={geom.y}
              activeViewport={geom.viewport}
              measuredContentHeight={contentHeightByScreen[geom.screen.id]}
              tokens={workspace.tokens}
              tool={effectiveTool}
              xray={xray}
              isSelected={selectedScreenId === geom.screen.id}
              isInteractive={interactiveScreenId === geom.screen.id}
              zoom={viewport.zoom}
              comments={commentsByScreen[geom.screen.id] ?? EMPTY_COMMENTS}
              activeCommentId={activeCommentId}
              hoveredDom={hoveredDom}
              highlightedFlowIds={highlightedFlowIdsByScreen[geom.screen.id] ?? EMPTY_STRINGS}
              flowRects={flowRectsByScreen[geom.screen.id] ?? EMPTY_RECTS}
              selectorRects={selectorRectsByScreen[geom.screen.id] ?? EMPTY_RECTS}
              nodeNameByFlowId={nodeNameByFlowIdByScreen[geom.screen.id] ?? EMPTY_FLOW_MAP}
              onSelect={() => {
                setSelectedScreenId(geom.screen.id);
                setSelectedBoard(false);
                setSelectedEventNodeId(null);
              }}
              onDragStart={(e) =>
                startEntityDrag(e, geom.x, geom.y, (nx, ny) => {
                  setScreenPosition(geom.screen.id, nx, ny);
                })
              }
              onChangeViewport={(vp: ViewportId) => {
                setScreenViewport(geom.screen.id, vp);
              }}
              onToggleInteract={() => {
                setTool("select");
                setInteractiveScreenId((cur) => (cur === geom.screen.id ? null : geom.screen.id));
              }}
              onFocusScreen={() => zoomToScreen(geom.screen.id)}
              onHoverFlowBinding={scheduleHoverFlowBinding}
              onSelectFlowNode={(nodeId) => {
                setSelectedEventNodeId(nodeId);
                setSelectedBoard(true);
                setSelectedScreenId(null);
                setCommentsOpen(false);
                setDesignOpen(false);
              }}
              onSelectComment={(cid) => {
                const found = comments.find((c) => c.id === cid);
                if (found) focusComment(found);
              }}
              onRegisterIframe={registerIframe}
            />
          ))}

        {layer !== "screens" && effectiveModel.slices.length > 0 && (
          <EventModelBoard
            model={effectiveModel}
            layout={boardLayout}
            comments={comments}
            isSelected={selectedBoard}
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
              startEntityDrag(e, effectiveModel.x, effectiveModel.y, (nx, ny) => {
                setBoardTransform(nx, ny, effectiveModel.scale ?? 1);
              })
            }
            onResizeBoardStart={startBoardResize}
            onFocusBoard={zoomToEventBoard}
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
            onHoverNode={scheduleHoverEventNode}
            onStartWalkthrough={startWalkthrough}
          />
        )}

        {layer !== "screens" && effectiveModel.slices.length > 0 && (
          <CausalWires
            model={effectiveModel}
            layout={boardLayout}
            routedEdges={workspace.routedEdgesByPlatform?.[activePlatform]}
            screens={layer === "all" ? resolvedScreens : []}
            flowRectsByScreen={flowRectsByScreen}
            activeEdgeIds={activeSubgraph ? activeSubgraph.edgeIds : null}
            visitedEdgeIds={activeSubgraph ? activeSubgraph.visitedEdgeIds : null}
            focusedDomWires={focusedDomWires}
            showRestingEdges={layer === "model"}
          />
        )}
      </div>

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
          gap: 9,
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
        <span
          style={{
            fontSize: 13.5,
            fontWeight: 600,
            letterSpacing: "-0.015em",
            color: "var(--ink)",
          }}
        >
          {workspace.project.name}
        </span>
        {availablePlatforms.length > 1 && (
          <>
            <span style={{ width: 1, height: 16, background: "var(--chrome-border)" }} />
            <div style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
              {availablePlatforms.map((platformId) => {
                const { label, Icon } = PLATFORM_META[platformId];
                const isActive = platformId === activePlatform;
                return (
                  <button
                    key={platformId}
                    type="button"
                    data-tip={`切换至${label}`}
                    data-tip-side="bottom"
                    onClick={() => handleSwitchPlatform(platformId)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      height: 28,
                      padding: "0 9px",
                      borderRadius: 999,
                      border: "none",
                      cursor: "pointer",
                      fontSize: 12,
                      fontWeight: 500,
                      background: isActive ? "var(--ink)" : "transparent",
                      color: isActive ? "var(--chrome-solid)" : "var(--ink-secondary)",
                      transition: "background 120ms ease, color 120ms ease",
                    }}
                  >
                    <Icon size={13} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {errorIssues.length > 0 && (
          <span
            data-tip={`${errorIssues[0].file}: ${errorIssues[0].message}`}
            data-tip-side="bottom"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "2px 7px",
              borderRadius: 999,
              background: "color-mix(in oklch, var(--danger) 14%, transparent)",
              color: "var(--danger)",
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            <AlertTriangle size={12} />
            <span className="tabular">{errorIssues.length}</span>
          </span>
        )}
      </div>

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
        <div
          className="chrome-pill"
          style={{ padding: 4, display: "flex", alignItems: "center", gap: 2 }}
        >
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
            {comments.length > 0 && (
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
                {comments.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          className="chrome-pill pill-btn is-primary"
          style={{ height: 42, padding: "0 15px", fontSize: 12.5 }}
          onClick={() => setFeedbackModalOpen(true)}
        >
          <FileOutput size={14} />
          <span>导出反馈</span>
          {comments.length > 0 && (
            <span
              className="tabular"
              style={{
                background: "rgba(255,255,255,0.2)",
                padding: "1px 6px",
                borderRadius: 999,
                fontSize: 11,
              }}
            >
              {comments.length}
            </span>
          )}
        </button>
      </div>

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

        <div
          style={{ width: 20, height: 1, background: "var(--chrome-border)", margin: "2px 0" }}
        />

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
                {
                  label: "放大",
                  kbd: "+",
                  action: () => setViewport((v) => ({ ...v, zoom: Math.min(2.2, v.zoom * 1.2) })),
                },
                {
                  label: "缩小",
                  kbd: "-",
                  action: () => setViewport((v) => ({ ...v, zoom: Math.max(0.18, v.zoom / 1.2) })),
                },
                {
                  label: "缩放至 100%",
                  kbd: "⇧0",
                  action: () => setViewport((v) => ({ ...v, zoom: 1 })),
                },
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
          comments={comments}
          activeCommentId={activeCommentId}
          draftAnchor={draftCommentAnchor}
          onClose={() => {
            setCommentsOpen(false);
            setDraftCommentAnchor(null);
          }}
          onSelectComment={focusComment}
          onCreateComment={handleCreateComment}
          onDeleteComment={(cid) => {
            deleteComment(cid);
            if (activeCommentId === cid) setActiveCommentId(null);
            showToast("已删除批注", {
              label: "撤销",
              onClick: undoComments,
            });
          }}
          onClearComments={() => {
            clearComments();
            setActiveCommentId(null);
            showToast("已清空批注", {
              label: "撤销",
              onClick: undoComments,
            });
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
          comments={comments}
          onClose={() => setPaletteOpen(false)}
          onSelectScreen={(sid) => {
            const target = workspace.screens.find((s) => s.id === sid);
            if (target && target.platform !== activePlatform) {
              handleSwitchPlatform(target.platform);
            }
            setSelectedScreenId(sid);
            zoomToScreen(sid);
          }}
          onSelectEventNode={(nid) => {
            setSelectedEventNodeId(nid);
            setCommentsOpen(false);
            setDesignOpen(false);
          }}
          onSelectComment={(cid) => {
            const c = comments.find((item) => item.id === cid);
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
        <AgentSyncModal
          markdown={feedbackMarkdown}
          commentsCount={comments.length}
          onClose={() => setFeedbackModalOpen(false)}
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
