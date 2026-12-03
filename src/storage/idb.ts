import { createStore, del, get, keys, set } from 'idb-keyval';
import type { StateStorage } from 'zustand/middleware';

const mainDbStore = createStore('trip-wallet-db', 'trip-wallet-kv');
const coverDbStore = createStore('trip-wallet-covers', 'covers');
const shareDbStore = createStore('trip-wallet-shares', 'tokens');

export const idbStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const value = await get<string>(name, mainDbStore);
    return value ?? null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await set(name, value, mainDbStore);
  },
  removeItem: async (name: string): Promise<void> => {
    await del(name, mainDbStore);
  },
};

export async function saveLocalCover(coverLocalId: string, dataUrl: string): Promise<void> {
  await set(coverLocalId, dataUrl, coverDbStore);
}

export async function getLocalCover(coverLocalId: string): Promise<string | null> {
  const value = await get<string>(coverLocalId, coverDbStore);
  return value ?? null;
}

export async function deleteLocalCover(coverLocalId: string): Promise<void> {
  await del(coverLocalId, coverDbStore);
}

export interface StoredShareToken {
  shareId: string;
  tripId: string;
  token: string;
  expiresAt: string;
  createdAt: string;
}

export async function saveShareToken(record: StoredShareToken): Promise<void> {
  await set(record.shareId, record, shareDbStore);
}

export async function getShareToken(shareId: string): Promise<StoredShareToken | null> {
  const value = await get<StoredShareToken>(shareId, shareDbStore);
  return value ?? null;
}

export async function deleteShareToken(shareId: string): Promise<void> {
  await del(shareId, shareDbStore);
}

export async function clearAllShareTokens(): Promise<void> {
  const allKeys = await keys(shareDbStore);
  await Promise.all(allKeys.map((k) => del(k, shareDbStore)));
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore storage persistence errors on unsupported browsers
  }
  return false;
}
