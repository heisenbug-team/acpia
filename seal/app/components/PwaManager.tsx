"use client";
import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "@/lib/global";
import { flushOfflineSeals, listQueuedSeals, type QueuedSealRecord } from "@/lib/offlineQueue";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaManager() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [queued, setQueued] = useState<QueuedSealRecord[]>([]);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const refreshQueue = useCallback(async () => {
    const items = await listQueuedSeals();
    setQueued(items.filter((i) => i.status === "queued"));
  }, []);

  const syncNow = useCallback(async () => {
    const synced = await flushOfflineSeals(API_BASE);
    await refreshQueue();
    if (synced.length > 0) {
      const refs = synced.map((s) => s.reference).filter(Boolean).join(", ");
      setSyncMsg(`Synced ${synced.length} offline seal(s): ${refs}`);
      if (synced[0]?.reference) {
        sessionStorage.setItem("seal_reference", synced[0].reference);
      }
    }
  }, [refreshQueue]);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    refreshQueue();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    const onOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const onOffline = () => setIsOnline(false);
    const onQueueChanged = () => refreshQueue();

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("veritas:offline-queue-changed", onQueueChanged);

    if (navigator.onLine) {
      syncNow();
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("veritas:offline-queue-changed", onQueueChanged);
    };
  }, [refreshQueue, syncNow]);

  const handleInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const res = await installEvent.userChoice;
    if (res.outcome === "accepted") {
      setInstalled(true);
    }
    setInstallEvent(null);
  };

  if (isOnline && queued.length === 0 && !syncMsg && !installEvent) {
    return null;
  }

  return (
    <div
      style={{
        background: !isOnline ? "#7c2d12" : queued.length > 0 ? "#1e3a8a" : "#0f766e",
        color: "#fff",
        fontSize: "0.75rem",
        padding: "6px 16px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "8px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        {!isOnline && (
          <span>
            📡 <strong>Offline Mode (PWA)</strong> — SHA-256 sealing still works locally and queues submissions until connectivity returns.
          </span>
        )}
        {queued.length > 0 && (
          <span>
            ⏳ <strong>{queued.length}</strong> seal(s) queued offline waiting for sync.
          </span>
        )}
        {syncMsg && <span>✅ {syncMsg}</span>}
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        {queued.length > 0 && isOnline && (
          <button
            type="button"
            onClick={syncNow}
            style={{
              background: "#fff",
              color: "#1e3a8a",
              border: "none",
              borderRadius: "4px",
              padding: "3px 10px",
              fontWeight: 700,
              cursor: "pointer",
              fontSize: "0.72rem",
            }}
          >
            Sync Queued Seals Now
          </button>
        )}
        {installEvent && !installed && (
          <button
            type="button"
            onClick={handleInstall}
            style={{
              background: "#fbbf24",
              color: "#111827",
              border: "none",
              borderRadius: "4px",
              padding: "3px 10px",
              fontWeight: 700,
              cursor: "pointer",
              fontSize: "0.72rem",
            }}
          >
            📲 Install Seal App (PWA)
          </button>
        )}
      </div>
    </div>
  );
}
