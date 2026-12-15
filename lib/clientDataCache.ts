const STORAGE_PREFIX = "dekuwec:data:v1:";
const MAX_STORED_CHARS = 600_000;
const MAX_MEMORY_ENTRIES = 24;

const memoryCache = new Map<string, unknown>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function readClientData<T>(key: string): T | undefined {
  if (memoryCache.has(key)) return memoryCache.get(key) as T;
  if (typeof window === "undefined") return undefined;

  try {
    const stored = window.sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!stored) return undefined;
    const value = JSON.parse(stored) as T;
    remember(key, value);
    return value;
  } catch {
    return undefined;
  }
}

function remember<T>(key: string, value: T) {
  memoryCache.delete(key);
  memoryCache.set(key, value);
  while (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value as string | undefined;
    if (!oldestKey) break;
    memoryCache.delete(oldestKey);
  }
}

export function writeClientData<T>(key: string, value: T) {
  remember(key, value);
  if (typeof window === "undefined") return;

  try {
    const serialized = JSON.stringify(value);
    const storageKey = `${STORAGE_PREFIX}${key}`;
    if (serialized.length > MAX_STORED_CHARS) {
      window.sessionStorage.removeItem(storageKey);
      return;
    }

    const existingKeys = Array.from({ length: window.sessionStorage.length }, (_, index) =>
      window.sessionStorage.key(index),
    ).filter((entry): entry is string => Boolean(entry && entry.startsWith(STORAGE_PREFIX) && entry !== storageKey));
    while (existingKeys.length >= 5) {
      const oldestKey = existingKeys.shift();
      if (oldestKey) window.sessionStorage.removeItem(oldestKey);
    }
    window.sessionStorage.removeItem(storageKey);
    window.sessionStorage.setItem(storageKey, serialized);
  } catch {
    // The in-memory copy still accelerates client-side navigation if storage is full.
  }
}

export function fetchClientData<T>(key: string, url: string, requestCache: RequestCache = "no-store"): Promise<T> {
  const existing = inFlightRequests.get(key);
  if (existing) return existing as Promise<T>;

  const request = fetch(url, { cache: requestCache })
    .then(async (response) => {
      const data = (await response.json()) as T;
      if (!response.ok) {
        throw new Error((data as { error?: string })?.error || "Could not load this page.");
      }
      writeClientData(key, data);
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, request);
  return request;
}
