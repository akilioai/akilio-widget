import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { AkilioChatMessage } from '../types';

export const MAX_AKILIO_HISTORY_MESSAGES = 60;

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
] {
  const storageKey = useMemo(
    () =>
      `akilio:${options.projectKey}:${options.locale || 'default'}:messages:v1`,
    [options.projectKey, options.locale]
  );
  const [messages, setMessages] = useState<AkilioChatMessage[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setLoaded(storageKey);
      return;
    }

    const parsed = safeJsonParse<AkilioChatMessage[]>(
      readLocalValue(storageKey),
      []
    );
    setMessages(
      Array.isArray(parsed) ? parsed.slice(-MAX_AKILIO_HISTORY_MESSAGES) : []
    );
    setLoaded(storageKey);
  }, [options.enabled, storageKey]);

  useEffect(() => {
    if (
      !options.enabled ||
      loaded !== storageKey ||
      typeof window === 'undefined'
    )
      return;
    writeLocalValue(
      storageKey,
      JSON.stringify(messages.slice(-MAX_AKILIO_HISTORY_MESSAGES))
    );
  }, [messages, options.enabled, storageKey, loaded]);

  return [messages, setMessages, storageKey];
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
