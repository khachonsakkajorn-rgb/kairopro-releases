import type { MarketClockStatus, MarketPulseItem, UniverseAssetItem } from '../types';

export interface BootMarketSnapshot {
  savedAt: number;
  items: UniverseAssetItem[];
  clocks: MarketClockStatus[];
  marketPulse: MarketPulseItem[];
  counts: { entry: number; wait: number; exit: number };
  categoryTotals: Record<string, number>;
  filteredTotal: number;
  hasMore: boolean;
  usdThbRate: number;
}

const DB_NAME = 'kairo_boot_cache_db';
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'default_scanner_v1';
const MAX_SNAPSHOT_AGE_MS = 24 * 60 * 60 * 1000;

function openBootDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadBootSnapshot(): Promise<BootMarketSnapshot | null> {
  const db = await openBootDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SNAPSHOT_KEY);
      req.onsuccess = () => {
        db.close();
        const res = req.result as BootMarketSnapshot | undefined;
        if (
          res &&
          Array.isArray(res.items) &&
          res.items.length > 0 &&
          Date.now() - (res.savedAt || 0) <= MAX_SNAPSHOT_AGE_MS
        ) {
          resolve(res);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function saveBootSnapshot(snapshot: BootMarketSnapshot): Promise<void> {
  if (!snapshot.items.length) return;
  const compact: BootMarketSnapshot = {
    ...snapshot,
    items: snapshot.items.slice(0, 36),
    savedAt: Date.now(),
  };
  const db = await openBootDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(compact, SNAPSHOT_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
