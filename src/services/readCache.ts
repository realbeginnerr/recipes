// Keeps the recipe and ingredient lists in this browser for a short time, because every full
// reload of a list counts one Firestore read per document and the free daily quota is small.
// A write from this browser drops the copy. When the server cannot be read, the old copy is used.
export const READ_CACHE_TTL_MS = 10 * 60 * 1000
const PREFIX = 'read-cache:v1:'

type Entry<T> = { at: number; data: T[] }

const memory = new Map<string, Entry<unknown>>()
const pending = new Map<string, Promise<unknown[]>>()

function read<T>(key: string): Entry<T> | undefined {
  try {
    const stored = localStorage.getItem(PREFIX + key)
    return stored ? JSON.parse(stored) as Entry<T> : undefined
  } catch {
    return memory.get(key) as Entry<T> | undefined
  }
}

function write<T>(key: string, entry: Entry<T>) {
  memory.set(key, entry)
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(entry))
  } catch {
    // Storage is full or blocked: drop any older copy so it is not served instead.
    try { localStorage.removeItem(PREFIX + key) } catch { /* memory only */ }
  }
}

function generation(key: string): string {
  try { return localStorage.getItem(`${PREFIX}${key}:generation`) ?? '' } catch { return '' }
}

// Marks the copy as outdated. It is kept so it can still be shown if the server refuses reads.
export function expireReadCache(key: string) {
  const entry = read(key)
  if (entry) write(key, { ...entry, at: 0 })
  pending.delete(key)
  try { localStorage.setItem(`${PREFIX}${key}:generation`, `${Date.now()}-${Math.random()}`) } catch { /* memory only */ }
}

export function clearReadCache() {
  memory.clear()
  pending.clear()
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  } catch { /* memory only */ }
}

// fresh: the caller must see the server's current data (for example before deleting).
export function cachedList<T>(key: string, load: () => Promise<{ data: T[]; offline: boolean }>, fresh = false): Promise<T[]> {
  const entry = read<T>(key)
  if (!fresh && entry && Date.now() - entry.at < READ_CACHE_TTL_MS) return Promise.resolve(entry.data)
  const running = pending.get(key) as Promise<T[]> | undefined
  if (!fresh && running) return running

  const startedAt = generation(key)
  const request = load().then(({ data, offline }) => {
    // The SDK answers with an empty local result instead of failing when it cannot reach the server.
    if (offline && !data.length) throw new Error('Could not reach the server.')
    if (!offline && data.length && generation(key) === startedAt) write(key, { at: Date.now(), data })
    return data
  }).catch(error => {
    if (!fresh && entry) return entry.data
    throw error
  }).finally(() => {
    if (pending.get(key) === request) pending.delete(key)
  })
  pending.set(key, request)
  return request
}
