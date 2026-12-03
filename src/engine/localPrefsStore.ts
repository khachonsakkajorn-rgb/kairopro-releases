import { UserGuidePrefs } from '../types';
import { INITIAL_PREFS } from '../data/stocks';

export const PREFS_STORAGE_KEY = 'dime_full_universe_prefs_v3';
const IDB_NAME = 'dime_wealth_persistent_db';
const IDB_STORE = 'user_state';
const IDB_KEY = 'user_prefs_v3';

function normalizePrefs(raw: Partial<UserGuidePrefs> | null | undefined): UserGuidePrefs {
  if (!raw || typeof raw !== 'object') return { ...INITIAL_PREFS };
  return {
    ...INITIAL_PREFS,
    ...raw,
    watchlist: Array.isArray(raw.watchlist) ? raw.watchlist : INITIAL_PREFS.watchlist,
    costNotes: raw.costNotes && typeof raw.costNotes === 'object' ? raw.costNotes : {},
    assetMemos: raw.assetMemos && typeof raw.assetMemos === 'object' ? raw.assetMemos : {},
    alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}

export function loadLocalPrefsSync(): UserGuidePrefs {
  try {
    const saved = localStorage.getItem(PREFS_STORAGE_KEY);
    if (saved) return normalizePrefs(JSON.parse(saved));
  } catch {
    // ignore storage errors
  }
  return { ...INITIAL_PREFS, updatedAt: 0 };
}

export function saveLocalPrefsSync(prefs: UserGuidePrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

function openPrefsDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPrefsFromIdb(): Promise<UserGuidePrefs | null> {
  const db = await openPrefsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(req.result ? normalizePrefs(req.result) : null);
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

export async function savePrefsToIdb(prefs: UserGuidePrefs): Promise<void> {
  const db = await openPrefsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(prefs, IDB_KEY);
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

/**
 * Picks the freshest prefs snapshot across localStorage, IndexedDB, and Server Disk DB.
 */
export function pickNewestPrefs(
  ...candidates: Array<UserGuidePrefs | null | undefined>
): UserGuidePrefs {
  let best: UserGuidePrefs | null = null;
  for (const c of candidates) {
    if (!c) continue;
    const norm = normalizePrefs(c);
    if (!best) {
      best = norm;
      continue;
    }
    const cTime = norm.updatedAt || 0;
    const bTime = best.updatedAt || 0;
    if (cTime > bTime) {
      best = norm;
    } else if (cTime === bTime) {
      // If timestamps tie (legacy migration), prefer the one with more user alerts/cost notes
      const cScore =
        (norm.alerts?.length || 0) * 10 +
        Object.keys(norm.costNotes || {}).length * 5 +
        (norm.notifications?.length || 0);
      const bScore =
        (best.alerts?.length || 0) * 10 +
        Object.keys(best.costNotes || {}).length * 5 +
        (best.notifications?.length || 0);
      if (cScore > bScore) best = norm;
    }
  }
  return best || { ...INITIAL_PREFS, updatedAt: 0 };
}
