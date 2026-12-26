import { useCallback, useEffect, useRef, useState } from "react";
import type { FlowComment, FlowWorkspace, ViewportId } from "@shared/types";

export type LoadStatus = "loading" | "ready" | "saving" | "error";

export interface LocalViewState {
  screenPositions: Record<string, { x: number; y: number }>;
  screenViewports: Record<string, ViewportId>;
  board: { x: number; y: number; scale: number } | null;
}

const EMPTY_VIEW_STATE: LocalViewState = {
  screenPositions: {},
  screenViewports: {},
  board: null,
};

function readLocalViewState(projectId: string): LocalViewState {
  try {
    const raw = window.localStorage.getItem(`flow:view:${projectId}`);
    if (!raw) return EMPTY_VIEW_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalViewState>;
    return {
      screenPositions: parsed.screenPositions ?? {},
      screenViewports: parsed.screenViewports ?? {},
      board: parsed.board ?? null,
    };
  } catch {
    return EMPTY_VIEW_STATE;
  }
}

function writeLocalViewState(projectId: string, state: LocalViewState): void {
  try {
    window.localStorage.setItem(`flow:view:${projectId}`, JSON.stringify(state));
  } catch {}
}

interface UseWorkspaceResult {
  workspace: FlowWorkspace | null;
  status: LoadStatus;
  errorMessage: string | null;
  viewState: LocalViewState;
  refresh: (silent?: boolean) => Promise<void>;
  setScreenPosition: (screenId: string, x: number, y: number) => void;
  setScreenViewport: (screenId: string, viewport: ViewportId) => void;
  setBoardTransform: (x: number, y: number, scale: number) => void;
  createComment: (comment: FlowComment) => Promise<void>;
  replyComment: (commentId: string, body: string) => Promise<void>;
  toggleResolveComment: (commentId: string) => Promise<void>;
  deleteComment: (commentId: string) => Promise<void>;
  undoComments: () => Promise<void>;
}

export function useWorkspace(): UseWorkspaceResult {
  const [workspace, setWorkspace] = useState<FlowWorkspace | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewState, setViewState] = useState<LocalViewState>(EMPTY_VIEW_STATE);

  const commentHistoryRef = useRef<FlowComment[][]>([]);
  const projectIdRef = useRef<string | null>(null);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as FlowWorkspace;
      setWorkspace(data);
      setStatus("ready");
      setErrorMessage(null);
      if (projectIdRef.current !== data.project.id) {
        projectIdRef.current = data.project.id;
        setViewState(readLocalViewState(data.project.id));
      }
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh(false);
    const onFocus = () => {
      void refresh(true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const patchViewState = useCallback((updater: (prev: LocalViewState) => LocalViewState) => {
    setViewState((prev) => {
      const next = updater(prev);
      if (projectIdRef.current) {
        writeLocalViewState(projectIdRef.current, next);
      }
      return next;
    });
  }, []);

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

  const createComment = useCallback(async (comment: FlowComment) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      commentHistoryRef.current = [...commentHistoryRef.current.slice(-19), prev.comments];
      return { ...prev, comments: [comment, ...prev.comments] };
    });
    setStatus("saving");
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(comment),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { comments: FlowComment[] };
      setWorkspace((prev) => (prev ? { ...prev, comments: data.comments } : prev));
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const replyComment = useCallback(async (commentId: string, body: string) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => {
      if (!prev) return prev;
      commentHistoryRef.current = [...commentHistoryRef.current.slice(-19), prev.comments];
      return {
        ...prev,
        comments: prev.comments.map((c) =>
          c.id === commentId
            ? {
                ...c,
                updatedAt: now,
                messages: [
                  ...c.messages,
                  {
                    id: `m-${Date.now()}`,
                    author: "human",
                    authorName: "你",
                    body,
                    createdAt: now,
                  },
                ],
              }
            : c,
        ),
      };
    });
    setStatus("saving");
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: { body, author: "human", authorName: "你" } }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { comments: FlowComment[] };
      setWorkspace((prev) => (prev ? { ...prev, comments: data.comments } : prev));
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const toggleResolveComment = useCallback(async (commentId: string) => {
    let nextStatus: "open" | "resolved" = "resolved";
    setWorkspace((prev) => {
      if (!prev) return prev;
      commentHistoryRef.current = [...commentHistoryRef.current.slice(-19), prev.comments];
      const existing = prev.comments.find((c) => c.id === commentId);
      nextStatus = existing?.status === "open" ? "resolved" : "open";
      return {
        ...prev,
        comments: prev.comments.map((c) =>
          c.id === commentId
            ? { ...c, status: nextStatus, updatedAt: new Date().toISOString() }
            : c,
        ),
      };
    });
    setStatus("saving");
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { comments: FlowComment[] };
      setWorkspace((prev) => (prev ? { ...prev, comments: data.comments } : prev));
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const deleteComment = useCallback(async (commentId: string) => {
    setWorkspace((prev) => {
      if (!prev) return prev;
      commentHistoryRef.current = [...commentHistoryRef.current.slice(-19), prev.comments];
      return { ...prev, comments: prev.comments.filter((c) => c.id !== commentId) };
    });
    setStatus("saving");
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { comments: FlowComment[] };
      setWorkspace((prev) => (prev ? { ...prev, comments: data.comments } : prev));
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const undoComments = useCallback(async () => {
    const previous = commentHistoryRef.current.pop();
    if (!previous) return;
    setWorkspace((prev) => (prev ? { ...prev, comments: previous } : prev));
    setStatus("saving");
    try {
      const res = await fetch("/api/comments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comments: previous }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, []);

  return {
    workspace,
    status,
    errorMessage,
    viewState,
    refresh,
    setScreenPosition,
    setScreenViewport,
    setBoardTransform,
    createComment,
    replyComment,
    toggleResolveComment,
    deleteComment,
    undoComments,
  };
}
