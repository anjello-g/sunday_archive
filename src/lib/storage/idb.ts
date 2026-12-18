// Sunday Archive — IndexedDB wrapper.
// Phase 5: stores projects, photo blobs, assets, userTemplates, meta.
// Schema versioned; migrations are append-only.

const DB_NAME = "sunday-archive";
const DB_VERSION = 2; // v2: syncQueue (Laptop sync)

export interface StoreDef {
  name: string;
  keyPath: string;
}

export const STORES = {
  projects: { name: "projects", keyPath: "id" },
  photos: { name: "photos", keyPath: "id" },
  assets: { name: "assets", keyPath: "id" },
  userTemplates: { name: "userTemplates", keyPath: "id" },
  meta: { name: "meta", keyPath: "key" },
  syncQueue: { name: "syncQueue", keyPath: "id" },
} as const;

type StoreName = keyof typeof STORES;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const def of Object.values(STORES)) {
        if (!db.objectStoreNames.contains(def.name)) {
          db.createObjectStore(def.name, { keyPath: def.keyPath });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function idbGet<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES[store].name, "readonly");
    const req = tx.objectStore(STORES[store].name).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPut<T>(store: StoreName, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES[store].name, "readwrite");
    tx.objectStore(STORES[store].name).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbDelete(store: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES[store].name, "readwrite");
    tx.objectStore(STORES[store].name).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES[store].name, "readonly");
    const req = tx.objectStore(STORES[store].name).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

/** Visits every record with a cursor: the whole photos store never has to be
 *  in memory at once just to add up its sizes. */
export async function idbEach<T>(store: StoreName, visit: (value: T) => void): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES[store].name, "readonly");
    const req = tx.objectStore(STORES[store].name).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      visit(cursor.value as T);
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbClear(store: StoreName): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES[store].name, "readwrite");
    tx.objectStore(STORES[store].name).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function estimateStorage(): Promise<{ quota: number; usage: number; persisted: boolean }> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { quota: 0, usage: 0, persisted: false };
  }
  const est = await navigator.storage.estimate();
  const persisted = (await navigator.storage.persisted?.()) ?? false;
  return { quota: est.quota ?? 0, usage: est.usage ?? 0, persisted };
}

export async function requestPersistence(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
