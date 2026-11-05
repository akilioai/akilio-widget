import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { AkilioChatMessage } from '../types';

export const MAX_AKILIO_HISTORY_MESSAGES = 60;

const MESSAGE_DATABASE_NAME = 'akilio-widget';
const MESSAGE_STORE_NAME = 'message-history';
const MESSAGE_DATABASE_VERSION = 1;

interface StoredMessageHistory {
  key: string;
  messages: AkilioChatMessage[];
}

let messageDatabasePromise: Promise<IDBDatabase> | null = null;

function openMessageDatabase(): Promise<IDBDatabase> | null {
  if (typeof window === 'undefined' || !window.indexedDB) return null;
  if (messageDatabasePromise) return messageDatabasePromise;

  messageDatabasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(
      MESSAGE_DATABASE_NAME,
      MESSAGE_DATABASE_VERSION
    );
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(MESSAGE_STORE_NAME)) {
        request.result.createObjectStore(MESSAGE_STORE_NAME, {
          keyPath: 'key',
        });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('IndexedDB unavailable'));
  }).catch((error: unknown): never => {
    messageDatabasePromise = null;
    throw error;
  });

  return messageDatabasePromise;
}

async function readIndexedMessages(
  key: string
): Promise<AkilioChatMessage[] | null> {
  const databasePromise = openMessageDatabase();
  if (!databasePromise) return null;
  const database = await databasePromise;
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(MESSAGE_STORE_NAME, 'readonly')
      .objectStore(MESSAGE_STORE_NAME)
      .get(key);
    request.onsuccess = () => {
      const stored = request.result as StoredMessageHistory | undefined;
      resolve(Array.isArray(stored?.messages) ? stored.messages : []);
    };
    request.onerror = () =>
      reject(request.error || new Error('Could not read history'));
  });
}

async function writeIndexedMessages(
  key: string,
  messages: AkilioChatMessage[]
): Promise<void> {
  const databasePromise = openMessageDatabase();
  if (!databasePromise) throw new Error('IndexedDB unavailable');
  const database = await databasePromise;
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(MESSAGE_STORE_NAME, 'readwrite');
    transaction.objectStore(MESSAGE_STORE_NAME).put({ key, messages });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error('Could not save history'));
    transaction.onabort = () =>
      reject(transaction.error || new Error('Could not save history'));
  });
}

// Keep the current visit usable when storage is disabled or its quota is full.
const memoryStorage = new Map<string, string | null>();
export function readLocalValue(key: string): string | null {
  if (typeof window === 'undefined') return null;
  if (memoryStorage.has(key)) return memoryStorage.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function writeLocalValue(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    memoryStorage.delete(key);
  } catch {
    memoryStorage.set(key, value);
  }
}

export function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useLocalMessages(options: {
  enabled: boolean;
  projectKey: string;
  locale: string;
}): [
  AkilioChatMessage[],
  Dispatch<SetStateAction<AkilioChatMessage[]>>,
  string,
  boolean,
] {
  const storageKey = useMemo(
    () =>
      `akilio:${options.projectKey}:${options.locale || 'default'}:messages:v1`,
    [options.projectKey, options.locale]
  );
  const [messages, setMessages] = useState<AkilioChatMessage[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<'indexeddb' | 'local' | null>(
    null
  );

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setStorageMode(null);
      setLoaded(storageKey);
      return;
    }
    let cancelled = false;
    setLoaded(null);
    setStorageMode(null);

    void (async () => {
      try {
        const indexedMessages = await readIndexedMessages(storageKey);
        if (indexedMessages === null) throw new Error('IndexedDB unavailable');
        const legacyMessages = safeJsonParse<AkilioChatMessage[]>(
          readLocalValue(storageKey),
          []
        );
        const restored = indexedMessages.length
          ? indexedMessages
          : Array.isArray(legacyMessages)
            ? legacyMessages
            : [];
        const bounded = restored.slice(-MAX_AKILIO_HISTORY_MESSAGES);
        if (!indexedMessages.length && legacyMessages.length) {
          await writeIndexedMessages(storageKey, bounded);
        }
        if (legacyMessages.length) writeLocalValue(storageKey, null);
        if (cancelled) return;
        setMessages(bounded);
        setStorageMode('indexeddb');
      } catch {
        const parsed = safeJsonParse<AkilioChatMessage[]>(
          readLocalValue(storageKey),
          []
        );
        if (cancelled) return;
        setMessages(
          Array.isArray(parsed)
            ? parsed.slice(-MAX_AKILIO_HISTORY_MESSAGES)
            : []
        );
        setStorageMode('local');
      }
      if (!cancelled) setLoaded(storageKey);
    })();

    return () => {
      cancelled = true;
    };
  }, [options.enabled, storageKey]);

  useEffect(() => {
    if (
      !options.enabled ||
      loaded !== storageKey ||
      typeof window === 'undefined'
    )
      return;
    const bounded = messages.slice(-MAX_AKILIO_HISTORY_MESSAGES);
    if (storageMode === 'indexeddb') {
      void writeIndexedMessages(storageKey, bounded).catch(() => {
        writeLocalValue(storageKey, JSON.stringify(bounded));
        setStorageMode('local');
      });
    } else if (storageMode === 'local') {
      writeLocalValue(storageKey, JSON.stringify(bounded));
    }
  }, [messages, options.enabled, storageKey, loaded, storageMode]);

  return [
    messages,
    setMessages,
    storageKey,
    !options.enabled || loaded === storageKey,
  ];
}

export function useLocalString(options: {
  enabled: boolean;
  key: string;
  initialValue?: string;
}): [string, Dispatch<SetStateAction<string>>] {
  const [value, setValue] = useState(options.initialValue || '');
  const [loaded, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setLoaded(options.key);
      return;
    }
    setValue(readLocalValue(options.key) || options.initialValue || '');
    setLoaded(options.key);
  }, [options.enabled, options.initialValue, options.key]);

  useEffect(() => {
    if (
      !options.enabled ||
      loaded !== options.key ||
      typeof window === 'undefined'
    )
      return;
    if (value) writeLocalValue(options.key, value);
    else writeLocalValue(options.key, null);
  }, [options.enabled, loaded, options.key, value]);

  return [value, setValue];
}
