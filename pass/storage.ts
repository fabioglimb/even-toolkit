import { storageGetRaw, storageSetRaw } from '../glasses/storage.js';
import type { PassStorage } from './types.js';

/** Even bridge local storage (the default): survives app restarts on the phone. */
export const bridgePassStorage: PassStorage = {
  get: (key) => storageGetRaw(key),
  set: (key, value) => storageSetRaw(key, value),
  remove: (key) => storageSetRaw(key, ''),
};

/** In-memory storage, for tests and previews. */
export function memoryPassStorage(initial: Record<string, string> = {}): PassStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    async get(key) { return data.get(key) ?? ''; },
    async set(key, value) { data.set(key, value); },
    async remove(key) { data.delete(key); },
  };
}
