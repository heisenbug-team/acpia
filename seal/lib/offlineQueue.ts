/**
 * IndexedDB Offline Seal Queue — enables PWA offline-queued sealing.
 * Citizens can compute SHA-256 hashes and lock a seal payload while offline;
 * queued seals sync automatically to POST /api/v1/seal/reports when back online.
 */

export interface QueuedSealPayload {
  path_taken: string;
  statement: string | null;
  complainant_email: string | null;
  complainant_phone: string | null;
  accused_email: string | null;
  accused_phone: string | null;
  sealed_at: string;
  claimed_when: string | null;
  source_timezone: string;
  jurisdiction_code: string;
  module: string;
  artifacts: Array<{
    filename: string;
    sha256: string;
    size_bytes: number;
    mime_type: string;
  }>;
}

export interface QueuedSealRecord {
  id: string;
  createdAt: string;
  status: "queued" | "synced";
  reference?: string;
  payload: QueuedSealPayload;
}

const DB_NAME = "veritas_seal_offline_db";
const STORE_NAME = "queued_seals";
const DB_VERSION = 1;

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open offline queue DB"));
  });
}

export async function enqueueOfflineSeal(payload: QueuedSealPayload): Promise<QueuedSealRecord> {
  const db = await openQueueDb();
  const id = `OFFLINE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const rec: QueuedSealRecord = {
    id,
    createdAt: new Date().toISOString(),
    status: "queued",
    payload,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  window.dispatchEvent(new CustomEvent("veritas:offline-queue-changed"));
  return rec;
}

export async function listQueuedSeals(): Promise<QueuedSealRecord[]> {
  try {
    const db = await openQueueDb();
    const items = await new Promise<QueuedSealRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as QueuedSealRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function markSealSynced(id: string, reference: string): Promise<void> {
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as QueuedSealRecord | undefined;
      if (existing) {
        existing.status = "synced";
        existing.reference = reference;
        store.put(existing);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  window.dispatchEvent(new CustomEvent("veritas:offline-queue-changed"));
}

export async function flushOfflineSeals(apiBase: string): Promise<QueuedSealRecord[]> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return [];
  const all = await listQueuedSeals();
  const pending = all.filter((x) => x.status === "queued");
  const synced: QueuedSealRecord[] = [];
  for (const item of pending) {
    try {
      const res = await fetch(`${apiBase}/api/v1/seal/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.reference) {
        await markSealSynced(item.id, data.reference);
        synced.push({ ...item, status: "synced", reference: data.reference });
      }
    } catch {
      // still offline or backend waking — retry later
    }
  }
  return synced;
}
