import { useCallback, useEffect, useRef, useState } from "react";
import type { FlowWorkspace, PlatformId, ReviewComment, ViewportId } from "@shared/types";

export interface LocalViewState {
  activePlatform: PlatformId | null;
  screenPositions: Record<string, { x: number; y: number }>;
  screenViewports: Record<string, ViewportId>;
  board: { x: number; y: number; scale: number } | null;
}

const EMPTY_VIEW_STATE: LocalViewState = {
  activePlatform: null,
  screenPositions: {},
  screenViewports: {},
  board: null,
};

function readEmbeddedWorkspace(): FlowWorkspace | null {
  try {
    const el = document.getElementById("flow-workspace");
    if (!el?.textContent?.trim()) return null;
    return JSON.parse(el.textContent) as FlowWorkspace;
  } catch {
    return null;
  }
}

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

interface UseWorkspaceResult {
  workspace: FlowWorkspace | null;
  comments: ReviewComment[];
  viewState: LocalViewState;
  setActivePlatform: (platform: PlatformId) => void;
  setScreenPosition: (screenId: string, x: number, y: number) => void;
  setScreenViewport: (screenId: string, viewport: ViewportId) => void;
  setBoardTransform: (x: number, y: number, scale: number) => void;
  addComment: (comment: ReviewComment) => void;
  deleteComment: (commentId: string) => void;
  clearComments: () => void;
  undoComments: () => void;
}

export function useWorkspace(): UseWorkspaceResult {
  const initial = readEmbeddedWorkspace();
  const [workspace, setWorkspace] = useState<FlowWorkspace | null>(initial);
  const [comments, setComments] = useState<ReviewComment[]>(() =>
    initial ? readStorageJson<ReviewComment[]>(`flow:comments:${initial.project.id}`, []) : [],
  );
  const [viewState, setViewState] = useState<LocalViewState>(() =>
    initial
      ? readStorageJson<LocalViewState>(`flow:view:${initial.project.id}`, EMPTY_VIEW_STATE)
      : EMPTY_VIEW_STATE,
  );

  const historyRef = useRef<ReviewComment[][]>([]);
  const projectIdRef = useRef<string | null>(initial?.project.id ?? null);

  useEffect(() => {
    if (initial) return;
    let active = true;
    const loadDevWorkspace = async () => {
      try {
        const res = await fetch("/__flow_workspace.json", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as FlowWorkspace;
        if (!active) return;
        projectIdRef.current = data.project.id;
        setWorkspace(data);
        setComments(readStorageJson<ReviewComment[]>(`flow:comments:${data.project.id}`, []));
        setViewState(
          readStorageJson<LocalViewState>(`flow:view:${data.project.id}`, EMPTY_VIEW_STATE),
        );
      } catch {}
    };
    void loadDevWorkspace();
    return () => {
      active = false;
    };
  }, [initial]);

  const patchViewState = useCallback((updater: (prev: LocalViewState) => LocalViewState) => {
    setViewState((prev) => {
      const next = updater(prev);
      if (projectIdRef.current) {
        writeStorageJson(`flow:view:${projectIdRef.current}`, next);
      }
      return next;
    });
  }, []);

  const setActivePlatform = useCallback(
    (platform: PlatformId) => {
      patchViewState((prev) => ({
        ...prev,
        activePlatform: platform,
      }));
    },
    [patchViewState],
  );

  const setScreenPosition = useCallback(
    (screenId: string, x: number, y: number) => {
      patchViewState((prev) => ({
        ...prev,
        screenPositions: { ...prev.screenPositions, [screenId]: { x, y } },
      }));
    },
    [patchViewState],
  );

  const setScreenViewport = useCallback(
    (screenId: string, viewport: ViewportId) => {
      patchViewState((prev) => ({
        ...prev,
        screenViewports: { ...prev.screenViewports, [screenId]: viewport },
      }));
    },
    [patchViewState],
  );

  const setBoardTransform = useCallback(
    (x: number, y: number, scale: number) => {
      patchViewState((prev) => ({
        ...prev,
        board: { x, y, scale },
      }));
    },
    [patchViewState],
  );

  const updateComments = useCallback((updater: (prev: ReviewComment[]) => ReviewComment[]) => {
    setComments((prev) => {
      historyRef.current = [...historyRef.current.slice(-19), prev];
      const next = updater(prev);
      if (projectIdRef.current) {
        writeStorageJson(`flow:comments:${projectIdRef.current}`, next);
      }
      return next;
    });
  }, []);

  const addComment = useCallback(
    (comment: ReviewComment) => {
      updateComments((prev) => [comment, ...prev]);
    },
    [updateComments],
  );

  const deleteComment = useCallback(
    (commentId: string) => {
      updateComments((prev) => prev.filter((c) => c.id !== commentId));
    },
    [updateComments],
  );

  const clearComments = useCallback(() => {
    updateComments(() => []);
  }, [updateComments]);

  const undoComments = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    setComments(previous);
    if (projectIdRef.current) {
      writeStorageJson(`flow:comments:${projectIdRef.current}`, previous);
    }
  }, []);

  return {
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
  };
}
