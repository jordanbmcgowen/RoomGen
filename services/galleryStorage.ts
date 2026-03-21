import { GeneratedImage } from '../types';

const DB_NAME = 'room_gen_db';
const DB_VERSION = 1;
const STORE_NAME = 'saved_designs';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadSavedDesigns(): Promise<GeneratedImage[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();
      request.onsuccess = () => {
        const designs = request.result as GeneratedImage[];
        designs.sort((a, b) => b.timestamp - a.timestamp);
        resolve(designs);
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    // Fallback: try localStorage migration
    try {
      const saved = localStorage.getItem('room_gen_saved_designs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }
}

export async function saveSavedDesigns(designs: GeneratedImage[]): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const design of designs) {
      store.put(design);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Silent fail - best effort persistence
  }
}

/**
 * Migrate designs from localStorage to IndexedDB (one-time).
 * Called on first load; removes the old key after successful migration.
 */
export async function migrateFromLocalStorage(): Promise<GeneratedImage[]> {
  try {
    const raw = localStorage.getItem('room_gen_saved_designs');
    if (!raw) return [];
    const designs: GeneratedImage[] = JSON.parse(raw);
    if (designs.length > 0) {
      await saveSavedDesigns(designs);
      localStorage.removeItem('room_gen_saved_designs');
    }
    return designs;
  } catch {
    return [];
  }
}
