import { useCallback, useEffect, useRef, useState } from "react";
import type { FlowWorkspace } from "@shared/types";

export type SyncStatus = "connecting" | "synced" | "saving" | "offline";

interface UseWorkspaceResult {
  workspace: FlowWorkspace | null;
  syncStatus: SyncStatus;
  lastSyncSource: "fs" | "client" | null;
  canUndo: boolean;
  canRedo: boolean;
  updateWorkspace: (updater: (prev: FlowWorkspace) => FlowWorkspace, options?: { recordHistory?: boolean }) => void;
  undo: () => void;
  redo: () => void;
}

const HISTORY_LIMIT = 40;

export function useWorkspace(): UseWorkspaceResult {
  const [workspace, setWorkspace] = useState<FlowWorkspace | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("connecting");
  const [lastSyncSource, setLastSyncSource] = useState<"fs" | "client" | null>(null);

  const pastRef = useRef<FlowWorkspace[]>([]);
  const futureRef = useRef<FlowWorkspace[]>([]);
  const [, setHistoryTick] = useState(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persist = useCallback((next: FlowWorkspace) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSyncStatus("saving");
    saveTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        if (res.ok) {
          setSyncStatus("synced");
          setLastSyncSource("client");
        } else {
          setSyncStatus("offline");
        }
      } catch {
        setSyncStatus("offline");
      }
    }, 140);
  }, []);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const loadInitial = async () => {
      try {
        const res = await fetch("/api/workspace");
        if (!res.ok) throw new Error("Failed to fetch workspace");
        const data = (await res.json()) as FlowWorkspace;
        if (active) {
          setWorkspace(data);
          setSyncStatus("synced");
        }
      } catch {
        if (active) setSyncStatus("offline");
      }
    };

    const connectWs = () => {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => {
        if (active) setSyncStatus("synced");
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === "workspace:updated" && msg.source === "fs" && msg.workspace && active) {
            setWorkspace(msg.workspace as FlowWorkspace);
            setLastSyncSource("fs");
            setSyncStatus("synced");
          }
        } catch {}
      };
      ws.onclose = () => {
        if (!active) return;
        setSyncStatus("offline");
        reconnectTimer = setTimeout(connectWs, 1500);
      };
    };

    loadInitial();
    connectWs();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  const updateWorkspace = useCallback(
    (updater: (prev: FlowWorkspace) => FlowWorkspace, options?: { recordHistory?: boolean }) => {
      const record = options?.recordHistory ?? true;
      setWorkspace((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;
        if (record) {
          pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), prev];
          futureRef.current = [];
          setHistoryTick((t) => t + 1);
        }
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const undo = useCallback(() => {
    setWorkspace((prev) => {
      if (!prev || pastRef.current.length === 0) return prev;
      const previous = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [prev, ...futureRef.current.slice(0, HISTORY_LIMIT - 1)];
      setHistoryTick((t) => t + 1);
      persist(previous);
      return previous;
    });
  }, [persist]);

  const redo = useCallback(() => {
    setWorkspace((prev) => {
      if (!prev || futureRef.current.length === 0) return prev;
      const next = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), prev];
      setHistoryTick((t) => t + 1);
      persist(next);
      return next;
    });
  }, [persist]);

  return {
    workspace,
    syncStatus,
    lastSyncSource,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    updateWorkspace,
    undo,
    redo,
  };
}
