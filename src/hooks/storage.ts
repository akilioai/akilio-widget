import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { AkilioChatMessage } from '../types';

export const MAX_AKILIO_HISTORY_MESSAGES = 60;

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
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setLoaded(true);
      return;
    }

    const parsed = safeJsonParse<AkilioChatMessage[]>(
      window.localStorage.getItem(storageKey),
      []
    );
    setMessages(
      Array.isArray(parsed) ? parsed.slice(-MAX_AKILIO_HISTORY_MESSAGES) : []
    );
    setLoaded(true);
  }, [options.enabled, storageKey]);

  useEffect(() => {
    if (!options.enabled || !loaded || typeof window === 'undefined') return;
    window.localStorage.setItem(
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
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setLoaded(true);
      return;
    }
    setValue(
      window.localStorage.getItem(options.key) || options.initialValue || ''
    );
    setLoaded(true);
  }, [options.enabled, options.initialValue, options.key]);

  useEffect(() => {
    if (!options.enabled || !loaded || typeof window === 'undefined') return;
    if (value) window.localStorage.setItem(options.key, value);
    else window.localStorage.removeItem(options.key);
  }, [options.enabled, loaded, options.key, value]);

  return [value, setValue];
}
