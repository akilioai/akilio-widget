/** Bounded, consent-gated claims. IDB read/write transactions coordinate tabs. */
interface Claim {
  key: string;
  conversation: string;
  expires: number;
}
const TTL = 7 * 86_400_000;
const LIMIT = 2000;
const memory = new Map<string, Claim[]>();
let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('akilio-widget-analytics', 1);
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new Error('Storage unavailable'));
    }, 1500);
    request.onupgradeneeded = () => request.result.createObjectStore('claims');
    request.onerror = request.onblocked = () => {
      clearTimeout(timer);
      reject(new Error('Storage unavailable'));
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (expired) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
  });
  database.catch(() => {
    database = undefined;
  });
  return database;
}

function bounded(value: unknown): Claim[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (row): row is Claim =>
        row &&
        typeof row.key === 'string' &&
        typeof row.conversation === 'string' &&
        typeof row.expires === 'number' &&
        row.expires > Date.now()
    )
    .slice(-LIMIT);
}

async function update(
  scope: string,
  persist: boolean,
  change: (rows: Claim[]) => Claim[]
): Promise<'indexeddb' | 'memory'> {
  if (persist && typeof indexedDB !== 'undefined') {
    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('claims', 'readwrite');
        const timer = setTimeout(() => {
          try {
            tx.abort();
          } catch {
            /* The transaction may have just completed. */
          }
          reject(new Error('Storage unavailable'));
        }, 1500);
        const store = tx.objectStore('claims');
        const read = store.get(scope);
        read.onsuccess = () => {
          const rows = change(bounded(read.result));
          if (rows.length) store.put(rows, scope);
          else store.delete(scope);
        };
        tx.oncomplete = () => {
          clearTimeout(timer);
          resolve();
        };
        tx.onerror = tx.onabort = () => {
          clearTimeout(timer);
          reject(new Error('Storage unavailable'));
        };
      });
      return 'indexeddb';
    } catch {
      // No uncoordinated persistent fallback. Memory protection is page-local.
    }
  }
  memory.set(scope, change(bounded(memory.get(scope))));
  return 'memory';
}

export async function claimAnalyticsEvent(
  scope: string,
  conversation: string,
  key: string,
  persist: boolean
) {
  let claimed = false;
  const storage = await update(scope, persist, (rows) => {
    claimed = !rows.some((row) => row.key === key);
    return claimed
      ? [
          ...rows.slice(-(LIMIT - 1)),
          { key, conversation, expires: Date.now() + TTL },
        ]
      : rows;
  });
  return { claimed, storage };
}

export async function clearAnalyticsClaims(
  scope: string,
  conversation?: string
) {
  const remaining = bounded(memory.get(scope)).filter(
    (row) => conversation && row.conversation !== conversation
  );
  if (remaining.length) memory.set(scope, remaining);
  else memory.delete(scope);
  await update(scope, true, (rows) =>
    conversation ? rows.filter((row) => row.conversation !== conversation) : []
  );
}
