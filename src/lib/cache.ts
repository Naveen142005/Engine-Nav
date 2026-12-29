import type { GameReviewResult } from '../types/chess';

const DB_NAME = 'chess-game-review-db';
const DB_VERSION = 1;
export const SCORING_VERSION = 2;
const STORE_NAME = 'reviews';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'gameId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedReview(
  gameId: string
): Promise<GameReviewResult | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(gameId);
      req.onsuccess = () => resolve((req.result as GameReviewResult) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCachedReview(review: GameReviewResult): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(review);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export async function getAllCachedSummaries(): Promise<
  Record<string, { whiteAcc: number; blackAcc: number; depth: number }>
> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const out: Record<string, { whiteAcc: number; blackAcc: number; depth: number }> = {};
        const items = (req.result as GameReviewResult[]) ?? [];
        for (const item of items) {
          if (item.complete && item.scoringVersion === SCORING_VERSION) {
            out[item.gameId] = {
              whiteAcc: item.white.accuracy,
              blackAcc: item.black.accuracy,
              depth: item.depth,
            };
          }
        }
        resolve(out);
      };
      req.onerror = () => resolve({});
    });
  } catch {
    return {};
  }
}
